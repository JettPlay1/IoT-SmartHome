import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text

from .api import alerts, auth, automations, devices, telemetry, ws, zigbee
from .core.config import settings
from .core.database import Base, engine
from .core.mqtt import run_mqtt_loop, set_automation_engine, set_ws_manager
from .core.security import hash_password
from .services.telegram_notifier import TelegramNotifier, set_notifier
from .models import alert_config, automation, device, user  # noqa: F401 — регистрация моделей
from .services.automation_engine import AutomationEngine, set_engine

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    from .core.database import async_session_maker
    from .models.user import User

    async with async_session_maker() as session:
        existing = await session.execute(
            select(User).where(User.email == settings.FIRST_ADMIN_EMAIL)
        )
        if existing.scalars().first() is None:
            admin = User(
                email=settings.FIRST_ADMIN_EMAIL,
                hashed_password=hash_password(settings.FIRST_ADMIN_PASSWORD),
                is_admin=True,
            )
            session.add(admin)
            await session.commit()
            logger.info("Admin user created: %s", settings.FIRST_ADMIN_EMAIL)

    from .models.alert_config import AlertConfig

    async with async_session_maker() as session:
        from sqlalchemy import select as sa_select
        result = await session.execute(sa_select(AlertConfig).where(AlertConfig.id == 1))
        cfg = result.scalars().first()
        notifier = TelegramNotifier()
        if cfg:
            notifier.configure(
                token=cfg.telegram_bot_token,
                chat_ids=cfg.telegram_chat_ids or [],
                enabled=cfg.enabled,
                notify_automation_trigger=cfg.notify_automation_trigger,
                notify_device_offline=cfg.notify_device_offline,
                proxy_url=cfg.proxy_url,
            )
        set_notifier(notifier)

    engine_instance = AutomationEngine()
    set_engine(engine_instance)

    ws_manager = ws.get_manager()
    set_ws_manager(ws_manager)
    set_automation_engine(engine_instance)

    await engine_instance.start()

    mqtt_task = asyncio.create_task(run_mqtt_loop())

    logger.info("Smart Home backend started")
    yield

    mqtt_task.cancel()
    await engine_instance.stop()
    await engine.dispose()


app = FastAPI(
    title="Smart Home API",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(devices.router, prefix="/api")
app.include_router(automations.router, prefix="/api")
app.include_router(telemetry.router, prefix="/api")
app.include_router(alerts.router, prefix="/api")
app.include_router(zigbee.router, prefix="/api")
app.include_router(ws.router)


@app.get("/api/health")
async def health():
    return {"status": "ok"}
