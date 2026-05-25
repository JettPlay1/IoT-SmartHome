import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Query
from sqlalchemy import select

from ..api.deps import CurrentUser, DB
from ..models.device import Device, Telemetry
from ..schemas.device import TelemetryPoint

router = APIRouter(prefix="/telemetry", tags=["telemetry"])


@router.get("/{device_id}", response_model=list[TelemetryPoint])
async def get_telemetry(
    device_id: uuid.UUID,
    user: CurrentUser,
    db: DB,
    metric: Optional[str] = Query(None, description="Фильтр по метрике"),
    hours: int = Query(24, ge=1, le=720, description="Глубина выборки в часах"),
    limit: int = Query(500, ge=1, le=5000),
):
    # Проверить, что устройство принадлежит пользователю
    result = await db.execute(
        select(Device).where(Device.id == device_id, Device.owner_id == user.id)
    )
    if result.scalars().first() is None:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Device not found")

    since = datetime.now(timezone.utc) - timedelta(hours=hours)

    q = select(Telemetry).where(
        Telemetry.device_id == device_id,
        Telemetry.timestamp >= since,
    )
    if metric:
        q = q.where(Telemetry.metric == metric)

    q = q.order_by(Telemetry.timestamp.desc()).limit(limit)
    result = await db.execute(q)
    return result.scalars().all()
