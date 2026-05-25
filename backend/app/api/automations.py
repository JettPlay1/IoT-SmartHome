import uuid
from typing import Any

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..api.deps import CurrentUser, DB
from ..models.automation import Automation
from ..schemas.automation import AutomationCreate, AutomationRead, AutomationUpdate

router = APIRouter(prefix="/automations", tags=["automations"])


@router.get("", response_model=list[AutomationRead])
async def list_automations(user: CurrentUser, db: DB):
    result = await db.execute(select(Automation).where(Automation.owner_id == user.id))
    return result.scalars().all()


@router.post("", response_model=AutomationRead, status_code=status.HTTP_201_CREATED)
async def create_automation(body: AutomationCreate, user: CurrentUser, db: DB):
    automation = Automation(**body.model_dump(), owner_id=user.id)
    db.add(automation)
    await db.commit()
    await db.refresh(automation)

    # Зарегистрировать в движке автоматизаций
    from ..services.automation_engine import get_engine
    engine = get_engine()
    if engine:
        await engine.register(automation)

    return automation


@router.get("/{automation_id}", response_model=AutomationRead)
async def get_automation(automation_id: uuid.UUID, user: CurrentUser, db: DB):
    return await _get_owned(automation_id, user.id, db)


@router.put("/{automation_id}", response_model=AutomationRead)
async def update_automation(
    automation_id: uuid.UUID, body: AutomationUpdate, user: CurrentUser, db: DB
):
    automation = await _get_owned(automation_id, user.id, db)
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(automation, field, value)
    await db.commit()
    await db.refresh(automation)

    from ..services.automation_engine import get_engine
    engine = get_engine()
    if engine:
        await engine.reload(automation)

    return automation


@router.delete("/{automation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_automation(automation_id: uuid.UUID, user: CurrentUser, db: DB):
    automation = await _get_owned(automation_id, user.id, db)
    await db.delete(automation)
    await db.commit()

    from ..services.automation_engine import get_engine
    engine = get_engine()
    if engine:
        engine.unregister(str(automation_id))


# ── helpers ──────────────────────────────────────────────────

async def _get_owned(automation_id: uuid.UUID, owner_id: uuid.UUID, db: Any) -> Automation:
    result = await db.execute(
        select(Automation).where(
            Automation.id == automation_id, Automation.owner_id == owner_id
        )
    )
    automation = result.scalars().first()
    if automation is None:
        raise HTTPException(status_code=404, detail="Automation not found")
    return automation
