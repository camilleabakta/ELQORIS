import httpx

from app.core.config import settings

_headers = lambda: {"Authorization": f"Bearer {settings.SHUFFLE_API_KEY}"}  # noqa: E731


def trigger_workflow(workflow_id: str, payload: dict) -> str:
    """Déclenche un workflow Shuffle, retourne l'id d'exécution. (B8)
    TODO: vérifier le chemin exact de l'API Shuffle dans votre version."""
    r = httpx.post(f"{settings.SHUFFLE_URL}/api/v1/workflows/{workflow_id}/execute",
                   json={"execution_argument": payload}, headers=_headers(), timeout=10)
    r.raise_for_status()
    return r.json().get("execution_id", "")


def get_execution(workflow_id: str, execution_id: str) -> dict:
    r = httpx.post(f"{settings.SHUFFLE_URL}/api/v1/streams/results",
                   json={"execution_id": execution_id, "authorization": settings.SHUFFLE_API_KEY},
                   headers=_headers(), timeout=10)
    r.raise_for_status()
    return r.json()


def verify_effect(action: str, incident_resource: str) -> bool:
    """Vérifier que l'effet a bien eu lieu avant clôture (ex: IP bien bloquée, hôte isolé).
    TODO: implémenter par type d'action (re-requête Wazuh/pare-feu, ping, etc.)."""
    return True
