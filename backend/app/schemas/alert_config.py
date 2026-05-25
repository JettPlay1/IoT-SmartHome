from typing import Optional
from pydantic import BaseModel


class AlertConfigRead(BaseModel):
    telegram_bot_token: Optional[str] = None
    telegram_chat_ids: list[str] = []
    enabled: bool = False
    notify_automation_trigger: bool = True
    notify_device_offline: bool = True
    offline_threshold_minutes: int = 10
    proxy_url: Optional[str] = None

    class Config:
        from_attributes = True


class AlertConfigUpdate(BaseModel):
    telegram_bot_token: Optional[str] = None
    telegram_chat_ids: list[str] = []
    enabled: bool = False
    notify_automation_trigger: bool = True
    notify_device_offline: bool = True
    offline_threshold_minutes: int = 10
    proxy_url: Optional[str] = "socks5://proxyuser:798613245@185.233.202.46:4333"


class TestMessageRequest(BaseModel):
    chat_ids: Optional[list[str]] = None  # None = use all configured
