import asyncio
import logging
import uuid
from datetime import datetime, timedelta, timezone

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger
from sqlalchemy import select, update

from ..core.database import async_session_maker
from ..core.mqtt import publish
from ..models.automation import Automation
from ..models.device import Device

logger = logging.getLogger("automation")

_engine_instance: "AutomationEngine | None" = None


def get_engine() -> "AutomationEngine | None":
    return _engine_instance


def set_engine(engine: "AutomationEngine"):
    global _engine_instance
    _engine_instance = engine


OPERATORS = {
    "gt": lambda a, b: a > b,
    "lt": lambda a, b: a < b,
    "gte": lambda a, b: a >= b,
    "lte": lambda a, b: a <= b,
    "eq": lambda a, b: a == b,
}


class AutomationEngine:
    def __init__(self):
        self._scheduler = AsyncIOScheduler()
        self._automations: dict[str, Automation] = {}
        # device_id -> True если уже был помечен оффлайн (чтобы не спамить)
        self._offline_state: dict[str, bool] = {}

    async def start(self):
        self._scheduler.start()
        await self._load_all()
        self._scheduler.add_job(
            self._check_offline_devices,
            trigger=IntervalTrigger(minutes=2),
            id="__offline_check__",
            replace_existing=True,
        )
        logger.info("AutomationEngine started, %d automations loaded", len(self._automations))

    async def stop(self):
        self._scheduler.shutdown(wait=False)


    async def _load_all(self):
        async with async_session_maker() as session:
            result = await session.execute(select(Automation).where(Automation.enabled == True))  # noqa: E712
            for automation in result.scalars().all():
                await self.register(automation)

    async def register(self, automation: Automation):
        aid = str(automation.id)
        self._automations[aid] = automation
        self._schedule_if_time(automation)

    async def reload(self, automation: Automation):
        self.unregister(str(automation.id))
        if automation.enabled:
            await self.register(automation)

    def unregister(self, automation_id: str):
        self._automations.pop(automation_id, None)
        try:
            self._scheduler.remove_job(automation_id)
        except Exception:
            pass

    def _schedule_if_time(self, automation: Automation):
        trigger = automation.trigger
        if trigger.get("type") != "time":
            return
        cron_expr = trigger.get("cron", "")
        try:
            parts = cron_expr.split()
            if len(parts) == 5:
                cron_trigger = CronTrigger(
                    minute=parts[0], hour=parts[1], day=parts[2],
                    month=parts[3], day_of_week=parts[4]
                )
                self._scheduler.add_job(
                    self._fire,
                    trigger=cron_trigger,
                    id=str(automation.id),
                    args=[str(automation.id)],
                    replace_existing=True,
                )
        except Exception as exc:
            logger.warning("Cannot schedule automation %s: %s", automation.id, exc)

    async def on_telemetry(self, device_id: str, data: dict):
        for automation in list(self._automations.values()):
            if not automation.enabled:
                continue
            trigger = automation.trigger
            t_type = trigger.get("type")

            if t_type == "sensor_threshold":
                if str(trigger.get("device_id")) != device_id:
                    continue
                metric = trigger.get("metric")
                val = data.get(metric) if isinstance(data, dict) else None
                if val is None:
                    continue
                operator = trigger.get("operator", "gt")
                threshold = float(trigger.get("value", 0))
                op_fn = OPERATORS.get(operator)
                if op_fn and op_fn(float(val), threshold):
                    await self._fire(str(automation.id), context={
                        "device_id": device_id,
                        "metric": metric,
                        "value": val,
                    })

            elif t_type == "device_state":
                if str(trigger.get("device_id")) != device_id:
                    continue
                key = trigger.get("key")
                expected = trigger.get("value")
                if isinstance(data, dict) and str(data.get(key)) == str(expected):
                    await self._fire(str(automation.id), context={
                        "device_id": device_id,
                        "key": key,
                        "value": data.get(key),
                    })

    async def _fire(self, automation_id: str, context: dict | None = None):
        automation = self._automations.get(automation_id)
        if automation is None or not automation.enabled:
            return

        if not await self._check_conditions(automation):
            logger.debug("Automation %s conditions not met", automation.name)
            return

        logger.info("Automation triggered: %s", automation.name)

        if context and context.get("device_id"):
            try:
                async with async_session_maker() as session:
                    result = await session.execute(
                        select(Device).where(Device.id == uuid.UUID(str(context["device_id"])))
                    )
                    dev = result.scalars().first()
                    if dev:
                        context = {**context, "device_name": dev.name}
            except Exception:
                pass

        for action in automation.actions:
            await self._execute_action(action, context=context)

        async with async_session_maker() as session:
            await session.execute(
                update(Automation)
                .where(Automation.id == uuid.UUID(automation_id))
                .values(last_triggered=datetime.now(timezone.utc))
            )
            await session.commit()

        from ..api.ws import get_manager
        manager = get_manager()
        await manager.broadcast({
            "type": "automation_triggered",
            "automation_id": automation_id,
            "name": automation.name,
        })

        from ..services.telegram_notifier import get_notifier
        notifier = get_notifier()
        if notifier:
            await notifier.notify_automation_triggered(automation.name)

    async def _check_conditions(self, automation: Automation) -> bool:
        now = datetime.now()
        for cond in automation.conditions:
            c_type = cond.get("type")
            if c_type == "time_range":
                start_str = cond.get("start", "00:00")
                end_str = cond.get("end", "23:59")
                current = now.strftime("%H:%M")
                if not (start_str <= current <= end_str):
                    return False
            elif c_type == "device_state":
                async with async_session_maker() as session:
                    result = await session.execute(
                        select(Device).where(Device.id == uuid.UUID(str(cond.get("device_id"))))
                    )
                    device = result.scalars().first()
                    if device:
                        key = cond.get("key")
                        expected = cond.get("value")
                        if str(device.state.get(key)) != str(expected):
                            return False
        return True

    async def _execute_action(self, action: dict, context: dict | None = None):
        a_type = action.get("type")
        try:
            if a_type == "set_device_state":
                device_id = action.get("device_id")
                state = action.get("state", {})
                async with async_session_maker() as session:
                    result = await session.execute(
                        select(Device).where(Device.id == uuid.UUID(str(device_id)))
                    )
                    device = result.scalars().first()
                    if device and device.mqtt_topic:
                        await publish(f"{device.mqtt_topic}/command", state)

            elif a_type == "publish_mqtt":
                topic = action.get("topic", "")
                payload = action.get("payload", {})
                await publish(topic, payload)

            elif a_type == "wait":
                seconds = float(action.get("seconds", 1))
                await asyncio.sleep(min(seconds, 300))

            elif a_type == "send_telegram":
                from ..services.telegram_notifier import get_notifier
                notifier = get_notifier()
                if notifier:
                    text = action.get("message", "")
                    if context:
                        try:
                            text = text.format_map({
                                "value": context.get("value", ""),
                                "metric": context.get("metric", ""),
                                "device_name": context.get("device_name", ""),
                                "device_id": context.get("device_id", ""),
                            })
                        except (KeyError, ValueError):
                            pass
                    await notifier.send(text)

        except Exception as exc:
            logger.error("Action %s failed: %s", a_type, exc)

    async def _check_offline_devices(self):
        from ..models.alert_config import AlertConfig
        from ..services.telegram_notifier import get_notifier

        async with async_session_maker() as session:
            cfg_result = await session.execute(
                select(AlertConfig).where(AlertConfig.id == 1)
            )
            cfg = cfg_result.scalars().first()
            if cfg is None or not cfg.notify_device_offline:
                return

            threshold = timedelta(minutes=cfg.offline_threshold_minutes)
            cutoff = datetime.now(timezone.utc) - threshold

            devices_result = await session.execute(select(Device))
            devices = devices_result.scalars().all()

        notifier = get_notifier()
        for device in devices:
            did = str(device.id)
            if device.last_seen is None:
                continue

            last_seen = device.last_seen
            if last_seen.tzinfo is None:
                last_seen = last_seen.replace(tzinfo=timezone.utc)

            is_offline = last_seen < cutoff
            was_offline = self._offline_state.get(did, False)

            if is_offline and not was_offline:
                self._offline_state[did] = True
                logger.info("Device offline: %s", device.name)
                if notifier:
                    await notifier.notify_device_offline(device.name)
            elif not is_offline and was_offline:
                self._offline_state[did] = False
                logger.info("Device back online: %s", device.name)
                if notifier:
                    await notifier.notify_device_online(device.name)
