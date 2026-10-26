from messengers import Messenger, send_message

DEADLINE_TEXT = "The deadline for task {task_id} is approaching, don't forget to submit it."


def build_deadline_message(task_id: str) -> str:
    return DEADLINE_TEXT.format(task_id=task_id)


async def send_deadline_notification(messenger: Messenger, recipient: str, task_id: str) -> None:
    await send_message(messenger, recipient, build_deadline_message(task_id))
