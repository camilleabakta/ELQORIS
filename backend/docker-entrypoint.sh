#!/bin/sh
set -e

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
    echo "[ELQORIS] Application des migrations Alembic..."
    alembic upgrade head
fi

if [ "${SEED_ON_STARTUP:-false}" = "true" ]; then
    echo "[ELQORIS] Injection des données initiales (seed)..."
    python -m app.seed
fi

echo "[ELQORIS] Démarrage de l'API FastAPI..."
exec uvicorn app.main:app --host "${HOST:-0.0.0.0}" --port "${PORT:-8000}" --workers "${UVICORN_WORKERS:-1}"
