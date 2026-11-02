from messengers import Messenger, send_message

DEADLINE_TEXT = "The deadline for task {task_id} is approaching, don't forget to submit it."


SPRINT_COMPLETED_TEXT = "Sprint {sprint_id} is completed."


def build_deadline_message(task_id: str) -> str:
    return DEADLINE_TEXT.format(task_id=task_id)


def build_sprint_completed_message(sprint_id: str) -> str:
    # TODO: add the sprint report (done / not done tasks, time spent) once analytics exist.
    return SPRINT_COMPLETED_TEXT.format(sprint_id=sprint_id)


async def send_deadline_notification(messenger: Messenger, recipient: str, task_id: str) -> None:
    await send_message(messenger, recipient, build_deadline_message(task_id))


async def send_sprint_completed_notification(
    messenger: Messenger, recipient: str, sprint_id: str
) -> None:
    await send_message(messenger, recipient, build_sprint_completed_message(sprint_id))
