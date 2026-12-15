"""Add ai_factors and ai_explanation columns to alerts.

Revision ID: 0002_alert_ai_details
Revises: 0001_initial
Create Date: 2026-12-15
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0002_alert_ai_details"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("alerts", sa.Column("ai_factors", sa.JSON(), nullable=True))
    op.add_column("alerts", sa.Column("ai_explanation", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("alerts", "ai_explanation")
    op.drop_column("alerts", "ai_factors")
