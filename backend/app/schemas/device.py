import uuid
from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel


class DeviceCreate(BaseModel):
    name: str
    device_type: str
    protocol: str = "mqtt"
    mqtt_topic: Optional[str] = None
    config: dict[str, Any] = {}


class DeviceUpdate(BaseModel):
    name: Optional[str] = None
    device_type: Optional[str] = None
    protocol: Optional[str] = None
    mqtt_topic: Optional[str] = None
    config: Optional[dict[str, Any]] = None


class DeviceRead(BaseModel):
    id: uuid.UUID
    name: str
    device_type: str
    protocol: str
    mqtt_topic: Optional[str]
    config: dict[str, Any]
    state: dict[str, Any]
    last_seen: Optional[datetime]
    created_at: datetime
    owner_id: uuid.UUID

    model_config = {"from_attributes": True}


class DeviceStateCommand(BaseModel):
    state: dict[str, Any]


class TelemetryPoint(BaseModel):
    metric: str
    value: Optional[float]
    value_str: Optional[str]
    timestamp: datetime

    model_config = {"from_attributes": True}
