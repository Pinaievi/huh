import aiohttp

from messengers.base import MessageSender, Messenger, MessengerError

VIBER_API_URL = "https://chatapi.viber.com/pa/send_message"


class ViberSender(MessageSender):
    messenger = Messenger.VIBER

    def __init__(self, auth_token: str, sender_name: str) -> None:
        self._auth_token = auth_token
        self._sender_name = sender_name

    async def send(self, recipient: str, text: str) -> None:
        payload = {
            "receiver": recipient,
            "min_api_version": 1,
            "sender": {"name": self._sender_name},
            "type": "text",
            "text": text,
        }
        headers = {"X-Viber-Auth-Token": self._auth_token}

        try:
            async with aiohttp.ClientSession() as session:
                async with session.post(VIBER_API_URL, json=payload, headers=headers) as response:
                    data = await response.json(content_type=None)
        except aiohttp.ClientError as exc:
            raise MessengerError(f"Viber: {exc}") from exc

        # Viber answers 200 even on failure; status 0 means success.
        if data.get("status") != 0:
            raise MessengerError(f"Viber: {data.get('status_message', data)}")
