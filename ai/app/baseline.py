from __future__ import annotations

import json
import threading
import time
from collections import Counter, deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine

from app.features import ensure_utc, extract_src_ip


@dataclass(frozen=True)
class AlertSnapshot:
    source: str
    horodatage: datetime
    ressource_concernee: str
    type_evenement: str
    criticite: str
    donnees_brutes: dict[str, Any]


@dataclass(frozen=True)
class ResourceBaseline:
    resource: str
    total_alerts: int
    seen_src_ips: frozenset[str]
    event_type_counts: Counter[str]
    hourly_histogram: tuple[int, ...]
    recent_1h_count: int
    baseline_hourly_rate: float


def _parse_raw(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            return {}
    return {}


def _parse_dt(value: Any) -> datetime:
    if isinstance(value, datetime):
        return ensure_utc(value)
    if isinstance(value, str):
        return ensure_utc(datetime.fromisoformat(value.replace("Z", "+00:00")))
    return datetime.now(timezone.utc)


class BaselineStore:
    """Charge l'historique des alertes depuis PostgreSQL (ou mémoire en repli) avec cache court."""

    def __init__(
        self,
        *,
        database_url: str = "",
        lookback_days: int = 30,
        max_alerts: int = 5000,
        cache_ttl_seconds: float = 30.0,
    ) -> None:
        self.database_url = database_url.strip()
        self.lookback_days = lookback_days
        self.max_alerts = max_alerts
        self.cache_ttl_seconds = cache_ttl_seconds

        self._lock = threading.Lock()
        self._engine: Engine | None = None
        self._memory_buffer: deque[AlertSnapshot] = deque(maxlen=max_alerts)
        self._cached_snapshots: list[AlertSnapshot] = []
        self._last_refresh_mono: float = 0.0

    def _get_engine(self) -> Engine | None:
        if not self.database_url:
            return None
        if self._engine is None:
            self._engine = create_engine(
                self.database_url,
                pool_pre_ping=True,
                future=True,
            )
        return self._engine

    def _fetch_from_db(self) -> list[AlertSnapshot] | None:
        engine = self._get_engine()
        if engine is None:
            return None
        cutoff = datetime.now(timezone.utc) - timedelta(days=self.lookback_days)
        query = text(
            """
            SELECT source, horodatage, ressource_concernee, type_evenement, criticite, donnees_brutes
            FROM alerts
            WHERE horodatage >= :cutoff
            ORDER BY horodatage DESC
            LIMIT :limit
            """
        )
        try:
            with engine.connect() as conn:
                rows = conn.execute(query, {"cutoff": cutoff, "limit": self.max_alerts}).mappings().all()
        except Exception:
            return None

        snapshots = [
            AlertSnapshot(
                source=str(row["source"]),
                horodatage=_parse_dt(row["horodatage"]),
                ressource_concernee=str(row["ressource_concernee"]),
                type_evenement=str(row["type_evenement"]),
                criticite=str(row["criticite"]),
                donnees_brutes=_parse_raw(row["donnees_brutes"]),
            )
            for row in rows
        ]
        snapshots.sort(key=lambda s: s.horodatage)
        return snapshots

    def get_snapshots(self, *, force_refresh: bool = False) -> list[AlertSnapshot]:
        with self._lock:
            now_mono = time.monotonic()
            if (
                self.database_url
                and (force_refresh or (now_mono - self._last_refresh_mono) >= self.cache_ttl_seconds)
            ):
                db_rows = self._fetch_from_db()
                if db_rows is not None:
                    self._cached_snapshots = db_rows
                    self._last_refresh_mono = now_mono
                    return list(self._cached_snapshots)

            if self._cached_snapshots:
                return list(self._cached_snapshots)
            return sorted(self._memory_buffer, key=lambda s: s.horodatage)

    def record_scored(self, snapshot: AlertSnapshot) -> None:
        """Ajoute immédiatement l'alerte scorée au cache/tampon pour détecter les rafales temps réel."""
        with self._lock:
            self._memory_buffer.append(snapshot)
            if self._cached_snapshots:
                self._cached_snapshots.append(snapshot)
                if len(self._cached_snapshots) > self.max_alerts:
                    self._cached_snapshots = self._cached_snapshots[-self.max_alerts :]

    def build_resource_baseline(
        self,
        resource: str,
        at_time: datetime,
        snapshots: list[AlertSnapshot],
    ) -> ResourceBaseline:
        target = resource.strip().lower()
        ts = ensure_utc(at_time)
        window_start = ts - timedelta(hours=1)

        seen_ips_all: set[str] = set()
        seen_ips_prior: set[str] = set()
        event_counts_all: Counter[str] = Counter()
        event_counts_prior: Counter[str] = Counter()
        hourly_all = [0] * 24
        hourly_prior = [0] * 24
        recent_1h = 0
        min_ts: datetime | None = None
        max_ts: datetime | None = None
        total = 0
        has_prior = False

        for snap in snapshots:
            if snap.ressource_concernee.strip().lower() != target:
                continue
            total += 1
            snap_ts = ensure_utc(snap.horodatage)
            if min_ts is None or snap_ts < min_ts:
                min_ts = snap_ts
            if max_ts is None or snap_ts > max_ts:
                max_ts = snap_ts

            hourly_all[snap_ts.hour] += 1
            evt = snap.type_evenement.strip().lower()
            event_counts_all[evt] += 1
            src_ip = extract_src_ip(snap.donnees_brutes)
            if src_ip:
                seen_ips_all.add(src_ip)
            if snap_ts < window_start:
                has_prior = True
                hourly_prior[snap_ts.hour] += 1
                event_counts_prior[evt] += 1
                if src_ip:
                    seen_ips_prior.add(src_ip)
            elif snap_ts <= ts:
                recent_1h += 1

        if total == 0 or min_ts is None or max_ts is None:
            hourly_rate = 0.0
        else:
            span_hours = max(1.0, (max_ts - min_ts).total_seconds() / 3600.0)
            hourly_rate = total / span_hours

        # Si un historique antérieur à la fenêtre de rafale (1h) existe, on conserve
        # la référence d'avant-rafale pour que les alertes d'une même attaque gardent leurs facteurs.
        seen_ips = seen_ips_prior if has_prior else seen_ips_all
        event_counts = event_counts_prior if has_prior else event_counts_all
        hourly = hourly_prior if has_prior else hourly_all

        return ResourceBaseline(
            resource=resource,
            total_alerts=total,
            seen_src_ips=frozenset(seen_ips),
            event_type_counts=event_counts,
            hourly_histogram=tuple(hourly),
            recent_1h_count=recent_1h,
            baseline_hourly_rate=hourly_rate,
        )
