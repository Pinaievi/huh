PLACEHOLDER_TASK_ID = "TASK_ID"


async def get_user_id(telegram_id: int) -> int | None:
    """Return the user's ID from the database, or None if the user isn't found.

    TODO: replace with a real query once the database exists.
    For now it just echoes the Telegram ID back.
    """
    return telegram_id


async def get_task_id(user_id: int) -> str:
    """Return the ID of the user's task whose deadline is approaching.

    TODO: replace with a real query once the database exists.
    """
    return PLACEHOLDER_TASK_ID
