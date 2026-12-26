from aiogram import Router
from aiogram.filters import Command
from aiogram.types import Message

from handlers.test_api import call_own_api

router = Router()


@router.message(Command("test_sprint", ignore_case=True))
async def cmd_test_sprint(message: Message) -> None:
    await call_own_api(message, "/sprints/completed", "sprint_id", "TEST")
