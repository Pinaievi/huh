import hmac
import logging

from aiohttp import web

from config import NOTIFIER_API_TOKEN
from messengers import Messenger, MessengerError
from notification import send_deadline_notification, send_sprint_completed_notification

logger = logging.getLogger(__name__)


def _error(status: int, message: str) -> web.Response:
    return web.json_response({"status": "error", "error": message}, status=status)


def _is_authorized(request: web.Request) -> bool:
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    return scheme == "Bearer" and hmac.compare_digest(token, NOTIFIER_API_TOKEN)


async def post_notification(request: web.Request) -> web.Response:
    """Deadline reminder. Body: {"messenger": "telegram", "recipient": "123456789", "task_id": "42"}

    502 means delivery failed, so the website can fall back to its own notification.
    """
    if not _is_authorized(request):
        return _error(401, "invalid or missing token")

    try:
        body = await request.json()
        messenger = Messenger(body["messenger"])
        recipient = str(body["recipient"]).strip()
        task_id = str(body["task_id"]).strip()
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


async def post_sprint_completed(request: web.Request) -> web.Response:
    """Sprint finished (stub).

    Body: {"messenger": "telegram", "recipients": ["123456789", "987654321"], "sprint_id": "5"}

    Every recipient is tried even if an earlier one fails. Response lists who got the
    message and who did not; 502 means at least one failed, so the website can fall back
    to an on-site notification for the `failed` recipients only.
    """
    if not _is_authorized(request):
        return _error(401, "invalid or missing token")

    try:
        body = await request.json()
        messenger = Messenger(body["messenger"])
        raw_recipients = body["recipients"]
        sprint_id = str(body["sprint_id"]).strip()
        if not isinstance(raw_recipients, list):
            raise TypeError("recipients must be a list")
        recipients = list(dict.fromkeys(str(r).strip() for r in raw_recipients))
    except (ValueError, KeyError, TypeError):
        return _error(400, "expected JSON with messenger (telegram), recipients (list), sprint_id")

    if not sprint_id or not recipients or "" in recipients:
        return _error(400, "sprint_id and recipients must not be empty")

    sent: list[str] = []
    failed: list[dict[str, str]] = []
    for recipient in recipients:
        try:
            await send_sprint_completed_notification(messenger, recipient, sprint_id)
            sent.append(recipient)
        except MessengerError as exc:
            logger.warning("Sprint notification to %s %s failed: %s", messenger, recipient, exc)
            failed.append({"recipient": recipient, "error": str(exc)})

    status = "sent" if not failed else "partial" if sent else "failed"
    return web.json_response(
        {"status": status, "sent": sent, "failed": failed}, status=502 if failed else 200
    )


def create_app() -> web.Application:
    app = web.Application()
    app.add_routes(
        [
            web.post("/notifications", post_notification),
            web.post("/sprints/completed", post_sprint_completed),
        ]
    )
    return app
