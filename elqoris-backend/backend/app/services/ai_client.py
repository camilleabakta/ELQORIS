import httpx

from app.core.config import settings


def score_alert(payload: dict) -> float | None:
    """Appelle le module IA (service séparé, F7). Meilleur effort : None si indisponible."""
    try:
        r = httpx.post(f"{settings.AI_SERVICE_URL}/score", json=payload, timeout=2.0)
        r.raise_for_status()
        return float(r.json()["score"])
    except Exception:
        return None
