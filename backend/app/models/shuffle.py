import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Boolean, DateTime, ForeignKey, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.enums import ExecutionStatus


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ShuffleExecution(Base):
    """Trace d'exécution et de vérification d'un workflow SOAR Shuffle (B8)."""

    __tablename__ = "shuffle_executions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    incident_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("incidents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    policy_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("response_policies.id", ondelete="SET NULL"),
        nullable=True,
    )
    approval_request_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("approval_requests.id", ondelete="SET NULL"),
        nullable=True,
    )
    workflow_id: Mapped[str] = mapped_column(String(120), nullable=False)
    external_execution_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    status: Mapped[str] = mapped_column(
        String(32),
        default=ExecutionStatus.DECLENCHE.value,
        nullable=False,
        index=True,
    )
    result_payload: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)

    effect_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    verification_details: Mapped[str | None] = mapped_column(Text, nullable=True)

    triggered_by_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    triggered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    incident = relationship("Incident", back_populates="shuffle_executions")
    policy = relationship("ResponsePolicy")
    approval_request = relationship("ApprovalRequest")
    triggered_by = relationship("User", foreign_keys=[triggered_by_id])
