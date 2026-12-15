"""Endpoints au format attendu par l'interface web (contrat frontend/openapi.json), montés sous /api/ui.

L'API métier de référence reste /api/v1 : ces routes s'appuient sur les mêmes services (transitions,
approbation, Shuffle, audit) et ne font que traduire les valeurs et les formes de réponse.
"""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.api.routes.auth import login as business_login
from app.core.database import get_db
from app.core.enums import UserRole
from app.core.security import get_current_user, require_roles
from app.models.user import User
from app.schemas.auth import LoginRequest
from app.schemas.ui import (
    UIAlert,
    UIApprovalDecisionRequest,
    UIApprovalDecisionResult,
    UIApprovalRequest,
    UIAuditEntry,
    UIDashboardStats,
    UIIncidentActionRequest,
    UIIncidentDetail,
    UIIncidentPage,
    UILoginRequest,
    UILoginResponse,
    UIPolicy,
    UIPolicyCreate,
    UIPolicyUpdate,
    UIIncidentStatus,
    UISeverity,
    UIUser,
)
from app.services import ui_adapter as adapter

router = APIRouter()

AUTH, DASHBOARD, INCIDENTS, APPROVALS, POLICIES = (
    "UI · auth",
    "UI · dashboard",
    "UI · incidents",
    "UI · approvals",
    "UI · policies",
)


# ------------------------------------------------------------------ authentification


@router.post("/auth/login", response_model=UILoginResponse, tags=[AUTH], summary="Connexion (contrat interface)")
def ui_login(payload: UILoginRequest, request: Request, db: Session = Depends(get_db)) -> UILoginResponse:
    try:
        business_request = LoginRequest(username_or_email=payload.username, password=payload.password)
    except ValidationError as exc:  # identifiants trop courts : même réponse qu'un mauvais mot de passe
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Identifiants incorrects ou compte inactif.") from exc
    token = business_login(business_request, request, db)
    user = db.get(User, token.user.id)
    return UILoginResponse(access_token=token.access_token, user=adapter.to_ui_user(user))


@router.get("/auth/me", response_model=UIUser, tags=[AUTH], summary="Utilisateur connecté")
def ui_me(current_user: User = Depends(get_current_user)) -> UIUser:
    return adapter.to_ui_user(current_user)


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT, tags=[AUTH], summary="Fermer la session")
def ui_logout() -> Response:
    # JWT sans état : la déconnexion consiste à supprimer le jeton côté client.
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------------------------ tableau de bord


@router.get("/dashboard/stats", response_model=UIDashboardStats, tags=[DASHBOARD], summary="Agrégats du tableau de bord")
def ui_dashboard_stats(
    days: int = Query(default=14, description="Fenêtre d'analyse en jours : 7, 14 ou 30"),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> UIDashboardStats:
    if days not in (7, 14, 30):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=[{"loc": ["query", "days"], "msg": "La fenêtre doit valoir 7, 14 ou 30 jours.", "type": "value_error"}],
        )
    return adapter.build_stats(db, days)


# ------------------------------------------------------------------ incidents


@router.get("/incidents", response_model=UIIncidentPage, tags=[INCIDENTS], summary="Lister les incidents")
def ui_list_incidents(
    severity: UISeverity | None = None,
    status_filter: UIIncidentStatus | None = Query(default=None, alias="status"),
    resource: str | None = None,
    sort: Literal["severity", "anomaly_score", "created_at"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> UIIncidentPage:
    return adapter.list_ui_incidents(
        db,
        severity=severity,
        status_filter=status_filter,
        resource=resource,
        sort=sort,
        order=order,
        page=page,
        page_size=page_size,
    )


@router.get("/incidents/{incident_id}", response_model=UIIncidentDetail, tags=[INCIDENTS], summary="Détail d'un incident")
def ui_get_incident(
    incident_id: str,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> UIIncidentDetail:
    return adapter.to_ui_incident_detail(db, adapter.load_incident(db, incident_id))


@router.get("/incidents/{incident_id}/alerts", response_model=list[UIAlert], tags=[INCIDENTS], summary="Alertes corrélées")
def ui_incident_alerts(
    incident_id: str,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> list[UIAlert]:
    return adapter.list_ui_alerts(adapter.load_incident(db, incident_id))


@router.get("/incidents/{incident_id}/audit", response_model=list[UIAuditEntry], tags=[INCIDENTS], summary="Journal d'audit de l'incident")
def ui_incident_audit(
    incident_id: str,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> list[UIAuditEntry]:
    return adapter.list_ui_audit(db, adapter.load_incident(db, incident_id))


@router.post("/incidents/{incident_id}/actions", response_model=UIIncidentDetail, tags=[INCIDENTS], summary="Action sur un incident")
def ui_incident_action(
    incident_id: str,
    payload: UIIncidentActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UIIncidentDetail:
    incident = adapter.perform_incident_action(db, incident_id, payload, current_user)
    return adapter.to_ui_incident_detail(db, incident)


# ------------------------------------------------------------------ approbations


@router.get("/approvals", response_model=list[UIApprovalRequest], tags=[APPROVALS], summary="Demandes d'approbation en attente")
def ui_list_approvals(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> list[UIApprovalRequest]:
    return adapter.list_pending_approvals(db)


@router.post(
    "/approvals/{approval_id}/decision",
    response_model=UIApprovalDecisionResult,
    tags=[APPROVALS],
    summary="Approuver ou refuser une demande (admin)",
)
def ui_decide_approval(
    approval_id: str,
    payload: UIApprovalDecisionRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> UIApprovalDecisionResult:
    return adapter.decide_approval(db, approval_id, payload.decision, payload.justification, admin_user)


# ------------------------------------------------------------------ politiques de réponse


@router.get("/policies", response_model=list[UIPolicy], tags=[POLICIES], summary="Lister les politiques de réponse")
def ui_list_policies(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> list[UIPolicy]:
    return adapter.list_ui_policies(db)


@router.post(
    "/policies",
    response_model=UIPolicy,
    status_code=status.HTTP_201_CREATED,
    tags=[POLICIES],
    summary="Créer une politique de réponse (admin)",
)
def ui_create_policy(
    payload: UIPolicyCreate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> UIPolicy:
    return adapter.create_ui_policy(db, payload, admin_user)


@router.patch("/policies/{policy_id}", response_model=UIPolicy, tags=[POLICIES], summary="Modifier une politique (admin)")
def ui_update_policy(
    policy_id: str,
    payload: UIPolicyUpdate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> UIPolicy:
    return adapter.update_ui_policy(db, policy_id, payload, admin_user)


@router.delete(
    "/policies/{policy_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=[POLICIES],
    summary="Supprimer une politique (admin)",
)
def ui_delete_policy(
    policy_id: str,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> Response:
    adapter.delete_ui_policy(db, policy_id, admin_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
