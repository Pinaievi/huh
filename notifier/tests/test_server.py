import asyncio
from unittest.mock import AsyncMock

import pytest
from aiohttp.test_utils import TestClient, TestServer

import server
from messengers import MessengerError
from server import create_app


@pytest.fixture
def senders(monkeypatch):
    """Replace the three notification functions the endpoints call."""
    mocks = {
        "deadline": AsyncMock(),
        "sprint": AsyncMock(),
        "task": AsyncMock(),
    }
    monkeypatch.setattr(server, "send_deadline_notification", mocks["deadline"])
    monkeypatch.setattr(server, "send_sprint_completed_notification", mocks["sprint"])
    monkeypatch.setattr(server, "send_task_updated_notification", mocks["task"])
    return mocks


@pytest.fixture
async def client(senders):
    async with TestClient(TestServer(create_app())) as test_client:
        yield test_client


ENDPOINTS = [
    ("/notifications", {"messenger": "telegram", "recipient": "1", "task_id": "42"}),
    ("/sprints/completed", {"messenger": "telegram", "recipients": ["1"], "sprint_id": "5"}),
    ("/tasks/updated", {"messenger": "telegram", "recipients": ["1"], "task_id": "42"}),
]


@pytest.mark.parametrize(("path", "body"), ENDPOINTS)
@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": "Bearer wrong"},
        {"Authorization": "Bearer"},
        {"Authorization": "test-token"},
        {"Authorization": "Basic test-token"},
        {"Authorization": "bearer test-token"},
        {"Authorization": "Bearer test-token extra"},
    ],
)
async def test_rejects_bad_credentials(client, senders, path, body, headers):
    response = await client.post(path, json=body, headers=headers)

    assert response.status == 401
    assert (await response.json())["status"] == "error"
    for mock in senders.values():
        mock.assert_not_awaited()


@pytest.mark.parametrize(("path", "body"), ENDPOINTS)
async def test_auth_is_checked_before_body_is_parsed(client, path, body):
    response = await client.post(path, data="not json")

    assert response.status == 401


async def test_non_ascii_token_is_rejected_not_a_server_error(client):
    response = await client.post(
        "/notifications",
        json=ENDPOINTS[0][1],
        headers={"Authorization": "Bearer токен"},
    )

    assert response.status == 401


async def test_unknown_route_and_method(client, auth_headers):
    assert (await client.post("/nope", headers=auth_headers)).status == 404
    assert (await client.get("/notifications", headers=auth_headers)).status == 405


async def test_notification_sent(client, senders, auth_headers):
    response = await client.post(
        "/notifications",
        json={"messenger": "telegram", "recipient": "123", "task_id": "42"},
        headers=auth_headers,
    )

    assert response.status == 200
    assert await response.json() == {"status": "sent"}
    senders["deadline"].assert_awaited_once_with("telegram", "123", "42")


async def test_notification_normalizes_values(client, senders, auth_headers):
    response = await client.post(
        "/notifications",
        json={"messenger": "telegram", "recipient": 123, "task_id": 42},
        headers=auth_headers,
    )

    assert response.status == 200
    senders["deadline"].assert_awaited_once_with("telegram", "123", "42")


async def test_notification_strips_whitespace(client, senders, auth_headers):
    await client.post(
        "/notifications",
        json={"messenger": "telegram", "recipient": " 123 ", "task_id": " 42 "},
        headers=auth_headers,
    )

    senders["deadline"].assert_awaited_once_with("telegram", "123", "42")


@pytest.mark.parametrize(
    "body",
    [
        {"messenger": "telegram", "recipient": "1"},
        {"messenger": "telegram", "task_id": "42"},
        {"recipient": "1", "task_id": "42"},
        {"messenger": "viber", "recipient": "1", "task_id": "42"},
        {"messenger": "Telegram", "recipient": "1", "task_id": "42"},
        {"messenger": None, "recipient": "1", "task_id": "42"},
        [],
        "text",
        42,
        {"messenger": "telegram", "recipient": None, "task_id": "42"},
        {"messenger": "telegram", "recipient": "1", "task_id": None},
        {"messenger": "telegram", "recipient": ["1"], "task_id": "42"},
        {"messenger": "telegram", "recipient": {"id": 1}, "task_id": "42"},
        {"messenger": "telegram", "recipient": True, "task_id": "42"},
        {"messenger": "telegram", "recipient": 1.5, "task_id": "42"},
    ],
)
async def test_notification_bad_request(client, senders, auth_headers, body):
    response = await client.post("/notifications", json=body, headers=auth_headers)

    assert response.status == 400
    assert (await response.json())["status"] == "error"
    senders["deadline"].assert_not_awaited()


async def test_notification_invalid_json(client, senders, auth_headers):
    response = await client.post("/notifications", data="{oops", headers=auth_headers)

    assert response.status == 400
    senders["deadline"].assert_not_awaited()


async def test_notification_empty_body(client, auth_headers):
    response = await client.post("/notifications", headers=auth_headers)

    assert response.status == 400


@pytest.mark.parametrize(
    "body",
    [
        {"messenger": "telegram", "recipient": "", "task_id": "42"},
        {"messenger": "telegram", "recipient": "   ", "task_id": "42"},
        {"messenger": "telegram", "recipient": "1", "task_id": ""},
        {"messenger": "telegram", "recipient": "1", "task_id": "  "},
    ],
)
async def test_notification_empty_values(client, senders, auth_headers, body):
    response = await client.post("/notifications", json=body, headers=auth_headers)

    assert response.status == 400
    assert "must not be empty" in (await response.json())["error"]
    senders["deadline"].assert_not_awaited()


async def test_notification_delivery_failure_is_502(client, senders, auth_headers):
    senders["deadline"].side_effect = MessengerError("Telegram: chat not found")

    response = await client.post(
        "/notifications",
        json={"messenger": "telegram", "recipient": "1", "task_id": "42"},
        headers=auth_headers,
    )

    assert response.status == 502
    assert await response.json() == {"status": "error", "error": "Telegram: chat not found"}


MULTI = [
    pytest.param("/sprints/completed", "sprint_id", "sprint", id="sprint"),
    pytest.param("/tasks/updated", "task_id", "task", id="task"),
]


@pytest.mark.parametrize(("path", "id_field", "sender"), MULTI)
async def test_multi_all_sent(client, senders, auth_headers, path, id_field, sender):
    response = await client.post(
        path,
        json={"messenger": "telegram", "recipients": ["1", "2"], id_field: "9"},
        headers=auth_headers,
    )

    assert response.status == 200
    assert await response.json() == {"status": "sent", "sent": ["1", "2"], "failed": []}
    assert [call.args for call in senders[sender].await_args_list] == [
        ("telegram", "1", "9"),
        ("telegram", "2", "9"),
    ]


@pytest.mark.parametrize(("path", "id_field", "sender"), MULTI)
async def test_multi_only_calls_its_own_sender(client, senders, auth_headers, path, id_field, sender):
    await client.post(
        path,
        json={"messenger": "telegram", "recipients": ["1"], id_field: "9"},
        headers=auth_headers,
    )

    for name, mock in senders.items():
        if name == sender:
            mock.assert_awaited_once()
        else:
            mock.assert_not_awaited()


@pytest.mark.parametrize(("path", "id_field", "sender"), MULTI)
async def test_multi_partial_failure_still_tries_everyone(
    client, senders, auth_headers, path, id_field, sender
):
    senders[sender].side_effect = [None, MessengerError("blocked"), None]

    response = await client.post(
        path,
        json={"messenger": "telegram", "recipients": ["1", "2", "3"], id_field: "9"},
        headers=auth_headers,
    )

    assert response.status == 502
    assert await response.json() == {
        "status": "partial",
        "sent": ["1", "3"],
        "failed": [{"recipient": "2", "error": "blocked"}],
    }
    assert senders[sender].await_count == 3


@pytest.mark.parametrize(("path", "id_field", "sender"), MULTI)
async def test_multi_all_failed(client, senders, auth_headers, path, id_field, sender):
    senders[sender].side_effect = MessengerError("down")

    response = await client.post(
        path,
        json={"messenger": "telegram", "recipients": ["1", "2"], id_field: "9"},
        headers=auth_headers,
    )

    assert response.status == 502
    assert await response.json() == {
        "status": "failed",
        "sent": [],
        "failed": [
            {"recipient": "1", "error": "down"},
            {"recipient": "2", "error": "down"},
        ],
    }


@pytest.mark.parametrize(("path", "id_field", "sender"), MULTI)
async def test_multi_deduplicates_and_normalizes_recipients(
    client, senders, auth_headers, path, id_field, sender
):
    response = await client.post(
        path,
        json={"messenger": "telegram", "recipients": [1, "1", " 2 ", 2, "3"], id_field: 9},
        headers=auth_headers,
    )

    assert response.status == 200
    assert (await response.json())["sent"] == ["1", "2", "3"]
    assert [call.args[1:] for call in senders[sender].await_args_list] == [
        ("1", "9"),
        ("2", "9"),
        ("3", "9"),
    ]


@pytest.mark.parametrize(("path", "id_field", "sender"), MULTI)
@pytest.mark.parametrize(
    "extra",
    [
        {"recipients": "123"},
        {"recipients": None},
        {"recipients": {"a": 1}},
        {"recipients": [None]},
        {"recipients": ["1", ["2"]]},
        {"recipients": [True]},
        {"ID": None},
        {"messenger": "viber"},
        {"messenger": None},
    ],
)
async def test_multi_bad_request(client, senders, auth_headers, path, id_field, sender, extra):
    extra = {id_field if key == "ID" else key: value for key, value in extra.items()}
    body = {"messenger": "telegram", "recipients": ["1"], id_field: "9", **extra}

    response = await client.post(path, json=body, headers=auth_headers)

    assert response.status == 400
    assert (await response.json())["status"] == "error"
    senders[sender].assert_not_awaited()


@pytest.mark.parametrize(("path", "id_field", "sender"), MULTI)
@pytest.mark.parametrize("missing", ["messenger", "recipients", "id"])
async def test_multi_missing_field(client, senders, auth_headers, path, id_field, sender, missing):
    body = {"messenger": "telegram", "recipients": ["1"], id_field: "9"}
    del body[id_field if missing == "id" else missing]

    response = await client.post(path, json=body, headers=auth_headers)

    assert response.status == 400
    senders[sender].assert_not_awaited()


@pytest.mark.parametrize(("path", "id_field", "sender"), MULTI)
@pytest.mark.parametrize(
    "overrides",
    [
        {"recipients": []},
        {"recipients": [""]},
        {"recipients": ["1", "  "]},
        {"ID": ""},
        {"ID": "   "},
    ],
)
async def test_multi_empty_values(client, senders, auth_headers, path, id_field, sender, overrides):
    body = {"messenger": "telegram", "recipients": ["1"], id_field: "9"}
    for key, value in overrides.items():
        body[id_field if key == "ID" else key] = value

    response = await client.post(path, json=body, headers=auth_headers)

    assert response.status == 400
    assert "must not be empty" in (await response.json())["error"]
    senders[sender].assert_not_awaited()


@pytest.mark.parametrize(("path", "id_field", "sender"), MULTI)
async def test_multi_invalid_json(client, senders, auth_headers, path, id_field, sender):
    response = await client.post(path, data="{oops", headers=auth_headers)

    assert response.status == 400
    senders[sender].assert_not_awaited()


def test_create_app_registers_routes():
    routes = {(r.method, r.resource.canonical) for r in create_app().router.routes()}

    assert routes == {
        ("POST", "/notifications"),
        ("POST", "/sprints/completed"),
        ("POST", "/tasks/updated"),
    }


@pytest.mark.parametrize(("path", "id_field", "sender"), MULTI)
async def test_multi_sends_concurrently_and_keeps_request_order(
    client, senders, auth_headers, path, id_field, sender
):
    in_flight = 0
    peak = 0

    async def slow_send(messenger, recipient, entity_id):
        nonlocal in_flight, peak
        in_flight += 1
        peak = max(peak, in_flight)
        await asyncio.sleep(0.05 if recipient != "3" else 0.01)
        in_flight -= 1
        if recipient == "2":
            raise MessengerError("blocked")

    senders[sender].side_effect = slow_send

    response = await client.post(
        path,
        json={"messenger": "telegram", "recipients": ["1", "2", "3", "4"], id_field: "9"},
        headers=auth_headers,
    )

    assert peak == 4
    assert await response.json() == {
        "status": "partial",
        "sent": ["1", "3", "4"],
        "failed": [{"recipient": "2", "error": "blocked"}],
    }


@pytest.mark.parametrize(("path", "id_field", "sender"), MULTI)
async def test_multi_limits_concurrency(
    client, senders, auth_headers, monkeypatch, path, id_field, sender
):
    monkeypatch.setattr(server, "MAX_CONCURRENT_SENDS", 3)
    in_flight = 0
    peak = 0

    async def slow_send(messenger, recipient, entity_id):
        nonlocal in_flight, peak
        in_flight += 1
        peak = max(peak, in_flight)
        await asyncio.sleep(0.02)
        in_flight -= 1

    senders[sender].side_effect = slow_send

    response = await client.post(
        path,
        json={
            "messenger": "telegram",
            "recipients": [str(n) for n in range(1, 11)],
            id_field: "9",
        },
        headers=auth_headers,
    )

    assert response.status == 200
    assert peak == 3
    assert len((await response.json())["sent"]) == 10
