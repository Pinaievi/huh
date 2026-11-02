import aiohttp
from aiogram import Router
from aiogram.filters import Command
from aiogram.types import Message

from config import NOTIFIER_API_PORT, NOTIFIER_API_TOKEN
from database import get_user_id
from messengers import Messenger

router = Router()

TEST_SPRINT_ID = "TEST"


@router.message(Command("test_sprint", ignore_case=True))
async def cmd_test_sprint(message: Message) -> None:
    """Call our own POST /sprints/completed the way the website will."""
    if not NOTIFIER_API_TOKEN:
        await message.answer("NOTIFIER_API_TOKEN is not set, the HTTP API is disabled.")
        return

    user_id = await get_user_id(message.from_user.id)
    if user_id is None:
        await message.answer("You are not registered yet.")
        return

    payload = {
        "messenger": Messenger.TELEGRAM,
        "recipients": [str(user_id)],
        "sprint_id": TEST_SPRINT_ID,
    }
    headers = {"Authorization": f"Bearer {NOTIFIER_API_TOKEN}"}
    url = f"http://127.0.0.1:{NOTIFIER_API_PORT}/sprints/completed"

    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(url, json=payload, headers=headers) as response:
                data = await response.json(content_type=None)
                status = response.status
    except aiohttp.ClientError as exc:
        await message.answer(f"Request to {url} failed: {exc}")
        return

    # On success the sprint notification itself arrives as a separate message.
    await message.answer(f"POST /sprints/completed -> {status}\n{data}")
