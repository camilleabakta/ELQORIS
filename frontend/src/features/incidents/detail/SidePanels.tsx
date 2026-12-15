import type { AuditEntry, IncidentDetail } from "../../../api/generated/model";
import { AnomalyGauge } from "../../../components/ui/AnomalyGauge";
import { AuditTrail } from "../../../components/ui/AuditTrail";
import { Button } from "../../../components/ui/Button";
import { ErrorState } from "../../../components/ui/ErrorState";
import { Panel } from "../../../components/ui/Panel";

const IOC_LABEL = { ip: "Adresse IP", domain: "Domaine", sha256: "Empreinte SHA-256" } as const;

function splitExplanation(text: string): { explanation: string; recommendation: string | null } {
  const marker = "\n\nRecommandation : ";
  const idx = text.indexOf(marker);
  if (idx === -1) return { explanation: text, recommendation: null };
  return {
    explanation: text.slice(0, idx).trim(),
    recommendation: text.slice(idx + marker.length).trim() || null,
  };
}

export function ScorePanel({ incident }: { incident: IncidentDetail }) {
  const { explanation, recommendation } = splitExplanation(incident.anomaly_explanation);
  return (
    <Panel title="Score d'anomalie IA">
      <AnomalyGauge score={incident.anomaly_score} band={incident.anomaly_band} />
      <h3 className="mt-5 text-sm font-medium">Pourquoi ce score</h3>
      <p className="mt-1 whitespace-pre-line text-sm text-fg-2 break-words">{explanation}</p>
      {recommendation && (
        <div className="mt-4 rounded-md border border-line bg-bg p-3">
          <h3 className="text-sm font-medium">Recommandation de remédiation</h3>
          <p className="mt-1 text-sm text-fg-2 break-words">{recommendation}</p>
        </div>
      )}
      <h3 className="mb-2 mt-5 text-sm font-medium">Facteurs du score <span className="font-normal text-fg-2">(poids en %)</span></h3>
      {incident.anomaly_factors.length === 0 ? (
        <p className="text-sm text-fg-2">Aucun facteur détaillé disponible.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {incident.anomaly_factors.map((f) => (
            <li key={f.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 break-words">{f.label}</span>
                <span className="shrink-0 whitespace-nowrap font-mono text-fg-2">{f.contribution} %</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                <div className="h-full w-full origin-left rounded-full bg-fg" style={{ transform: `scaleX(${f.contribution / 100})` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function ResourcePanel({ incident }: { incident: IncidentDetail }) {
  const c = incident.resource_context;
  const rows: [string, string | null | undefined][] = [["Hôte", c.host], ["Adresse IP", c.ip], ["Système", c.os], ["Utilisateur", c.user]];
  return (
    <Panel title="Contexte de la ressource">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-fg-2">{k}</dt>
            <dd className="min-w-0 font-mono text-xs leading-5 [overflow-wrap:anywhere]">{v ?? "Non renseigné"}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mb-2 mt-4 text-sm font-medium">Indicateurs de compromission</h3>
      {c.iocs.length === 0 ? (
        <p className="text-sm text-fg-2">Aucun indicateur associé.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {c.iocs.map((o) => (
            <li key={o.value} className="text-sm">
              <span className="block text-xs text-fg-2">{IOC_LABEL[o.type]}</span>
              <span className="block break-all font-mono text-xs">{o.value}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

type AuditProps = { entries?: AuditEntry[]; loading: boolean; error: boolean; cause?: unknown; onRetry: () => void };

export function AuditPanel({ entries, loading, error, cause, onRetry }: AuditProps) {
  return (
    <Panel title="Journal d'audit">
      {error ? (
        <ErrorState error={cause} what="le journal d'audit" onRetry={onRetry} className="border-0 !p-4" />
      ) : loading ? (
        <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-9" />)}</div>
      ) : entries?.length === 0 ? (
        <p className="text-sm text-fg-2">Aucune entrée pour l'instant.</p>
      ) : (
        <AuditTrail entries={entries ?? []} />
      )}
    </Panel>
  );
}
