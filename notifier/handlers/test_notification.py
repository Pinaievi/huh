from aiogram import Router
from aiogram.filters import Command
from aiogram.types import Message

from database import get_task_id, get_user_id
from messengers import Messenger
from notification import send_deadline_notification

router = Router()


@router.message(Command("test_notification", ignore_case=True))
async def cmd_test_notification(message: Message) -> None:
    user_id = await get_user_id(message.from_user.id)
    if user_id is None:
        await message.answer("You are not registered yet.")
        return

    task_id = await get_task_id(user_id)
    await send_deadline_notification(Messenger.TELEGRAM, str(user_id), task_id)
