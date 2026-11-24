from pathlib import Path

from dotenv import load_dotenv
import os

load_dotenv(Path(__file__).parent / "config" / ".env")

API_KEY = os.getenv("API_KEY")

if not API_KEY:
    raise RuntimeError("API_KEY is not set in config/.env")

NOTIFIER_API_TOKEN = os.getenv("NOTIFIER_API_TOKEN")
NOTIFIER_API_HOST = os.getenv("NOTIFIER_API_HOST", "127.0.0.1")
NOTIFIER_API_PORT = int(os.getenv("NOTIFIER_API_PORT", "8080"))

# The website's backend: `/start <code>` messages are passed to it to link a Telegram account.
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:3000").rstrip("/")
TELEGRAM_WEBHOOK_SECRET = os.getenv("TELEGRAM_WEBHOOK_SECRET") or None
