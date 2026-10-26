from aiogram import Bot
from aiogram.exceptions import TelegramAPIError

from messengers.base import MessageSender, Messenger, MessengerError


class TelegramSender(MessageSender):
    messenger = Messenger.TELEGRAM

    def __init__(self, bot: Bot) -> None:
        self._bot = bot

    async def send(self, recipient: str, text: str) -> None:
        try:
            await self._bot.send_message(chat_id=recipient, text=text)
        except TelegramAPIError as exc:
            raise MessengerError(f"Telegram: {exc}") from exc
