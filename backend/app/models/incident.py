import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.enums import IncidentStatus


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Incident(Base):
    """Incident de sécurité regroupant une ou plusieurs alertes corrélées."""

    __tablename__ = "incidents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(
        String(64),
        default=IncidentStatus.NOUVEAU.value,
        nullable=False,
        index=True,
    )
    criticite: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    ressource_concernee: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    type_evenement: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    correlation_key: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    alert_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    ai_risk_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    verification_status: Mapped[str] = mapped_column(String(64), default="non_requis", nullable=False)

    assigned_to_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    assigned_to = relationship("User", back_populates="assigned_incidents", foreign_keys=[assigned_to_id])
    alerts = relationship("Alert", back_populates="incident", order_by="Alert.horodatage.desc()")
    history = relationship(
        "IncidentHistory",
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="IncidentHistory.created_at.asc()",
    )
    approval_requests = relationship("ApprovalRequest", back_populates="incident", cascade="all, delete-orphan")
    shuffle_executions = relationship("ShuffleExecution", back_populates="incident", cascade="all, delete-orphan")


class IncidentHistory(Base):
    """Chronologie des changements d'état, d'affectation ou de criticité d'un incident."""

    __tablename__ = "incident_history"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    incident_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("incidents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    actor_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    from_status: Mapped[str | None] = mapped_column(String(64), nullable=True)
    to_status: Mapped[str] = mapped_column(String(64), nullable=False)
    comment: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="history")
    actor = relationship("User", foreign_keys=[actor_id])
