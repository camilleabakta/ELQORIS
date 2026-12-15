from __future__ import annotations

import ipaddress
import math
from datetime import datetime, timezone
from typing import Any

SEVERITY_SCORES: dict[str, float] = {
    "info": 0.12,
    "faible": 0.28,
    "moyenne": 0.50,
    "haute": 0.76,
    "critique": 0.94,
}

HIGH_RISK_EVENT_KEYWORDS: tuple[str, ...] = (
    "c2",
    "exfil",
    "malware",
    "ransomware",
    "privilege_escalation",
    "credential",
    "tunnel",
    "brute_force",
    "webshell",
    "reverse_shell",
)


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def dig(data: Any, *path: str) -> Any:
    for key in path:
        if not isinstance(data, dict):
            return None
        data = data.get(key)
    return data


def first_str(raw: dict[str, Any], *paths: tuple[str, ...]) -> str | None:
    for path in paths:
        val = dig(raw, *path)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return None


def extract_src_ip(raw: dict[str, Any]) -> str | None:
    return first_str(
        raw,
        ("src_ip",),
        ("srcip",),
        ("data", "srcip"),
        ("data", "src_ip"),
        ("ip",),
        ("agent", "ip"),
    )


def extract_dest_ip(raw: dict[str, Any]) -> str | None:
    return first_str(raw, ("dest_ip",), ("dst_ip",), ("data", "dstip"))


def extract_domain(raw: dict[str, Any]) -> str | None:
    return first_str(raw, ("domain",), ("dns", "rrname"))


def extract_attempts(raw: dict[str, Any]) -> int:
    for path in (("attempts",), ("count",), ("failed_attempts",), ("rule", "firedtimes")):
        val = dig(raw, *path)
        if isinstance(val, (int, float)) and not isinstance(val, bool) and val > 0:
            return int(val)
    return 1


def extract_mitre_ids(raw: dict[str, Any]) -> list[str]:
    found: set[str] = set()
    for candidate in (
        raw.get("mitre_techniques"),
        raw.get("mitre"),
        dig(raw, "rule", "mitre", "id"),
        dig(raw, "alert", "metadata", "mitre_technique_id"),
    ):
        if isinstance(candidate, str) and candidate.strip():
            found.add(candidate.strip())
        elif isinstance(candidate, list):
            for item in candidate:
                if isinstance(item, (str, int)) and str(item).strip():
                    found.add(str(item).strip())
    return sorted(found)


def extract_mitre_count(raw: dict[str, Any]) -> int:
    return len(extract_mitre_ids(raw))


def extract_user(raw: dict[str, Any]) -> str | None:
    return first_str(raw, ("user",), ("username",), ("data", "dstuser"))


def extract_sha256(raw: dict[str, Any]) -> str | None:
    return first_str(raw, ("sha256",), ("syscheck", "sha256_after"))


_INTERNAL_NETWORKS = (
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("100.64.0.0/10"),
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
    ipaddress.ip_network("::1/128"),
)


def is_external_ip(ip_str: str | None) -> bool:
    if not ip_str:
        return False
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    if ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_unspecified:
        return False
    return not any(ip in net for net in _INTERNAL_NETWORKS)


def severity_weight(criticite: str) -> float:
    return SEVERITY_SCORES.get(criticite.strip().lower(), 0.45)


def is_high_risk_event(type_evenement: str) -> bool:
    lower = type_evenement.strip().lower()
    return any(keyword in lower for keyword in HIGH_RISK_EVENT_KEYWORDS)


def build_feature_vector(
    *,
    horodatage: datetime,
    criticite: str,
    type_evenement: str,
    donnees_brutes: dict[str, Any],
    is_new_src_ip: float,
    is_new_event_type: float,
    recent_1h_ratio: float,
) -> list[float]:
    """Vecteur numérique fixe pour l'IsolationForest."""
    ts = ensure_utc(horodatage)
    angle = 2.0 * math.pi * (ts.hour / 24.0)
    attempts = extract_attempts(donnees_brutes)
    mitre_count = extract_mitre_count(donnees_brutes)
    src_ip = extract_src_ip(donnees_brutes)
    has_external_ioc = 1.0 if (is_external_ip(src_ip) or extract_domain(donnees_brutes) or extract_dest_ip(donnees_brutes)) else 0.0

    return [
        math.sin(angle),
        math.cos(angle),
        1.0 if ts.weekday() >= 5 else 0.0,
        severity_weight(criticite),
        1.0 if is_high_risk_event(type_evenement) else 0.0,
        float(is_new_src_ip),
        float(is_new_event_type),
        min(10.0, float(recent_1h_ratio)),
        min(5.0, math.log1p(attempts)),
        min(5.0, float(mitre_count)),
        has_external_ioc,
    ]
