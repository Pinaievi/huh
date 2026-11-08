import socket
from unittest.mock import AsyncMock, MagicMock

import pytest
from aiohttp.test_utils import TestServer

import server
from database import PLACEHOLDER_TASK_ID
from handlers import start, test_api, test_change_sprint, test_notification, test_sprint
from messengers import Messenger, MessengerError
from server import create_app


def make_message(user_id: int = 555) -> MagicMock:
    message = MagicMock()
    message.from_user.id = user_id
    message.answer = AsyncMock()
    return message


def answer_text(message: MagicMock) -> str:
    message.answer.assert_awaited_once()
    return message.answer.await_args.args[0]


def unused_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


# --- /start -----------------------------------------------------------------------------


async def test_start_greets_user():
    message = make_message()

    await start.cmd_start(message)

    assert answer_text(message) == "Hello! Welcome to the bot."


# --- /test_notification -----------------------------------------------------------------


async def test_test_notification_sends_deadline(monkeypatch):
    send = AsyncMock()
    monkeypatch.setattr(test_notification, "get_user_id", AsyncMock(return_value=77))
    monkeypatch.setattr(test_notification, "get_task_id", AsyncMock(return_value="T-1"))
    monkeypatch.setattr(test_notification, "send_deadline_notification", send)

    await test_notification.cmd_test_notification(make_message(user_id=555))

    send.assert_awaited_once_with(Messenger.TELEGRAM, "77", "T-1")


async def test_test_notification_looks_up_user_by_telegram_id(monkeypatch):
    get_user_id = AsyncMock(return_value=77)
    get_task_id = AsyncMock(return_value="T-1")
    monkeypatch.setattr(test_notification, "get_user_id", get_user_id)
    monkeypatch.setattr(test_notification, "get_task_id", get_task_id)
    monkeypatch.setattr(test_notification, "send_deadline_notification", AsyncMock())

    await test_notification.cmd_test_notification(make_message(user_id=555))

    get_user_id.assert_awaited_once_with(555)
    get_task_id.assert_awaited_once_with(77)


async def test_test_notification_unregistered_user(monkeypatch):
    send = AsyncMock()
    monkeypatch.setattr(test_notification, "get_user_id", AsyncMock(return_value=None))
    monkeypatch.setattr(test_notification, "send_deadline_notification", send)
    message = make_message()

    await test_notification.cmd_test_notification(message)

    assert answer_text(message) == "You are not registered yet."
    send.assert_not_awaited()


# --- call_own_api -----------------------------------------------------------------------


async def test_call_own_api_without_token(monkeypatch):
    monkeypatch.setattr(test_api, "NOTIFIER_API_TOKEN", None)
    message = make_message()

    await test_api.call_own_api(message, "/tasks/updated", "task_id", "1")

    assert "HTTP API is disabled" in answer_text(message)


async def test_call_own_api_unregistered_user(monkeypatch):
    monkeypatch.setattr(test_api, "get_user_id", AsyncMock(return_value=None))
    message = make_message()

    await test_api.call_own_api(message, "/tasks/updated", "task_id", "1")

    assert answer_text(message) == "You are not registered yet."


async def test_call_own_api_reports_connection_error(monkeypatch):
    monkeypatch.setattr(test_api, "NOTIFIER_API_PORT", unused_port())
    message = make_message()

    await test_api.call_own_api(message, "/tasks/updated", "task_id", "1")

    text = answer_text(message)
    assert text.startswith("Request to http://127.0.0.1:")
    assert "failed" in text


@pytest.fixture
async def live_api(monkeypatch):
    """Run the real HTTP app on a free port and point call_own_api at it."""
    sprint, task = AsyncMock(), AsyncMock()
    monkeypatch.setattr(server, "send_sprint_completed_notification", sprint)
    monkeypatch.setattr(server, "send_task_updated_notification", task)

    async with TestServer(create_app(), host="127.0.0.1") as test_server:
        monkeypatch.setattr(test_api, "NOTIFIER_API_PORT", test_server.port)
        yield {"sprint": sprint, "task": task}


async def test_call_own_api_posts_to_the_real_endpoint(live_api):
    message = make_message(user_id=555)

    await test_api.call_own_api(message, "/tasks/updated", "task_id", "42")

    # database.get_user_id echoes the telegram id back, so the recipient is "555".
    live_api["task"].assert_awaited_once_with(Messenger.TELEGRAM, "555", "42")
    text = answer_text(message)
    assert text.startswith("POST /tasks/updated -> 200")
    assert "'status': 'sent'" in text


async def test_call_own_api_reports_failed_delivery(live_api):
    live_api["task"].side_effect = MessengerError("Telegram: blocked")
    message = make_message()

    await test_api.call_own_api(message, "/tasks/updated", "task_id", "42")

    text = answer_text(message)
    assert text.startswith("POST /tasks/updated -> 502")
    assert "Telegram: blocked" in text


async def test_call_own_api_reports_bad_token(live_api, monkeypatch):
    monkeypatch.setattr(test_api, "NOTIFIER_API_TOKEN", "wrong-token")
    message = make_message()

    await test_api.call_own_api(message, "/tasks/updated", "task_id", "42")

    assert answer_text(message).startswith("POST /tasks/updated -> 401")
    live_api["task"].assert_not_awaited()


# --- /test_sprint and /test_change_sprint -----------------------------------------------


async def test_test_sprint_calls_sprint_endpoint(monkeypatch):
    call = AsyncMock()
    monkeypatch.setattr(test_sprint, "call_own_api", call)
    message = make_message()

    await test_sprint.cmd_test_sprint(message)

    call.assert_awaited_once_with(message, "/sprints/completed", "sprint_id", "TEST")


async def test_test_change_sprint_calls_task_endpoint(monkeypatch):
    call = AsyncMock()
    monkeypatch.setattr(test_change_sprint, "call_own_api", call)
    message = make_message()

    await test_change_sprint.cmd_test_change_sprint(message)

    call.assert_awaited_once_with(message, "/tasks/updated", "task_id", PLACEHOLDER_TASK_ID)


async def test_test_sprint_end_to_end(live_api):
    message = make_message(user_id=9)

    await test_sprint.cmd_test_sprint(message)

    live_api["sprint"].assert_awaited_once_with(Messenger.TELEGRAM, "9", "TEST")
    assert answer_text(message).startswith("POST /sprints/completed -> 200")


async def test_test_change_sprint_end_to_end(live_api):
    message = make_message(user_id=9)

    await test_change_sprint.cmd_test_change_sprint(message)

    live_api["task"].assert_awaited_once_with(Messenger.TELEGRAM, "9", PLACEHOLDER_TASK_ID)
    assert answer_text(message).startswith("POST /tasks/updated -> 200")
