import logging
from typing import Optional

import httpx

logger = logging.getLogger("telegram")

_notifier: "TelegramNotifier | None" = None

TELEGRAM_API = "https://api.telegram.org/bot{token}/sendMessage"


def get_notifier() -> "TelegramNotifier | None":
    return _notifier


def set_notifier(n: "TelegramNotifier"):
    global _notifier
    _notifier = n


class TelegramNotifier:
    def __init__(self):
        self._token: Optional[str] = None
        self._chat_ids: list[str] = []
        self._enabled: bool = False
        self._notify_automation: bool = True
        self._notify_offline: bool = True
        self._proxy_url: Optional[str] = None

    def configure(
        self,
        token: Optional[str],
        chat_ids: list[str],
        enabled: bool,
        notify_automation_trigger: bool,
        notify_device_offline: bool,
        proxy_url: Optional[str],
    ):
        self._token = token
        self._chat_ids = [str(c).strip() for c in chat_ids if str(c).strip()]
        self._enabled = enabled
        self._notify_automation = notify_automation_trigger
        self._notify_offline = notify_device_offline
        self._proxy_url = proxy_url

    def _make_client(self) -> httpx.AsyncClient:
        if self._proxy_url:
            transport = httpx.AsyncHTTPTransport(proxy=self._proxy_url)
            return httpx.AsyncClient(transport=transport, timeout=15.0)
        return httpx.AsyncClient(timeout=15.0)

    async def _send_raw(self, text: str, chat_ids: list[str]):
        if not self._token or not chat_ids:
            return
        url = TELEGRAM_API.format(token=self._token)
        async with self._make_client() as client:
            for chat_id in chat_ids:
                try:
                    r = await client.post(
                        url,
                        json={"chat_id": chat_id, "text": text, "parse_mode": "HTML"},
                    )
                    if r.status_code != 200:
                        logger.warning("Telegram [chat=%s]: %s", chat_id, r.text[:200])
                except Exception as exc:
                    logger.error("Telegram send failed [chat=%s]: %s", chat_id, exc)

    async def send(self, text: str):
        if not self._enabled:
            return
        await self._send_raw(text, self._chat_ids)

    async def notify_automation_triggered(self, name: str):
        if self._notify_automation:
            await self.send(f"🤖 <b>Автоматизация запущена:</b> {name}")

    async def notify_device_offline(self, device_name: str):
        if self._notify_offline:
            await self.send(f"⚠️ <b>Устройство оффлайн:</b> {device_name}")

    async def notify_device_online(self, device_name: str):
        if self._notify_offline:
            await self.send(f"✅ <b>Устройство онлайн:</b> {device_name}")

    async def test(self, chat_ids: Optional[list[str]] = None) -> dict:
        if not self._token:
            raise ValueError("Bot token not configured")
        targets = chat_ids if chat_ids is not None else self._chat_ids
        if not targets:
            raise ValueError("No chat IDs configured")
        url = TELEGRAM_API.format(token=self._token)
        async with self._make_client() as client:
            for chat_id in targets:
                r = await client.post(
                    url,
                    json={
                        "chat_id": chat_id,
                        "text": "<b>Smart Home</b>: тестовое сообщение от системы алертинга.",
                        "parse_mode": "HTML",
                    },
                )
                if r.status_code != 200:
                    raise RuntimeError(f"Telegram error [chat={chat_id}]: {r.text[:300]}")
        return {"sent_to": targets}
