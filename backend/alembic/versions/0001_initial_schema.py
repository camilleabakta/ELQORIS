"""Initial ELQORIS schema (users, incidents, alerts, policies, approvals, shuffle, audit).

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-05
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("username", sa.String(length=100), nullable=False),
        sa.Column("full_name", sa.String(length=150), nullable=False),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_username", "users", ["username"], unique=True)

    op.create_table(
        "incidents",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=64), nullable=False),
        sa.Column("criticite", sa.String(length=32), nullable=False),
        sa.Column("ressource_concernee", sa.String(length=255), nullable=False),
        sa.Column("type_evenement", sa.String(length=120), nullable=False),
        sa.Column("correlation_key", sa.String(length=255), nullable=False),
        sa.Column("alert_count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("ai_risk_summary", sa.Text(), nullable=True),
        sa.Column("verification_status", sa.String(length=64), nullable=False, server_default="non_requis"),
        sa.Column("assigned_to_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_incidents_status", "incidents", ["status"])
    op.create_index("ix_incidents_criticite", "incidents", ["criticite"])
    op.create_index("ix_incidents_ressource_concernee", "incidents", ["ressource_concernee"])
    op.create_index("ix_incidents_type_evenement", "incidents", ["type_evenement"])
    op.create_index("ix_incidents_correlation_key", "incidents", ["correlation_key"])
    op.create_index("ix_incidents_assigned_to_id", "incidents", ["assigned_to_id"])

    op.create_table(
        "alerts",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("source", sa.String(length=32), nullable=False),
        sa.Column("horodatage", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ressource_concernee", sa.String(length=255), nullable=False),
        sa.Column("type_evenement", sa.String(length=120), nullable=False),
        sa.Column("criticite", sa.String(length=32), nullable=False),
        sa.Column("donnees_brutes", sa.JSON(), nullable=False),
        sa.Column("correlation_key", sa.String(length=255), nullable=False),
        sa.Column("ai_anomaly_score", sa.Float(), nullable=True),
        sa.Column("incident_id", sa.String(length=36), sa.ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_alerts_source", "alerts", ["source"])
    op.create_index("ix_alerts_horodatage", "alerts", ["horodatage"])
    op.create_index("ix_alerts_ressource_concernee", "alerts", ["ressource_concernee"])
    op.create_index("ix_alerts_type_evenement", "alerts", ["type_evenement"])
    op.create_index("ix_alerts_criticite", "alerts", ["criticite"])
    op.create_index("ix_alerts_correlation_key", "alerts", ["correlation_key"])
    op.create_index("ix_alerts_incident_id", "alerts", ["incident_id"])
    op.create_index("ix_alerts_corr_time", "alerts", ["correlation_key", "horodatage"])

    op.create_table(
        "incident_history",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("incident_id", sa.String(length=36), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("actor_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("from_status", sa.String(length=64), nullable=True),
        sa.Column("to_status", sa.String(length=64), nullable=False),
        sa.Column("comment", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_incident_history_incident_id", "incident_history", ["incident_id"])

    op.create_table(
        "response_policies",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("name", sa.String(length=150), nullable=False, unique=True),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("priority", sa.Integer(), nullable=False, server_default="100"),
        sa.Column("match_source", sa.String(length=32), nullable=True),
        sa.Column("match_event_type", sa.String(length=120), nullable=True),
        sa.Column("min_criticite", sa.String(length=32), nullable=False),
        sa.Column("action_type", sa.String(length=120), nullable=False),
        sa.Column("shuffle_workflow_id", sa.String(length=120), nullable=False),
        sa.Column("risk_level", sa.String(length=32), nullable=False),
        sa.Column("requires_approval", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("verification_check", sa.String(length=255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_response_policies_is_active", "response_policies", ["is_active"])
    op.create_index("ix_response_policies_match_event_type", "response_policies", ["match_event_type"])

    op.create_table(
        "approval_requests",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("incident_id", sa.String(length=36), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("policy_id", sa.String(length=36), sa.ForeignKey("response_policies.id", ondelete="SET NULL"), nullable=True),
        sa.Column("requested_by_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("action_type", sa.String(length=120), nullable=False),
        sa.Column("risk_level", sa.String(length=32), nullable=False),
        sa.Column("justification_demande", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("decided_by_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("decision_comment", sa.Text(), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_approval_requests_incident_id", "approval_requests", ["incident_id"])
    op.create_index("ix_approval_requests_status", "approval_requests", ["status"])

    op.create_table(
        "shuffle_executions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("incident_id", sa.String(length=36), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("policy_id", sa.String(length=36), sa.ForeignKey("response_policies.id", ondelete="SET NULL"), nullable=True),
        sa.Column("approval_request_id", sa.String(length=36), sa.ForeignKey("approval_requests.id", ondelete="SET NULL"), nullable=True),
        sa.Column("workflow_id", sa.String(length=120), nullable=False),
        sa.Column("external_execution_id", sa.String(length=120), nullable=True),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("result_payload", sa.JSON(), nullable=True),
        sa.Column("effect_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("verification_details", sa.Text(), nullable=True),
        sa.Column("triggered_by_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("triggered_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_shuffle_executions_incident_id", "shuffle_executions", ["incident_id"])
    op.create_index("ix_shuffle_executions_external_execution_id", "shuffle_executions", ["external_execution_id"])
    op.create_index("ix_shuffle_executions_status", "shuffle_executions", ["status"])

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("actor_id", sa.String(length=36), nullable=True),
        sa.Column("actor_email", sa.String(length=255), nullable=True),
        sa.Column("actor_role", sa.String(length=32), nullable=True),
        sa.Column("action", sa.String(length=120), nullable=False),
        sa.Column("resource_type", sa.String(length=64), nullable=False),
        sa.Column("resource_id", sa.String(length=64), nullable=True),
        sa.Column("result", sa.String(length=32), nullable=False),
        sa.Column("details", sa.JSON(), nullable=False),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_audit_logs_actor_id", "audit_logs", ["actor_id"])
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"])
    op.create_index("ix_audit_logs_resource_type", "audit_logs", ["resource_type"])
    op.create_index("ix_audit_logs_resource_id", "audit_logs", ["resource_id"])
    op.create_index("ix_audit_logs_result", "audit_logs", ["result"])
    op.create_index("ix_audit_logs_created_at", "audit_logs", ["created_at"])


def downgrade() -> None:
    op.drop_table("audit_logs")
    op.drop_table("shuffle_executions")
    op.drop_table("approval_requests")
    op.drop_table("response_policies")
    op.drop_table("incident_history")
    op.drop_table("alerts")
    op.drop_table("incidents")
    op.drop_table("users")
