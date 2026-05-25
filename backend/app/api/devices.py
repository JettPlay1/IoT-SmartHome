import uuid
from typing import Any

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..api.deps import CurrentUser, DB
from ..core.mqtt import get_zigbee_devices, publish
from ..models.device import Device
from ..schemas.device import DeviceCreate, DeviceRead, DeviceStateCommand, DeviceUpdate

router = APIRouter(prefix="/devices", tags=["devices"])


@router.get("", response_model=list[DeviceRead])
async def list_devices(user: CurrentUser, db: DB):
    result = await db.execute(select(Device).where(Device.owner_id == user.id))
    return result.scalars().all()


@router.post("", response_model=DeviceRead, status_code=status.HTTP_201_CREATED)
async def create_device(body: DeviceCreate, user: CurrentUser, db: DB):
    device = Device(**body.model_dump(), owner_id=user.id)
    db.add(device)
    await db.commit()
    await db.refresh(device)
    return device


@router.get("/{device_id}", response_model=DeviceRead)
async def get_device(device_id: uuid.UUID, user: CurrentUser, db: DB):
    device = await _get_owned(device_id, user.id, db)
    return device


@router.put("/{device_id}", response_model=DeviceRead)
async def update_device(device_id: uuid.UUID, body: DeviceUpdate, user: CurrentUser, db: DB):
    device = await _get_owned(device_id, user.id, db)
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(device, field, value)
    await db.commit()
    await db.refresh(device)
    return device


@router.delete("/{device_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_device(device_id: uuid.UUID, user: CurrentUser, db: DB):
    device = await _get_owned(device_id, user.id, db)
    await db.delete(device)
    await db.commit()


@router.post("/{device_id}/command")
async def send_command(device_id: uuid.UUID, body: DeviceStateCommand, user: CurrentUser, db: DB):
    device = await _get_owned(device_id, user.id, db)
    if not device.mqtt_topic:
        raise HTTPException(status_code=400, detail="Device has no MQTT topic configured")

    command_topic = f"{device.mqtt_topic}/command"
    await publish(command_topic, body.state)
    return {"status": "sent", "topic": command_topic, "payload": body.state}


@router.get("/zigbee/discovered")
async def list_zigbee_discovered(user: CurrentUser):
    raw = get_zigbee_devices()
    result = []
    for d in raw:
        if not isinstance(d, dict):
            continue
        friendly = d.get("friendly_name", "")
        if not friendly or friendly == "Coordinator":
            continue
        result.append({
            "friendly_name": friendly,
            "ieee_address": d.get("ieee_address", ""),
            "model_id": d.get("definition", {}).get("model", "") if d.get("definition") else "",
            "vendor": d.get("definition", {}).get("vendor", "") if d.get("definition") else "",
            "description": d.get("definition", {}).get("description", "") if d.get("definition") else "",
            "mqtt_topic": f"zigbee2mqtt/{friendly}",
            "interview_completed": d.get("interview_completed", False),
        })
    return result


# ── helpers ──────────────────────────────────────────────────

async def _get_owned(device_id: uuid.UUID, owner_id: uuid.UUID, db: Any) -> Device:
    result = await db.execute(
        select(Device).where(Device.id == device_id, Device.owner_id == owner_id)
    )
    device = result.scalars().first()
    if device is None:
        raise HTTPException(status_code=404, detail="Device not found")
    return device
