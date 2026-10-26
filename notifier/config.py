from pathlib import Path

from dotenv import load_dotenv
import os

load_dotenv(Path(__file__).parent / "config" / ".env")

API_KEY = os.getenv("API_KEY")

if not API_KEY:
    raise RuntimeError("API_KEY is not set in config/.env")

# Optional: Viber and WhatsApp are enabled only when their credentials are set.
VIBER_AUTH_TOKEN = os.getenv("VIBER_AUTH_TOKEN")
VIBER_SENDER_NAME = os.getenv("VIBER_SENDER_NAME", "Trello+")

WHATSAPP_ACCESS_TOKEN = os.getenv("WHATSAPP_ACCESS_TOKEN")
WHATSAPP_PHONE_NUMBER_ID = os.getenv("WHATSAPP_PHONE_NUMBER_ID")
