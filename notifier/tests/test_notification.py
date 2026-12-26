from unittest.mock import AsyncMock

import pytest

import notification
from messengers import Messenger


def test_deadline_message():
    assert notification.build_deadline_message("42") == (
        "The deadline for task 42 is approaching, don't forget to submit it."
    )


def test_sprint_completed_message():
    assert notification.build_sprint_completed_message("5") == "Sprint 5 is completed."


def test_task_updated_message():
    assert notification.build_task_updated_message("42") == "Task 42 was changed."


@pytest.mark.parametrize(
    ("send_fn", "builder", "entity_id"),
    [
        (notification.send_deadline_notification, notification.build_deadline_message, "42"),
        (
            notification.send_sprint_completed_notification,
            notification.build_sprint_completed_message,
            "5",
        ),
        (notification.send_task_updated_notification, notification.build_task_updated_message, "7"),
    ],
)
async def test_send_functions_pass_built_text_to_messenger(monkeypatch, send_fn, builder, entity_id):
    send_message = AsyncMock()
    monkeypatch.setattr(notification, "send_message", send_message)

    await send_fn(Messenger.TELEGRAM, "100", entity_id)

    send_message.assert_awaited_once_with(Messenger.TELEGRAM, "100", builder(entity_id))
