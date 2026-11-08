import os

# config.py refuses to import without API_KEY and reads the rest at import time,
# so the environment has to be set before any project module is imported.
# Real environment variables win over config/.env, so a developer's .env can't leak in.
os.environ["API_KEY"] = "123456:TEST"
os.environ["NOTIFIER_API_TOKEN"] = "test-token"
os.environ["NOTIFIER_API_HOST"] = "127.0.0.1"
os.environ["NOTIFIER_API_PORT"] = "8080"

import pytest  # noqa: E402

import messengers  # noqa: E402


@pytest.fixture(autouse=True)
def clean_senders():
    """Keep the global sender registry isolated between tests."""
    messengers._senders.clear()
    yield
    messengers._senders.clear()


@pytest.fixture
def auth_headers():
    return {"Authorization": "Bearer test-token"}
