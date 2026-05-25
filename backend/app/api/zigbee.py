import asyncio
import uuid as uuid_module

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import select

from ..api.deps import DB, CurrentUser
from ..core.mqtt import (
    get_zigbee_bridge_info,
    get_zigbee_devices,
    get_zigbee_rename_futures,
    publish,
)
from ..models.device import Device

router = APIRouter(prefix="/zigbee", tags=["zigbee"])


# ── Schemas ───────────────────────────────────────────────────────────────────

class PermitJoinRequest(BaseModel):
    enable: bool
    duration: int = 254  # секунды


class AddDeviceRequest(BaseModel):
    current_name: str      # текущий friendly_name в Z2M (или ieee_address)
    friendly_name: str     # желаемое имя в Z2M (станет частью MQTT топика)
    device_name: str       # отображаемое имя в нашем UI


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.get("/status")
async def zigbee_status(user: CurrentUser):
    """Текущее состояние Zigbee2MQTT bridge."""
    info = get_zigbee_bridge_info()
    return {
        "permit_join": info.get("permit_join", False),
        "permit_join_timeout": info.get("permit_join_timeout"),
        "coordinator": info.get("coordinator", {}).get("meta", {}),
        "version": info.get("version", ""),
        "connected": bool(info),
    }


@router.post("/permit_join")
async def set_permit_join(body: PermitJoinRequest, user: CurrentUser):
    """Включить / выключить режим сопряжения устройств."""
    await publish(
        "zigbee2mqtt/bridge/request/permit_join",
        {"value": body.enable, "time": body.duration if body.enable else 0},
    )
    return {"ok": True, "enable": body.enable}


@router.get("/devices")
async def list_devices(user: CurrentUser, db: DB):
    """
    Все устройства из Z2M с пометкой, зарегистрированы ли они уже в системе.
    """
    raw = get_zigbee_devices()

    # Все уже зарегистрированные топики (zigbee)
    result_db = await db.execute(
        select(Device.mqtt_topic, Device.name).where(Device.protocol == "zigbee")
    )
    registered: dict[str, str] = {row.mqtt_topic: row.name for row in result_db}

    devices = []
    for d in raw:
        if not isinstance(d, dict):
            continue
        fname = d.get("friendly_name", "")
        if not fname or fname == "Coordinator":
            continue
        topic = f"zigbee2mqtt/{fname}"
        definition = d.get("definition") or {}
        devices.append({
            "friendly_name": fname,
            "ieee_address": d.get("ieee_address", ""),
            "model_id": definition.get("model", ""),
            "vendor": definition.get("vendor", ""),
            "description": definition.get("description", ""),
            "mqtt_topic": topic,
            "interview_completed": d.get("interview_completed", False),
            "last_seen": d.get("last_seen"),
            "registered": topic in registered,
            "registered_as": registered.get(topic),
        })
    return devices


@router.post("/device/add", response_model=dict)
async def add_device(body: AddDeviceRequest, user: CurrentUser, db: DB):
    """
    Переименовать устройство в Zigbee2MQTT и зарегистрировать его в системе.
    Если friendly_name не меняется — шаг переименования пропускается.
    """
    needs_rename = body.current_name.strip() != body.friendly_name.strip()

    if needs_rename:
        txn = uuid_module.uuid4().hex[:8]
        loop = asyncio.get_event_loop()
        fut: asyncio.Future = loop.create_future()
        get_zigbee_rename_futures()[txn] = fut

        await publish(
            "zigbee2mqtt/bridge/request/device/rename",
            {"from": body.current_name, "to": body.friendly_name, "transaction": txn},
        )

        try:
            await asyncio.wait_for(asyncio.shield(fut), timeout=6.0)
        except asyncio.TimeoutError:
            get_zigbee_rename_futures().pop(txn, None)
            raise HTTPException(408, "Zigbee2MQTT не ответил на команду переименования")
        except RuntimeError as exc:
            raise HTTPException(400, f"Ошибка переименования: {exc}")

    mqtt_topic = f"zigbee2mqtt/{body.friendly_name}"

    # Проверить, не добавлено ли устройство ранее
    existing = await db.execute(
        select(Device).where(Device.mqtt_topic == mqtt_topic)
    )
    if existing.scalars().first():
        raise HTTPException(409, "Устройство с таким топиком уже зарегистрировано")

    device = Device(
        name=body.device_name,
        device_type="zigbee_sensor",
        protocol="zigbee",
        mqtt_topic=mqtt_topic,
        config={},
        owner_id=user.id,
    )
    db.add(device)
    await db.commit()
    await db.refresh(device)

    return {
        "id": str(device.id),
        "name": device.name,
        "mqtt_topic": device.mqtt_topic,
        "renamed_in_z2m": needs_rename,
    }
