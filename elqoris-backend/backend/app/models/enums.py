from enum import Enum


class Role(str, Enum):
    admin = "admin"
    analyst = "analyst"


class AlertSource(str, Enum):
    wazuh = "wazuh"
    suricata = "suricata"


class Severity(str, Enum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"


SEVERITY_ORDER = {"low": 1, "medium": 2, "high": 3, "critical": 4}


class IncidentStatus(str, Enum):
    new = "new"                            # nouveau
    qualified = "qualified"                # qualifié
    pending_approval = "pending_approval"  # en attente d'approbation
    in_progress = "in_progress"            # en cours
    resolved = "resolved"                  # résolu
    closed = "closed"                      # clos


class ActionStatus(str, Enum):
    pending_approval = "pending_approval"
    approved = "approved"
    rejected = "rejected"
    running = "running"
    failed = "failed"
    succeeded = "succeeded"   # workflow terminé
    verified = "verified"     # effet vérifié (requis avant clôture)
