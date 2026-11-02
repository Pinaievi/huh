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

WHATSAPP_ACCESS_TOKEN = os.getenv("WHATSAPP_ACCESS_TOKEN")
WHATSAPP_PHONE_NUMBER_ID = os.getenv("WHATSAPP_PHONE_NUMBER_ID")
