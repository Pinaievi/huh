import logging

import aiohttp
from aiogram import Router
from aiogram.filters import CommandObject, CommandStart
from aiogram.types import Message

from config import BACKEND_URL, TELEGRAM_WEBHOOK_SECRET

router = Router()
logger = logging.getLogger(__name__)

WEBHOOK_PATH = "/api/telegram/webhook"
REQUEST_TIMEOUT = aiohttp.ClientTimeout(total=10)


async def forward_link_code(message: Message, code: str) -> bool:
    """Hand `/start <code>` to the website's backend, which links the account and answers in the chat.

    The backend expects Telegram to call its webhook. This bot reads updates by polling instead,
    so it passes the one update the backend cares about on by itself.
    Returns False when the backend could not take it.
    """
    update = {
        "message": {
            "message_id": message.message_id,
            "text": f"/start {code}",
            "chat": {"id": message.chat.id},
            "from": {"id": message.from_user.id},
        },
    }
    headers = {"X-Telegram-Bot-Api-Secret-Token": TELEGRAM_WEBHOOK_SECRET} if TELEGRAM_WEBHOOK_SECRET else {}
    url = f"{BACKEND_URL}{WEBHOOK_PATH}"

    try:
        async with aiohttp.ClientSession(timeout=REQUEST_TIMEOUT) as session:
            async with session.post(url, json=update, headers=headers) as response:
                if response.status < 300:
                    return True
                logger.error("Backend answered %s to the link code at %s", response.status, url)
                return False
    except (aiohttp.ClientError, TimeoutError) as exc:
        logger.error("Could not reach the backend at %s: %s", url, exc)
        return False


@router.message(CommandStart())
async def cmd_start(message: Message, command: CommandObject | None = None) -> None:
    code = (command.args or "").strip() if command else ""
    if not code:
        await message.answer("Hello! Welcome to the bot.")
        return

    # On success the backend replies in the chat itself, so the bot stays quiet.
    if not await forward_link_code(message, code):
        await message.answer("Could not reach Synchro right now. Try again in a minute.")
