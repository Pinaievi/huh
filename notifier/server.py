import asyncio
import hmac
import logging
from collections.abc import Awaitable, Callable
from typing import Any

from aiohttp import web

from config import NOTIFIER_API_TOKEN
from messengers import Messenger, MessengerError
from notification import (
    send_deadline_notification,
    send_sprint_completed_notification,
    send_task_updated_notification,
)

logger = logging.getLogger(__name__)

SendFn = Callable[[Messenger, str, str], Awaitable[None]]

MAX_CONCURRENT_SENDS = 20


def _error(status: int, message: str) -> web.Response:
    return web.json_response({"status": "error", "error": message}, status=status)


def _is_authorized(request: web.Request) -> bool:
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    if scheme != "Bearer":
        return False
    return hmac.compare_digest(
        token.encode("utf-8", "surrogateescape"),
        NOTIFIER_API_TOKEN.encode("utf-8"),
    )


def _as_id(value: Any) -> str:
    """Accept only a string or an integer as an identifier; anything else is a bad request.

    Without this, null would become the string "None" and a list or object would be
    sent to Telegram as its repr.
    """
    if isinstance(value, bool) or not isinstance(value, (str, int)):
        raise TypeError("identifier must be a string or an integer")
    return str(value).strip()


async def post_notification(request: web.Request) -> web.Response:
    """Deadline reminder. Body: {"messenger": "telegram", "recipient": "123456789", "task_id": "42"}

    502 means delivery failed, so the website can fall back to its own notification.
    """
    if not _is_authorized(request):
        return _error(401, "invalid or missing token")

    try:
        body = await request.json()
        messenger = Messenger(body["messenger"])
        recipient = _as_id(body["recipient"])
        task_id = _as_id(body["task_id"])
    except (ValueError, KeyError, TypeError):
        return _error(400, "expected JSON with messenger (telegram), recipient, task_id")

    if not recipient or not task_id:
        return _error(400, "recipient and task_id must not be empty")

    try:
        await send_deadline_notification(messenger, recipient, task_id)
    except MessengerError as exc:
        logger.warning("Notification to %s failed: %s", messenger, exc)
        return _error(502, str(exc))

    return web.json_response({"status": "sent"})


async def _notify_recipients(request: web.Request, id_field: str, send: SendFn) -> web.Response:
    """Send one notification to every recipient in the body's `recipients` list.

    Every recipient is tried even if an earlier one fails, with at most
    MAX_CONCURRENT_SENDS deliveries in flight. Response lists who got the
    message and who did not, in request order; 502 means at least one failed, so the
    website can fall back to an on-site notification for the `failed` recipients only.
    """
    if not _is_authorized(request):
        return _error(401, "invalid or missing token")

    try:
        body = await request.json()
        messenger = Messenger(body["messenger"])
        raw_recipients = body["recipients"]
        entity_id = _as_id(body[id_field])
        if not isinstance(raw_recipients, list):
            raise TypeError("recipients must be a list")
        recipients = list(dict.fromkeys(_as_id(r) for r in raw_recipients))
    except (ValueError, KeyError, TypeError):
        return _error(400, f"expected JSON with messenger (telegram), recipients (list), {id_field}")

    if not entity_id or not recipients or "" in recipients:
        return _error(400, f"{id_field} and recipients must not be empty")

    semaphore = asyncio.Semaphore(MAX_CONCURRENT_SENDS)

    async def deliver(recipient: str) -> str | None:
        async with semaphore:
            try:
                await send(messenger, recipient, entity_id)
            except MessengerError as exc:
                logger.warning("Notification to %s %s failed: %s", messenger, recipient, exc)
                return str(exc)
        return None

    errors = await asyncio.gather(*(deliver(r) for r in recipients))

    sent = [r for r, error in zip(recipients, errors) if error is None]
    failed = [
        {"recipient": r, "error": error} for r, error in zip(recipients, errors) if error is not None
    ]

    status = "sent" if not failed else "partial" if sent else "failed"
    return web.json_response(
        {"status": status, "sent": sent, "failed": failed}, status=502 if failed else 200
    )


async def post_sprint_completed(request: web.Request) -> web.Response:
    """Sprint finished (stub).

    Body: {"messenger": "telegram", "recipients": ["123456789", "987654321"], "sprint_id": "5"}
    """
    return await _notify_recipients(request, "sprint_id", send_sprint_completed_notification)


async def post_task_updated(request: web.Request) -> web.Response:
    """Task changed (stub).

    Body: {"messenger": "telegram", "recipients": ["123456789", "987654321"], "task_id": "42"}
    """
    return await _notify_recipients(request, "task_id", send_task_updated_notification)


def create_app() -> web.Application:
    app = web.Application()
    app.add_routes(
        [
            web.post("/notifications", post_notification),
            web.post("/sprints/completed", post_sprint_completed),
            web.post("/tasks/updated", post_task_updated),
        ]
    )
    return app
