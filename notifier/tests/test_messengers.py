from unittest.mock import AsyncMock, MagicMock

import pytest
from aiogram.exceptions import (
    TelegramAPIError,
    TelegramBadRequest,
    TelegramForbiddenError,
    TelegramRetryAfter,
)

import messengers
from messengers import Messenger, MessengerError, send_message, setup_messengers
from messengers.base import MessageSender
from messengers.telegram import MAX_RETRIES, MAX_RETRY_WAIT_SECONDS, TelegramSender


def make_bot(**kwargs) -> MagicMock:
    bot = MagicMock()
    bot.send_message = AsyncMock(**kwargs)
    return bot


def test_messenger_values():
    assert Messenger("telegram") is Messenger.TELEGRAM
    with pytest.raises(ValueError):
        Messenger("viber")


def test_message_sender_is_abstract():
    with pytest.raises(TypeError):
        MessageSender()


class TestTelegramSender:
    async def test_sends_text_to_chat(self):
        bot = make_bot()

        await TelegramSender(bot).send("123", "hello")

        bot.send_message.assert_awaited_once_with(chat_id="123", text="hello")

    @pytest.mark.parametrize(
        "error",
        [
            TelegramBadRequest(method=MagicMock(), message="chat not found"),
            TelegramForbiddenError(method=MagicMock(), message="bot was blocked by the user"),
        ],
    )
    async def test_wraps_telegram_errors(self, error):
        sender = TelegramSender(make_bot(side_effect=error))

        with pytest.raises(MessengerError, match="^Telegram: ") as exc_info:
            await sender.send("123", "hello")

        assert exc_info.value.__cause__ is error

    async def test_does_not_swallow_unrelated_errors(self):
        sender = TelegramSender(make_bot(side_effect=RuntimeError("boom")))

        with pytest.raises(RuntimeError):
            await sender.send("123", "hello")

    async def test_retries_after_rate_limit(self, monkeypatch):
        sleep = AsyncMock()
        monkeypatch.setattr("messengers.telegram.asyncio.sleep", sleep)
        limited = TelegramRetryAfter(method=MagicMock(), message="Flood", retry_after=3)
        bot = make_bot(side_effect=[limited, limited, None])

        await TelegramSender(bot).send("123", "hello")

        assert bot.send_message.await_count == 3
        assert [call.args for call in sleep.await_args_list] == [(3,), (3,)]

    async def test_gives_up_after_max_retries(self, monkeypatch):
        monkeypatch.setattr("messengers.telegram.asyncio.sleep", AsyncMock())
        limited = TelegramRetryAfter(method=MagicMock(), message="Flood", retry_after=1)
        bot = make_bot(side_effect=limited)

        with pytest.raises(MessengerError, match="^Telegram: "):
            await TelegramSender(bot).send("123", "hello")

        assert bot.send_message.await_count == MAX_RETRIES + 1

    async def test_does_not_wait_longer_than_the_cap(self, monkeypatch):
        sleep = AsyncMock()
        monkeypatch.setattr("messengers.telegram.asyncio.sleep", sleep)
        limited = TelegramRetryAfter(
            method=MagicMock(), message="Flood", retry_after=MAX_RETRY_WAIT_SECONDS + 1
        )
        bot = make_bot(side_effect=limited)

        with pytest.raises(MessengerError):
            await TelegramSender(bot).send("123", "hello")

        sleep.assert_not_awaited()
        bot.send_message.assert_awaited_once()

    async def test_rate_limit_then_hard_error_is_wrapped(self, monkeypatch):
        monkeypatch.setattr("messengers.telegram.asyncio.sleep", AsyncMock())
        limited = TelegramRetryAfter(method=MagicMock(), message="Flood", retry_after=1)
        blocked = TelegramForbiddenError(method=MagicMock(), message="blocked")
        bot = make_bot(side_effect=[limited, blocked])

        with pytest.raises(MessengerError):
            await TelegramSender(bot).send("123", "hello")

    def test_declares_its_messenger(self):
        assert TelegramSender.messenger is Messenger.TELEGRAM
        assert issubclass(TelegramSender, MessageSender)
        assert not issubclass(MessengerError, TelegramAPIError)


class TestSendMessage:
    async def test_unconfigured_messenger_raises(self):
        with pytest.raises(MessengerError, match="not configured"):
            await send_message(Messenger.TELEGRAM, "123", "hi")

    async def test_setup_registers_telegram(self):
        bot = make_bot()
        setup_messengers(bot)

        assert isinstance(messengers._senders[Messenger.TELEGRAM], TelegramSender)

        await send_message(Messenger.TELEGRAM, "123", "hi")
        bot.send_message.assert_awaited_once_with(chat_id="123", text="hi")

    async def test_recipient_is_converted_to_str(self):
        bot = make_bot()
        setup_messengers(bot)

        await send_message(Messenger.TELEGRAM, 123, "hi")

        bot.send_message.assert_awaited_once_with(chat_id="123", text="hi")

    async def test_delivery_failure_surfaces_as_messenger_error(self):
        bot = make_bot(side_effect=TelegramBadRequest(method=MagicMock(), message="nope"))
        setup_messengers(bot)

        with pytest.raises(MessengerError):
            await send_message(Messenger.TELEGRAM, "123", "hi")

    async def test_setup_is_idempotent(self):
        setup_messengers(make_bot())
        setup_messengers(make_bot())

        assert list(messengers._senders) == [Messenger.TELEGRAM]
