import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import DateTime, Float, ForeignKey, Index, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Alert(Base):
    """Alerte de sécurité normalisée (Wazuh / Suricata)."""

    __tablename__ = "alerts"
    __table_args__ = (
        Index("ix_alerts_corr_time", "correlation_key", "horodatage"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    source: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    horodatage: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    ressource_concernee: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    type_evenement: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    criticite: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    donnees_brutes: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    correlation_key: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    ai_anomaly_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    ai_factors: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    ai_explanation: Mapped[str | None] = mapped_column(Text, nullable=True)

    incident_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("incidents.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="alerts")
