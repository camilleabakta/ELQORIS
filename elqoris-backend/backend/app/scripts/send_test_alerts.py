"""Simule des sondes Wazuh/Suricata pour alimenter l'API (démo connectée, tableau de bord).

Usage :
  python -m app.scripts.send_test_alerts --url http://localhost:8000 --key <INGEST_API_KEY>
  python -m app.scripts.send_test_alerts --rounds 3 --interval 2
"""
import argparse
import random
import time
from datetime import datetime, timezone

import httpx

SCENARIOS = [
    # (source, ressource, type d'évènement, criticités croissantes, détails bruts)
    ("wazuh", "srv-web-01", "brute_force", ["low", "medium", "high"], {"src_ip": "203.0.113.45", "rule_id": 5712}),
    ("suricata", "fw-edge-01", "port_scan", ["low", "medium"], {"src_ip": "198.51.100.23", "dest_ports": [22, 80, 443, 3389]}),
    ("wazuh", "pc-compta-03", "malware_detected", ["high", "critical"], {"file": "C:\\Users\\invoice.exe", "sha256": "e3b0c442..."}),
    ("suricata", "srv-db-01", "sql_injection", ["medium", "high"], {"src_ip": "192.0.2.77", "uri": "/login?id=1' OR '1'='1"}),
    ("wazuh", "srv-ad-01", "privilege_escalation", ["high", "critical"], {"user": "svc_backup", "event_id": 4672}),
]


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--url", default="http://localhost:8000")
    p.add_argument("--key", default="change-me-ingest", help="valeur de INGEST_API_KEY")
    p.add_argument("--rounds", type=int, default=1, help="nombre de passages sur les scénarios")
    p.add_argument("--interval", type=float, default=0.5, help="secondes entre deux alertes")
    args = p.parse_args()

    ok = fail = 0
    with httpx.Client(base_url=f"{args.url}/api/v1", headers={"X-API-Key": args.key}, timeout=10) as client:
        for _ in range(args.rounds):
            for source, resource, event_type, severities, raw in SCENARIOS:
                for sev in severities:
                    alert = {
                        "source": source,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "resource": resource,
                        "event_type": event_type,
                        "severity": sev,
                        "raw": {**raw, "attempt_id": random.randint(1000, 9999)},
                    }
                    r = client.post("/alerts", json=alert)
                    if r.status_code == 201:
                        ok += 1
                        d = r.json()
                        print(f"[OK ] {event_type:<22} {sev:<8} {resource:<14} -> incident #{d['incident_id']}")
                    else:
                        fail += 1
                        print(f"[ERR] {r.status_code} {r.text[:120]}")
                    time.sleep(args.interval)
    print(f"\n{ok} alertes envoyées, {fail} erreurs")


if __name__ == "__main__":
    main()
