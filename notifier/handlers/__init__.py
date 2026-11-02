from aiogram import Router

from handlers import start, test_notification, test_sprint

router = Router()
router.include_router(start.router)
router.include_router(test_notification.router)
router.include_router(test_sprint.router)
