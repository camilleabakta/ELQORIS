import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.enums import RiskLevel, Severity


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ResponsePolicy(Base):
    """Règle du moteur de politiques de réponse (B6)."""

    __tablename__ = "response_policies"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)
    priority: Mapped[int] = mapped_column(Integer, default=100, nullable=False)

    # Critères de correspondance
    match_source: Mapped[str | None] = mapped_column(String(32), nullable=True)
    match_event_type: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    min_criticite: Mapped[str] = mapped_column(String(32), default=Severity.MOYENNE.value, nullable=False)

    # Action et gouvernance
    action_type: Mapped[str] = mapped_column(String(120), nullable=False)
    shuffle_workflow_id: Mapped[str] = mapped_column(String(120), nullable=False)
    risk_level: Mapped[str] = mapped_column(String(32), default=RiskLevel.MOYEN.value, nullable=False)
    requires_approval: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    verification_check: Mapped[str] = mapped_column(
        String(255),
        default="confirm_remediation_effect",
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
