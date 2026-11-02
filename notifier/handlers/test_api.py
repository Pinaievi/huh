import aiohttp
from aiogram.types import Message

from config import NOTIFIER_API_PORT, NOTIFIER_API_TOKEN
from database import get_user_id
from messengers import Messenger


async def call_own_api(message: Message, path: str, id_field: str, entity_id: str) -> None:
    """POST to our own HTTP API the way the website will, and report the response."""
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
        id_field: entity_id,
    }
    headers = {"Authorization": f"Bearer {NOTIFIER_API_TOKEN}"}
    url = f"http://127.0.0.1:{NOTIFIER_API_PORT}{path}"

    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(url, json=payload, headers=headers) as response:
                data = await response.json(content_type=None)
                status = response.status
    except aiohttp.ClientError as exc:
        await message.answer(f"Request to {url} failed: {exc}")
        return

    await message.answer(f"POST {path} -> {status}\n{data}")
