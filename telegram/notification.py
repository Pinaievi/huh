from aiogram import Bot

DEADLINE_TEXT = "The deadline for task {task_id} is approaching, don't forget to submit it."


def build_deadline_message(task_id: str) -> str:
    return DEADLINE_TEXT.format(task_id=task_id)


async def send_deadline_notification(bot: Bot, user_id: int, task_id: str) -> None:
    await bot.send_message(chat_id=user_id, text=build_deadline_message(task_id))
