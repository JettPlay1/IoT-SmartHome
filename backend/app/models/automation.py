import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import JSON, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..core.database import Base


class Automation(Base):
    __tablename__ = "automations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)

    # Trigger: {"type": "time"|"sensor_threshold"|"device_state", ...}
    trigger: Mapped[dict] = mapped_column(JSON, nullable=False)

    # Conditions: [{"type": "time_range", "start": "HH:MM", "end": "HH:MM"}, ...]
    conditions: Mapped[list] = mapped_column(JSON, default=list)

    # Actions: [{"type": "set_device_state"|"wait"|"publish_mqtt", ...}, ...]
    actions: Mapped[list] = mapped_column(JSON, nullable=False)

    last_triggered: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    owner_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )

    owner: Mapped["User"] = relationship("User", back_populates="automations")  # noqa: F821
