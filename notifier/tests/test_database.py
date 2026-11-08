from database import PLACEHOLDER_TASK_ID, get_task_id, get_user_id

# These are placeholders until the real database exists; the tests pin the contract
# the handlers rely on (an int in, a str task id out).


async def test_get_user_id_echoes_telegram_id():
    assert await get_user_id(12345) == 12345


async def test_get_task_id_returns_placeholder():
    assert await get_task_id(1) == PLACEHOLDER_TASK_ID
