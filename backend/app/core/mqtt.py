import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import TYPE_CHECKING

import aiomqtt
from sqlalchemy import select, update

from .config import settings
from .database import async_session_maker

if TYPE_CHECKING:
    from ..services.automation_engine import AutomationEngine
    from ..api.ws import ConnectionManager

logger = logging.getLogger("mqtt")

# Глобальный MQTT клиент (используется для публикации из API)
_client: aiomqtt.Client | None = None
_automation_engine: "AutomationEngine | None" = None
_ws_manager: "ConnectionManager | None" = None
# Кэш устройств Zigbee2MQTT (из zigbee2mqtt/bridge/devices)
_zigbee_devices: list = []
# Кэш состояния bridge (permit_join, permit_join_timeout, version, ...)
_zigbee_bridge_info: dict = {}
# Ожидающие futures для команды rename: {transaction_id: asyncio.Future}
_zigbee_rename_futures: dict[str, "asyncio.Future"] = {}


def get_zigbee_devices() -> list:
    return _zigbee_devices


def get_zigbee_bridge_info() -> dict:
    return _zigbee_bridge_info


def get_zigbee_rename_futures() -> dict:
    return _zigbee_rename_futures


def set_automation_engine(engine: "AutomationEngine"):
    global _automation_engine
    _automation_engine = engine


def set_ws_manager(manager: "ConnectionManager"):
    global _ws_manager
    _ws_manager = manager


async def publish(topic: str, payload: str | dict, retain: bool = False):
    if _client is None:
        logger.warning("MQTT client not ready, cannot publish to %s", topic)
        return
    if isinstance(payload, dict):
        payload = json.dumps(payload)
    await _client.publish(topic, payload.encode(), retain=retain)


async def _handle_message(topic: str, raw: bytes):
    from ..models.device import Device, Telemetry

    try:
        payload_str = raw.decode("utf-8", errors="replace")
    except Exception:
        return

    try:
        data = json.loads(payload_str)
    except json.JSONDecodeError:
        data = {"value": payload_str}

    logger.debug("MQTT ← %s : %s", topic, payload_str[:120])

    async with async_session_maker() as session:
        result = await session.execute(
            select(Device).where(Device.mqtt_topic == topic)
        )
        device: Device | None = result.scalars().first()

        if device is None:
            base = topic.rsplit("/", 1)[0] if "/" in topic else topic
            result = await session.execute(
                select(Device).where(Device.mqtt_topic == base)
            )
            device = result.scalars().first()

        if device is None:
            return

        new_state = {**device.state, **data} if isinstance(data, dict) else {"value": data}
        await session.execute(
            update(Device)
            .where(Device.id == device.id)
            .values(state=new_state, last_seen=datetime.now(timezone.utc))
        )

        numeric_keys = {"temperature", "humidity", "illuminance", "lux", "value",
                        "pressure", "battery", "voltage", "power", "current"}
        for key, val in (data.items() if isinstance(data, dict) else [("value", data)]):
            if key in numeric_keys:
                try:
                    session.add(
                        Telemetry(
                            device_id=device.id,
                            metric=key,
                            value=float(val),
                            timestamp=datetime.now(timezone.utc),
                        )
                    )
                except (TypeError, ValueError):
                    pass

        await session.commit()

    if _ws_manager:
        await _ws_manager.broadcast({
            "type": "device_state",
            "device_id": str(device.id),
            "state": new_state,
        })

    if _automation_engine:
        await _automation_engine.on_telemetry(str(device.id), data)


async def run_mqtt_loop():
    global _client
    while True:
        try:
            async with aiomqtt.Client(
                hostname=settings.MQTT_HOST,
                port=settings.MQTT_PORT,
                username=settings.MQTT_USERNAME,
                password=settings.MQTT_PASSWORD,
            ) as client:
                _client = client
                logger.info("MQTT connected to %s:%d", settings.MQTT_HOST, settings.MQTT_PORT)

                await client.subscribe("home/#")
                await client.subscribe("zigbee2mqtt/#")

                async for message in client.messages:
                    topic = str(message.topic)
                    if topic == "zigbee2mqtt/bridge/devices":
                        global _zigbee_devices
                        try:
                            _zigbee_devices = json.loads(message.payload)
                        except Exception:
                            pass
                        continue
                    if topic == "zigbee2mqtt/bridge/info":
                        global _zigbee_bridge_info
                        try:
                            _zigbee_bridge_info = json.loads(message.payload)
                        except Exception:
                            pass
                        continue
                    if topic == "zigbee2mqtt/bridge/response/device/rename":
                        try:
                            data = json.loads(message.payload)
                            txn = data.get("transaction")
                            fut = _zigbee_rename_futures.pop(txn, None)
                            if fut and not fut.done():
                                if data.get("status") == "ok":
                                    fut.set_result(data)
                                else:
                                    fut.set_exception(
                                        RuntimeError(data.get("error", "rename failed"))
                                    )
                        except Exception:
                            pass
                        continue
                    if "zigbee2mqtt/bridge/" in topic:
                        continue
                    asyncio.create_task(_handle_message(topic, message.payload))

        except aiomqtt.MqttError as exc:
            logger.warning("MQTT disconnected: %s. Reconnecting in 5s...", exc)
            _client = None
            await asyncio.sleep(5)
        except Exception as exc:
            logger.exception("Unexpected MQTT error: %s", exc)
            _client = None
            await asyncio.sleep(5)
