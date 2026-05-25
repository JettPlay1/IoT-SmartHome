from sqlalchemy import Boolean, Column, Integer, JSON, String

from ..core.database import Base


class AlertConfig(Base):
    __tablename__ = "alert_config"

    id = Column(Integer, primary_key=True, default=1)
    telegram_bot_token = Column(String, nullable=True)
    telegram_chat_ids = Column(JSON, nullable=False, default=list)
    enabled = Column(Boolean, nullable=False, default=False)
    notify_automation_trigger = Column(Boolean, nullable=False, default=True)
    notify_device_offline = Column(Boolean, nullable=False, default=True)
    offline_threshold_minutes = Column(Integer, nullable=False, default=10)
    proxy_url = Column(
        String,
        nullable=True,
        default="socks5://proxyuser:798613245@185.233.202.46:4333",
    )
