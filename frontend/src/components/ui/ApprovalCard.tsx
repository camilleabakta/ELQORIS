import { useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { ApprovalDecision, ApprovalRequest } from "../../api/generated/model";
import { fmtDateTime } from "../../lib/format";
import { AnomalyScore } from "./AnomalyScore";
import { Button } from "./Button";
import { RiskMeter } from "./RiskMeter";
import { SeverityChip } from "./SeverityChip";
import { StatusBadge } from "./StatusBadge";

type Props = {
  approval: ApprovalRequest;
  /** Affichage : l'admin décide, l'analyste lit. Le backend reste juge (403). */
  canDecide: boolean;
  busy: boolean;
  /** Erreur renvoyée par l'API pour cette demande */
  error?: string;
  onDecide: (decision: ApprovalDecision, justification: string) => void;
};

export function ApprovalCard({ approval: a, canDecide, busy, error, onDecide }: Props) {
  const [text, setText] = useState("");
  const [missing, setMissing] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();
  const errId = `${fieldId}-err`;

  const decide = (d: ApprovalDecision) => {
    if (!text.trim()) {
      setMissing(true);
      ref.current?.focus();
      return; // pas d'envoi sans justification
    }
    onDecide(d, text.trim());
  };

  return (
    <article aria-label={`${a.action}, ${a.target}`} className="grid rounded-lg border border-line bg-panel md:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <SeverityChip severity={a.severity} />
          <RiskMeter level={a.risk_level} />
        </div>
        <h2 className="mt-3 text-xl font-semibold leading-snug">{a.action}</h2>
        <p className="mt-1 font-mono text-sm text-fg-2 [overflow-wrap:anywhere]">{a.target}</p>

        <dl className="mt-5 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          <div className="sm:col-span-2">
            <dt className="text-xs text-fg-2">Incident lié</dt>
            <dd className="mt-1 [overflow-wrap:anywhere]">
              <Link to={`/incidents/${a.incident_id}`} className="rounded font-medium [overflow-wrap:anywhere] hover:underline">{a.incident_title}</Link>
              <span className="ml-2 inline-block font-mono text-xs text-fg-2 [overflow-wrap:anywhere]">{a.incident_id}</span>
            </dd>
          </div>
          <div><dt className="text-xs text-fg-2">Demandé par</dt><dd className="mt-1">{a.requested_by}</dd></div>
          <div><dt className="text-xs text-fg-2">Demandé le</dt><dd className="mt-1"><time dateTime={a.requested_at}>{fmtDateTime.format(new Date(a.requested_at))}</time></dd></div>
          <div><dt className="text-xs text-fg-2">Score IA de l'incident</dt><dd className="mt-1"><AnomalyScore score={a.anomaly_score} band={a.anomaly_band} /></dd></div>
        </dl>
      </div>

      <div className="border-t border-line p-5 md:border-l md:border-t-0">
        {canDecide ? (
          <>
            <label htmlFor={fieldId} className="text-sm font-medium">Justification (obligatoire)</label>
            <textarea
              id={fieldId} ref={ref} rows={4} value={text} disabled={busy}
              onChange={(e) => { setText(e.target.value); if (e.target.value.trim()) setMissing(false); }}
              aria-invalid={missing || undefined} aria-describedby={missing ? errId : undefined}
              className="mt-1.5 w-full resize-y rounded-md border border-line bg-bg p-3 text-sm hover:border-fg-2 aria-[invalid=true]:border-fg"
            />
            {missing && <p id={errId} role="alert" className="mt-1.5 text-sm font-medium">Saisissez une justification pour approuver ou refuser.</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="primary" disabled={busy} onClick={() => decide("approve")}>Approuver</Button>
              <Button disabled={busy} onClick={() => decide("refuse")}>Refuser</Button>
            </div>
            {busy && <p className="mt-2 text-sm text-fg-2" aria-live="polite">Envoi de la décision…</p>}
            {error && <p role="alert" className="mt-2 text-sm font-medium">{error}</p>}
          </>
        ) : (
          <div className="flex h-full flex-col gap-2">
            <StatusBadge status="pending_approval" />
            <p className="text-sm text-fg-2">Seul un administrateur peut approuver ou refuser cette demande. Vous serez prévenu du résultat sur l'incident lié.</p>
          </div>
        )}
      </div>
    </article>
  );
}
