import importlib.util
from pathlib import Path

import pytest

CONFIG_PATH = Path(__file__).parent.parent / "config.py"


def load_config(monkeypatch, **env):
    """Import a fresh copy of config.py with exactly `env` set (and no .env file)."""
    for name in (
        "API_KEY",
        "NOTIFIER_API_TOKEN",
        "NOTIFIER_API_HOST",
        "NOTIFIER_API_PORT",
        "BACKEND_URL",
        "TELEGRAM_WEBHOOK_SECRET",
    ):
        monkeypatch.delenv(name, raising=False)
    for name, value in env.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr("dotenv.load_dotenv", lambda *a, **kw: False)

    spec = importlib.util.spec_from_file_location("config_under_test", CONFIG_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_missing_api_key_raises(monkeypatch):
    with pytest.raises(RuntimeError, match="API_KEY"):
        load_config(monkeypatch)


def test_empty_api_key_raises(monkeypatch):
    with pytest.raises(RuntimeError, match="API_KEY"):
        load_config(monkeypatch, API_KEY="")


def test_defaults(monkeypatch):
    config = load_config(monkeypatch, API_KEY="key")

    assert config.API_KEY == "key"
    assert config.NOTIFIER_API_TOKEN is None
    assert config.NOTIFIER_API_HOST == "127.0.0.1"
    assert config.NOTIFIER_API_PORT == 8080
    assert config.BACKEND_URL == "http://localhost:3000"
    assert config.TELEGRAM_WEBHOOK_SECRET is None


def test_backend_url_loses_its_trailing_slash(monkeypatch):
    config = load_config(monkeypatch, API_KEY="key", BACKEND_URL="http://backend:3000/")

    assert config.BACKEND_URL == "http://backend:3000"


def test_empty_webhook_secret_means_none(monkeypatch):
    assert load_config(monkeypatch, API_KEY="key", TELEGRAM_WEBHOOK_SECRET="").TELEGRAM_WEBHOOK_SECRET is None
    assert load_config(monkeypatch, API_KEY="key", TELEGRAM_WEBHOOK_SECRET="s").TELEGRAM_WEBHOOK_SECRET == "s"


def test_overrides(monkeypatch):
    config = load_config(
        monkeypatch,
        API_KEY="key",
        NOTIFIER_API_TOKEN="secret",
        NOTIFIER_API_HOST="0.0.0.0",
        NOTIFIER_API_PORT="9090",
    )

    assert config.NOTIFIER_API_TOKEN == "secret"
    assert config.NOTIFIER_API_HOST == "0.0.0.0"
    assert config.NOTIFIER_API_PORT == 9090


def test_non_numeric_port_raises(monkeypatch):
    with pytest.raises(ValueError):
        load_config(monkeypatch, API_KEY="key", NOTIFIER_API_PORT="abc")
