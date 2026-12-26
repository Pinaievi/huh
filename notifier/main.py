import asyncio
import logging

from aiogram import Bot, Dispatcher

from aiohttp import web

from config import API_KEY, NOTIFIER_API_HOST, NOTIFIER_API_PORT, NOTIFIER_API_TOKEN
from handlers import router
from messengers import setup_messengers
from server import create_app


async def main() -> None:
    logging.basicConfig(level=logging.INFO)

    bot = Bot(token=API_KEY)
    setup_messengers(bot)
    dp = Dispatcher()
    dp.include_router(router)

    runner = None
    if NOTIFIER_API_TOKEN:
        runner = web.AppRunner(create_app())
        await runner.setup()
        await web.TCPSite(runner, NOTIFIER_API_HOST, NOTIFIER_API_PORT).start()
    else:
        logging.warning("NOTIFIER_API_TOKEN is not set, HTTP API is disabled")

    try:
        await dp.start_polling(bot)
    finally:
        if runner:
            await runner.cleanup()


if __name__ == "__main__":
    asyncio.run(main())
