import aiohttp

from messengers.base import MessageSender, Messenger, MessengerError

WHATSAPP_API_URL = "https://graph.facebook.com/v21.0/{phone_number_id}/messages"


class WhatsAppSender(MessageSender):
    """WhatsApp Business Cloud API.

    Free-form text only reaches users who wrote to the business in the last
    24 hours; outside that window Meta requires an approved template message.
    """

    messenger = Messenger.WHATSAPP

    def __init__(self, access_token: str, phone_number_id: str) -> None:
        self._url = WHATSAPP_API_URL.format(phone_number_id=phone_number_id)
        self._headers = {"Authorization": f"Bearer {access_token}"}

    async def send(self, recipient: str, text: str) -> None:
        payload = {
            "messaging_product": "whatsapp",
            "to": recipient,
            "type": "text",
            "text": {"body": text},
        }

        try:
            async with aiohttp.ClientSession() as session:
                async with session.post(self._url, json=payload, headers=self._headers) as response:
                    if response.status >= 400:
                        data = await response.json(content_type=None)
                        error = data.get("error", {}).get("message", data)
                        raise MessengerError(f"WhatsApp: {error}")
        except aiohttp.ClientError as exc:
            raise MessengerError(f"WhatsApp: {exc}") from exc
