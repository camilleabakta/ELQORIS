from __future__ import annotations

import math
import threading
import time
from collections import Counter, defaultdict, deque
from datetime import timedelta
from typing import Any

try:
    import numpy as np
    from sklearn.ensemble import IsolationForest
except ImportError:  # pragma: no cover - repli si scikit-learn absent hors Docker
    np = None  # type: ignore[assignment]
    IsolationForest = None  # type: ignore[assignment,misc]

from app.baseline import AlertSnapshot, BaselineStore, ResourceBaseline
from app.features import (
    build_feature_vector,
    ensure_utc,
    extract_attempts,
    extract_dest_ip,
    extract_domain,
    extract_mitre_ids,
    extract_sha256,
    extract_src_ip,
    extract_user,
    is_external_ip,
    is_high_risk_event,
    severity_weight,
)
from app.schemas import AnomalyFactor, ScoreRequest, ScoreResponse


def iforest_is_available() -> bool:
    return IsolationForest is not None and np is not None


def _normalize_factors(raw_factors: list[tuple[str, float]], *, max_factors: int = 4) -> list[AnomalyFactor]:
    """Convertit des poids positifs en contributions entières sommant à 100 (méthode du plus fort reste)."""
    positive = [(label, weight) for label, weight in raw_factors if weight > 0.0]
    if not positive:
        return []
    positive.sort(key=lambda item: item[1], reverse=True)
    selected = positive[:max_factors]
    total = sum(w for _, w in selected)
    if total <= 0.0:
        return []

    exact = [(label, (w / total) * 100.0) for label, w in selected]
    floored = [(label, int(math.floor(val)), val - math.floor(val)) for label, val in exact]
    remainder = 100 - sum(c for _, c, _ in floored)

    order = sorted(range(len(floored)), key=lambda i: floored[i][2], reverse=True)
    contributions = [c for _, c, _ in floored]
    for idx in order[:remainder]:
        contributions[idx] += 1

    result = [
        AnomalyFactor(label=floored[i][0], contribution=contributions[i])
        for i in range(len(floored))
        if contributions[i] > 0
    ]
    result.sort(key=lambda f: f.contribution, reverse=True)
    return result


class HybridAnomalyScorer:
    """Moteur hybride : baseline explicable par ressource + IsolationForest en complément."""

    def __init__(
        self,
        store: BaselineStore,
        *,
        min_resource_history: int = 3,
        if_min_samples: int = 200,
        if_contamination: float = 0.05,
        if_weight: float = 0.30,
        if_refit_interval_seconds: float = 300.0,
    ) -> None:
        self.store = store
        self.min_resource_history = min_resource_history
        self.if_min_samples = if_min_samples
        self.if_contamination = if_contamination
        self.if_weight = if_weight
        self.if_refit_interval_seconds = if_refit_interval_seconds

        self._if_lock = threading.Lock()
        self._if_model: Any = None
        self._if_last_fit_mono: float = 0.0

    def _build_training_matrix(self, snapshots: list[AlertSnapshot]) -> list[list[float]]:
        """Construit les vecteurs d'entraînement dans l'ordre chronologique sans fuite future."""
        seen_ips_by_res: dict[str, set[str]] = defaultdict(set)
        seen_events_by_res: dict[str, set[str]] = defaultdict(set)
        recent_times_by_res: dict[str, deque[Any]] = defaultdict(deque)
        total_by_res: Counter[str] = Counter()
        first_ts_by_res: dict[str, Any] = {}

        matrix: list[list[float]] = []
        for snap in snapshots:
            res = snap.ressource_concernee.strip().lower()
            ts = ensure_utc(snap.horodatage)
            evt = snap.type_evenement.strip().lower()
            src_ip = extract_src_ip(snap.donnees_brutes)

            hist_count = total_by_res[res]
            has_hist = hist_count >= self.min_resource_history

            is_new_ip = 1.0 if (has_hist and src_ip and src_ip not in seen_ips_by_res[res]) else 0.0
            is_new_evt = 1.0 if (has_hist and evt not in seen_events_by_res[res]) else 0.0

            q = recent_times_by_res[res]
            cutoff = ts - timedelta(hours=1)
            while q and q[0] < cutoff:
                q.popleft()
            recent_1h = len(q)

            if hist_count > 0 and res in first_ts_by_res:
                span_h = max(1.0, (ts - first_ts_by_res[res]).total_seconds() / 3600.0)
                rate = max(0.5, hist_count / span_h)
            else:
                rate = 1.0
            ratio = (recent_1h + 1) / rate

            matrix.append(
                build_feature_vector(
                    horodatage=ts,
                    criticite=snap.criticite,
                    type_evenement=snap.type_evenement,
                    donnees_brutes=snap.donnees_brutes,
                    is_new_src_ip=is_new_ip,
                    is_new_event_type=is_new_evt,
                    recent_1h_ratio=ratio,
                )
            )

            total_by_res[res] += 1
            if res not in first_ts_by_res:
                first_ts_by_res[res] = ts
            if src_ip:
                seen_ips_by_res[res].add(src_ip)
            seen_events_by_res[res].add(evt)
            q.append(ts)

        return matrix

    def _score_with_iforest(
        self,
        snapshots: list[AlertSnapshot],
        feature_vector: list[float],
    ) -> float | None:
        if not iforest_is_available() or len(snapshots) < self.if_min_samples:
            return None

        with self._if_lock:
            now_mono = time.monotonic()
            if self._if_model is None or (now_mono - self._if_last_fit_mono) >= self.if_refit_interval_seconds:
                matrix = self._build_training_matrix(snapshots)
                if len(matrix) < self.if_min_samples:
                    return None
                model = IsolationForest(
                    n_estimators=100,
                    contamination=self.if_contamination,
                    random_state=42,
                )
                model.fit(np.asarray(matrix, dtype=float))
                self._if_model = model
                self._if_last_fit_mono = now_mono

            raw_decision = float(self._if_model.decision_function(np.asarray([feature_vector], dtype=float))[0])

        # decision_function < 0 => atypique ; sigmoïde centrée sur 0 -> (0.5, 1.0)
        return max(0.0, min(1.0, 1.0 / (1.0 + math.exp(6.0 * raw_decision))))

    def _build_remediation(
        self,
        req: ScoreRequest,
        *,
        src_ip: str | None,
        dest_ip: str | None,
        domain: str | None,
        user: str | None,
        sha256: str | None,
    ) -> str:
        res = req.ressource_concernee
        evt = req.type_evenement.strip().lower()
        target_ext = " / ".join(x for x in (dest_ip, domain) if x)

        if "c2" in evt:
            ext_part = f"bloquer {target_ext} au pare-feu et au DNS, " if target_ext else "bloquer les destinations sortantes suspectes, "
            return (
                f"Isoler {res} du réseau, {ext_part}"
                "et inspecter les processus et connexions réseau actifs sur l'hôte."
            )
        if "brute_force" in evt:
            ip_part = f"l'IP source {src_ip}" if src_ip else "l'IP source"
            user_part = f" (compte {user})" if user else ""
            return (
                f"Bloquer {ip_part} au pare-feu, vérifier l'absence d'authentification réussie sur {res}{user_part} "
                "et durcir la politique d'accès (fail2ban / clés SSH)."
            )
        if "port_scan" in evt:
            ip_part = f"l'IP source {src_ip}" if src_ip else "l'IP scannante"
            return (
                f"Bloquer temporairement {ip_part}, contrôler les ports exposés sur {res} "
                "et vérifier qu'aucune tentative d'exploitation n'a suivi."
            )
        if "privilege_escalation" in evt:
            acct = f"du compte {user}" if user else "du compte impliqué"
            return (
                f"Révoquer les sessions actives {acct} sur {res}, "
                "auditer les élévations de privilèges récentes et vérifier l'intégrité des groupes administrateurs."
            )
        if "malware" in evt:
            hash_part = f" (empreinte {sha256[:12]}…)" if sha256 else ""
            return (
                f"Isoler {res} du réseau, placer en quarantaine l'exécutable suspect{hash_part} "
                "et lancer une analyse EDR/antivirus complète."
            )
        if "exfiltration" in evt:
            dest_part = f" vers {target_ext}" if target_ext else ""
            return (
                f"Couper les flux sortants depuis {res}{dest_part}, "
                "bloquer la destination et auditer les volumes transférés ainsi que les accès aux données sensibles."
            )
        if "dns_tunneling" in evt:
            dom_part = f"le domaine {domain}" if domain else "le domaine suspect"
            return (
                f"Bloquer {dom_part} sur le résolveur DNS interne "
                f"et analyser les processus émettant des requêtes DNS anormales depuis {res}."
            )
        if "file_integrity" in evt:
            return (
                f"Vérifier si la modification de fichier sur {res} correspond à une opération planifiée ; "
                "sinon, restaurer depuis une sauvegarde saine et contrôler les accès."
            )
        if "failed_login" in evt:
            acct = f" sur le compte {user}" if user else ""
            ip_part = f" depuis {src_ip}" if src_ip else ""
            return (
                f"Surveiller la récurrence des échecs de connexion sur {res}{acct}{ip_part} "
                "et vérifier auprès de l'utilisateur s'il s'agit d'une erreur légitime."
            )

        obs = src_ip or target_ext
        obs_part = f" ({obs})" if obs else ""
        return (
            f"Qualifier l'activité sur {res}{obs_part}, vérifier la légitimité de l'événement "
            "et appliquer un confinement réseau si l'anomalie se confirme."
        )

    def _compute_baseline_deviations(
        self,
        req: ScoreRequest,
        baseline: ResourceBaseline,
    ) -> tuple[float, list[tuple[str, float]], dict[str, Any]]:
        ts = ensure_utc(req.horodatage)
        raw = req.donnees_brutes or {}
        src_ip = extract_src_ip(raw)
        dest_ip = extract_dest_ip(raw)
        domain = extract_domain(raw)
        user = extract_user(raw)
        sha256 = extract_sha256(raw)
        attempts = extract_attempts(raw)
        mitre_ids = extract_mitre_ids(raw)
        evt_lower = req.type_evenement.strip().lower()
        has_history = baseline.total_alerts >= self.min_resource_history

        deviations: list[tuple[str, float]] = []
        max_signal = 0.0

        # 1. IP source jamais vue sur cette ressource
        is_new_src_ip = 0.0
        if src_ip and has_history and baseline.seen_src_ips and src_ip not in baseline.seen_src_ips:
            is_new_src_ip = 1.0
            external = is_external_ip(src_ip)
            weight = 0.88 if external else 0.70
            label = (
                f"IP source externe inédite ({src_ip})"
                if external
                else f"IP source jamais vue sur cette ressource ({src_ip})"
            )
            deviations.append((label, weight))
            max_signal = max(max_signal, weight)
        elif src_ip and is_external_ip(src_ip) and not has_history:
            weight = 0.58
            deviations.append((f"Connexion depuis une IP source externe ({src_ip})", weight))
            max_signal = max(max_signal, weight)

        # 2. Volume / rafale par rapport à l'habitude ou concentration récente
        effective_rate = max(0.5, baseline.baseline_hourly_rate)
        projected_1h = baseline.recent_1h_count + 1
        volume_ratio = projected_1h / effective_rate
        if has_history and projected_1h >= 2 and volume_ratio >= 2.0:
            mult = max(2, min(50, round(volume_ratio)))
            weight = min(0.95, 0.45 + 0.14 * math.log2(volume_ratio))
            deviations.append((f"Volume {mult} fois supérieur à l'habitude", weight))
            max_signal = max(max_signal, weight)
        elif projected_1h >= 2:
            weight = min(0.84, 0.42 + 0.13 * math.log2(projected_1h))
            deviations.append((f"Répétition rapide ({projected_1h} alertes en moins d'1 h)", weight))
            max_signal = max(max_signal, weight)
        elif attempts >= 5:
            weight = min(0.90, 0.40 + 0.12 * math.log2(attempts))
            deviations.append((f"Rafale d'activité détectée ({attempts} tentatives)", weight))
            max_signal = max(max_signal, weight)

        # 3. Horaire atypique par rapport à la ressource (ou hors heures ouvrées au démarrage)
        hour = ts.hour
        hourly_total = sum(baseline.hourly_histogram)
        if hourly_total >= 10:
            prev_h = (hour - 1) % 24
            next_h = (hour + 1) % 24
            local_share = (
                baseline.hourly_histogram[hour]
                + 0.5 * baseline.hourly_histogram[prev_h]
                + 0.5 * baseline.hourly_histogram[next_h]
            ) / hourly_total
            if local_share < 0.04:
                weight = 0.68
                deviations.append(("Activité hors des heures habituelles", weight))
                max_signal = max(max_signal, weight)
        elif hour < 6 or hour >= 22 or ts.weekday() >= 5:
            weight = 0.35
            deviations.append(("Activité en dehors des heures ouvrées", weight))
            max_signal = max(max_signal, weight)

        # 4. Type d'événement inédit ou très rare sur cette ressource
        is_new_event = 0.0
        if has_history:
            evt_total = max(1, sum(baseline.event_type_counts.values()))
            evt_count = baseline.event_type_counts.get(evt_lower, 0)
            evt_share = evt_count / evt_total
            if evt_count == 0:
                is_new_event = 1.0
                weight = 0.72
                deviations.append(("Type d'événement inhabituel sur cette ressource", weight))
                max_signal = max(max_signal, weight)
            elif evt_share < 0.05:
                is_new_event = 0.6
                weight = 0.52
                deviations.append(("Type d'événement rare sur cette ressource", weight))
                max_signal = max(max_signal, weight)

        # 5. Indicateurs réseau externes / destination suspecte
        if (dest_ip and is_external_ip(dest_ip)) or domain:
            target_label = domain or dest_ip
            ext_weight = 0.76 if (dest_ip and is_external_ip(dest_ip) and domain) else 0.64
            deviations.append((f"Destination externe associée ({target_label})", ext_weight))
            max_signal = max(max_signal, ext_weight)

        # 6. Techniques MITRE ATT&CK observées
        if mitre_ids:
            mitre_weight = min(0.84, 0.58 + 0.08 * min(3, len(mitre_ids)))
            deviations.append((f"Techniques MITRE ({', '.join(mitre_ids[:3])})", mitre_weight))

        # 7. Signal intrinsèque (criticité & catégorie d'événement)
        sev = severity_weight(req.criticite)
        intrinsic = sev
        if is_high_risk_event(req.type_evenement):
            intrinsic = min(0.98, intrinsic + 0.10)
        if mitre_ids:
            intrinsic = min(0.98, intrinsic + 0.06 * min(2, len(mitre_ids)))
        if domain or (dest_ip and is_external_ip(dest_ip)):
            intrinsic = min(0.98, intrinsic + 0.05)

        if sev >= 0.50 or is_high_risk_event(req.type_evenement):
            deviations.append((f"Criticité {req.criticite.lower()} ({req.type_evenement})", intrinsic))
        elif not deviations:
            deviations.append(("Activité nominale proche de la baseline", intrinsic))

        # Agrégation bornée [0, 1] : combine le signal dominant et le cumul d'écarts
        sorted_weights = sorted((w for _, w in deviations), reverse=True)
        top_w = sorted_weights[0]
        secondary = sum(sorted_weights[1:3]) * 0.14
        baseline_score = max(0.05, min(0.99, 0.72 * max(top_w, intrinsic) + 0.28 * intrinsic + secondary))

        if max_signal == 0.0 and sev < 0.35:
            baseline_score = min(baseline_score, 0.30)

        meta: dict[str, Any] = {
            "is_new_src_ip": is_new_src_ip,
            "is_new_event_type": is_new_event,
            "recent_1h_ratio": volume_ratio,
            "projected_1h": projected_1h,
            "src_ip": src_ip,
            "dest_ip": dest_ip,
            "domain": domain,
            "user": user,
            "sha256": sha256,
            "mitre_ids": mitre_ids,
        }
        return baseline_score, deviations, meta

    def score(self, req: ScoreRequest) -> ScoreResponse:
        snapshots = self.store.get_snapshots()
        ts = ensure_utc(req.horodatage)
        baseline = self.store.build_resource_baseline(req.ressource_concernee, ts, snapshots)

        baseline_score, deviations, meta = self._compute_baseline_deviations(req, baseline)

        feature_vector = build_feature_vector(
            horodatage=ts,
            criticite=req.criticite,
            type_evenement=req.type_evenement,
            donnees_brutes=req.donnees_brutes,
            is_new_src_ip=meta["is_new_src_ip"],
            is_new_event_type=meta["is_new_event_type"],
            recent_1h_ratio=meta["recent_1h_ratio"],
        )

        if_score = self._score_with_iforest(snapshots, feature_vector)
        if if_score is not None:
            model_mode = "hybrid_baseline_iforest"
            final_score = (1.0 - self.if_weight) * baseline_score + self.if_weight * if_score
            if if_score >= 0.55:
                deviations.append(("Combinaison inhabituelle d'attributs (IsolationForest)", if_score))
        else:
            model_mode = "baseline_only"
            final_score = baseline_score

        final_score = round(max(0.0, min(1.0, final_score)), 4)
        factors = _normalize_factors(deviations, max_factors=5)

        score_100 = round(final_score * 100)
        mode_desc = (
            "baseline par ressource + IsolationForest"
            if model_mode == "hybrid_baseline_iforest"
            else "baseline par ressource"
        )

        details: list[str] = []
        if meta["src_ip"]:
            details.append(f"source {meta['src_ip']}")
        ext_targets = [x for x in (meta["dest_ip"], meta["domain"]) if x]
        if ext_targets:
            details.append(f"destination {' / '.join(ext_targets)}")
        if meta["user"]:
            details.append(f"compte {meta['user']}")
        if meta["mitre_ids"]:
            details.append(f"MITRE {', '.join(meta['mitre_ids'][:3])}")
        if meta["projected_1h"] >= 2:
            details.append(f"{meta['projected_1h']} alertes en moins d'1 h")

        if baseline.total_alerts >= self.min_resource_history:
            history_note = f"comparé à {baseline.total_alerts} alertes historiques sur {req.ressource_concernee}"
        else:
            history_note = f"historique limité sur {req.ressource_concernee} ({baseline.total_alerts} alerte(s) précédente(s))"

        obs_clause = f" ({'; '.join(details)})" if details else ""
        explanation = (
            f"Alerte {req.source.capitalize()} « {req.type_evenement} » de criticité {req.criticite} "
            f"sur {req.ressource_concernee}{obs_clause}. "
            f"Score {score_100}/100 ({mode_desc}, {history_note})."
        )
        remediation = self._build_remediation(
            req,
            src_ip=meta["src_ip"],
            dest_ip=meta["dest_ip"],
            domain=meta["domain"],
            user=meta["user"],
            sha256=meta["sha256"],
        )

        self.store.record_scored(
            AlertSnapshot(
                source=req.source,
                horodatage=ts,
                ressource_concernee=req.ressource_concernee,
                type_evenement=req.type_evenement,
                criticite=req.criticite,
                donnees_brutes=req.donnees_brutes,
            )
        )

        return ScoreResponse(
            anomaly_score=final_score,
            factors=factors,
            explanation=explanation,
            remediation=remediation,
            model_mode=model_mode,
            baseline_alerts_count=len(snapshots),
        )
