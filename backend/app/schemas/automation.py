import uuid
from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel


class AutomationCreate(BaseModel):
    name: str
    enabled: bool = True
    trigger: dict[str, Any]
    conditions: list[dict[str, Any]] = []
    actions: list[dict[str, Any]]


class AutomationUpdate(BaseModel):
    name: Optional[str] = None
    enabled: Optional[bool] = None
    trigger: Optional[dict[str, Any]] = None
    conditions: Optional[list[dict[str, Any]]] = None
    actions: Optional[list[dict[str, Any]]] = None


class AutomationRead(BaseModel):
    id: uuid.UUID
    name: str
    enabled: bool
    trigger: dict[str, Any]
    conditions: list[dict[str, Any]]
    actions: list[dict[str, Any]]
    last_triggered: Optional[datetime]
    created_at: datetime
    owner_id: uuid.UUID

    model_config = {"from_attributes": True}
