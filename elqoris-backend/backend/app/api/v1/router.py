from fastapi import APIRouter

from app.api.v1 import actions, alerts, audit, auth, dashboard, incidents, policies, users

api_router = APIRouter()
for r in (auth, users, alerts, incidents, policies, actions, dashboard, audit):
    api_router.include_router(r.router)
