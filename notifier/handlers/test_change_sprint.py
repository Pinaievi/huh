from aiogram import Router
from aiogram.filters import Command
from aiogram.types import Message

from database import PLACEHOLDER_TASK_ID
from handlers.test_api import call_own_api

router = Router()


@router.message(Command("test_change_sprint", ignore_case=True))
async def cmd_test_change_sprint(message: Message) -> None:
    await call_own_api(message, "/tasks/updated", "task_id", PLACEHOLDER_TASK_ID)
