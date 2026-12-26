import asyncio
import logging

from aiogram import Bot
from aiogram.exceptions import TelegramAPIError, TelegramRetryAfter

from messengers.base import MessageSender, Messenger, MessengerError

logger = logging.getLogger(__name__)

MAX_RETRIES = 2
MAX_RETRY_WAIT_SECONDS = 30


class TelegramSender(MessageSender):
    messenger = Messenger.TELEGRAM

    def __init__(self, bot: Bot) -> None:
        self._bot = bot

    async def send(self, recipient: str, text: str) -> None:
        """Send the message, waiting and retrying when Telegram says we are rate limited."""
        for attempt in range(MAX_RETRIES + 1):
            try:
                await self._bot.send_message(chat_id=recipient, text=text)
                return
            except TelegramRetryAfter as exc:
                if attempt == MAX_RETRIES or exc.retry_after > MAX_RETRY_WAIT_SECONDS:
                    raise MessengerError(f"Telegram: {exc}") from exc
                logger.warning("Telegram rate limit, retrying in %ss", exc.retry_after)
                await asyncio.sleep(exc.retry_after)
            except TelegramAPIError as exc:
                raise MessengerError(f"Telegram: {exc}") from exc
