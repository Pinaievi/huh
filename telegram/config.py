from pathlib import Path

from dotenv import load_dotenv
import os

load_dotenv(Path(__file__).parent / "config" / ".env")

API_KEY = os.getenv("API_KEY")

if not API_KEY:
    raise RuntimeError("API_KEY is not set in config/.env")
