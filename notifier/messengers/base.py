from abc import ABC, abstractmethod
from enum import StrEnum


class Messenger(StrEnum):
    TELEGRAM = "telegram"
    VIBER = "viber"
    WHATSAPP = "whatsapp"


class MessengerError(Exception):
    """Raised when a message could not be delivered."""


class MessageSender(ABC):
    messenger: Messenger

    @abstractmethod
    async def send(self, recipient: str, text: str) -> None:
        """Deliver `text` to `recipient` (chat ID / Viber user ID / phone number)."""
