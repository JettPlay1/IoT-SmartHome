from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..api.deps import DB, get_admin_user
from ..core.database import get_db
from ..models.alert_config import AlertConfig
from ..models.user import User
from ..schemas.alert_config import AlertConfigRead, AlertConfigUpdate, TestMessageRequest
from ..services.telegram_notifier import TelegramNotifier, get_notifier, set_notifier

router = APIRouter(prefix="/alerts", tags=["alerts"])

AdminUser = Annotated[User, Depends(get_admin_user)]


async def _get_or_create_config(db: AsyncSession) -> AlertConfig:
    result = await db.execute(select(AlertConfig).where(AlertConfig.id == 1))
    cfg = result.scalars().first()
    if cfg is None:
        cfg = AlertConfig(
            id=1,
            proxy_url="socks5://proxyuser:798613245@185.233.202.46:4333",
        )
        db.add(cfg)
        await db.commit()
        await db.refresh(cfg)
    return cfg


def _apply_config(cfg: AlertConfig):
    notifier = get_notifier()
    if notifier is None:
        notifier = TelegramNotifier()
        set_notifier(notifier)
    notifier.configure(
        token=cfg.telegram_bot_token,
        chat_ids=cfg.telegram_chat_ids or [],
        enabled=cfg.enabled,
        notify_automation_trigger=cfg.notify_automation_trigger,
        notify_device_offline=cfg.notify_device_offline,
        proxy_url=cfg.proxy_url,
    )


@router.get("/config", response_model=AlertConfigRead)
async def get_config(user: AdminUser, db: DB):
    return await _get_or_create_config(db)


@router.put("/config", response_model=AlertConfigRead)
async def update_config(body: AlertConfigUpdate, user: AdminUser, db: DB):
    cfg = await _get_or_create_config(db)
    for field, value in body.model_dump().items():
        setattr(cfg, field, value)
    await db.commit()
    await db.refresh(cfg)
    _apply_config(cfg)
    return cfg


@router.post("/test")
async def send_test(body: TestMessageRequest, user: AdminUser, db: DB):
    cfg = await _get_or_create_config(db)
    notifier = get_notifier()
    if notifier is None:
        notifier = TelegramNotifier()
        set_notifier(notifier)
    _apply_config(cfg)
    try:
        result = await notifier.test(chat_ids=body.chat_ids)
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return result
