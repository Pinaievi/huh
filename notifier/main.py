import asyncio
import logging

from aiogram import Bot, Dispatcher

from config import API_KEY
from handlers import router
from messengers import setup_messengers


async def main() -> None:
    logging.basicConfig(level=logging.INFO)

    bot = Bot(token=API_KEY)
    setup_messengers(bot)
    dp = Dispatcher()
    dp.include_router(router)

    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
