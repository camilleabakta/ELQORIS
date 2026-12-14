from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router, root_router, ui_router
from app.core.config import get_settings


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description=(
            "API centrale de la plateforme ELQORIS : ingestion d'alertes normalisées (Wazuh/Suricata), "
            "corrélation et classification d'incidents, moteur de politiques de réponse, "
            "circuit d'approbation humaine, orchestration SOAR Shuffle et journal d'audit."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(root_router)
    app.include_router(api_router, prefix=settings.API_V1_PREFIX)
    app.include_router(ui_router, prefix=settings.API_UI_PREFIX)
    return app


app = create_app()
