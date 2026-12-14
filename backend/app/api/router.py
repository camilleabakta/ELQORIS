from fastapi import APIRouter

from app.api.routes import alerts, approvals, audit, auth, health, incidents, policies, shuffle, ui

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(alerts.router)
api_router.include_router(incidents.router)
api_router.include_router(policies.router)
api_router.include_router(approvals.router)
api_router.include_router(shuffle.router)
api_router.include_router(audit.router)

root_router = health.router

ui_router = ui.router
