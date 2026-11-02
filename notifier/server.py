import hmac
import logging

from aiohttp import web

from config import NOTIFIER_API_TOKEN
from messengers import Messenger, MessengerError
from notification import send_deadline_notification

logger = logging.getLogger(__name__)


def _error(status: int, message: str) -> web.Response:
    return web.json_response({"status": "error", "error": message}, status=status)


def _is_authorized(request: web.Request) -> bool:
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    return scheme == "Bearer" and hmac.compare_digest(token, NOTIFIER_API_TOKEN)


async def post_notification(request: web.Request) -> web.Response:
    if not _is_authorized(request):
        return _error(401, "invalid or missing token")

    try:
        body = await request.json()
        messenger = Messenger(body["messenger"])
        recipient = str(body["recipient"]).strip()
        task_id = str(body["task_id"]).strip()
    except (ValueError, KeyError, TypeError):
        return _error(400, "expected JSON with messenger (telegram|whatsapp), recipient, task_id")

    if messenger is Messenger.WHATSAPP:
        recipient = "".join(ch for ch in recipient if ch.isdigit())
    if not recipient or not task_id:
        return _error(400, "recipient and task_id must not be empty")

    try:
        await send_deadline_notification(messenger, recipient, task_id)
    except MessengerError as exc:
        logger.warning("Notification to %s failed: %s", messenger, exc)
        return _error(502, str(exc))

    return web.json_response({"status": "sent"})


def create_app() -> web.Application:
    app = web.Application()
    app.add_routes([web.post("/notifications", post_notification)])
    return app
