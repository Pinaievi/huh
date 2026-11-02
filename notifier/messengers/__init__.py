from aiogram import Bot

from messengers.base import MessageSender, Messenger, MessengerError
from messengers.telegram import TelegramSender

__all__ = ["Messenger", "MessengerError", "setup_messengers", "send_message"]

_senders: dict[Messenger, MessageSender] = {}


def setup_messengers(bot: Bot) -> None:
    """Register every messenger that is configured. Telegram is always on."""
    senders: list[MessageSender] = [TelegramSender(bot)]

    _senders.update({sender.messenger: sender for sender in senders})


async def send_message(messenger: Messenger, recipient: str, text: str) -> None:
    """Send `text` to `recipient` through the chosen messenger.

    `recipient` is the messenger-specific address: Telegram chat ID.
    """
    sender = _senders.get(messenger)
    if sender is None:
        raise MessengerError(f"{messenger} is not configured")
    await sender.send(str(recipient), text)
