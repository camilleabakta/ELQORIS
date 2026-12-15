import type { Alert } from "../../../api/generated/model";
import { ErrorState } from "../../../components/ui/ErrorState";
import { AnomalyScore } from "../../../components/ui/AnomalyScore";
import { Panel } from "../../../components/ui/Panel";
import { SeverityChip } from "../../../components/ui/SeverityChip";
import { fmtDateTime, fmtTime } from "../../../lib/format";

type Props = { alerts?: Alert[]; loading: boolean; error: boolean; cause?: unknown; onRetry: () => void };

export function LinkedAlerts({ alerts, loading, error, cause, onRetry }: Props) {
  return (
    <Panel title="Alertes liées" aside={alerts ? `${alerts.length} alerte${alerts.length > 1 ? "s" : ""}` : undefined}>
      {error ? (
        <ErrorState error={cause} what="les alertes" onRetry={onRetry} className="border-0 !p-4" />
      ) : !loading && alerts?.length === 0 ? (
        <p className="py-6 text-center text-sm text-fg-2">Aucune alerte liée à cet incident.</p>
      ) : (
        <div role="region" aria-label="Alertes liées" tabIndex={0} className="-m-4 max-h-[420px] overflow-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead className="sticky top-0 bg-panel text-xs text-fg-2">
              <tr className="border-b border-line">
                <th scope="col" className="px-4 py-2 text-left font-medium">Heure</th>
                <th scope="col" className="px-4 py-2 text-left font-medium">Source</th>
                <th scope="col" className="px-4 py-2 text-left font-medium">Type d'événement</th>
                <th scope="col" className="px-4 py-2 text-left font-medium">Criticité</th>
                <th scope="col" className="px-4 py-2 text-left font-medium">Score IA</th>
                <th scope="col" className="px-4 py-2 text-left font-medium">Ressource</th>
              </tr>
            </thead>
            <tbody aria-busy={loading}>
              {loading
                ? Array.from({ length: 6 }, (_, i) => (
                    <tr key={i} className="border-b border-line last:border-0">
                      {[80, 70, 200, 80, 70, 100].map((w, j) => <td key={j} className="px-4 py-3"><div className="skeleton h-4" style={{ width: w }} /></td>)}
                    </tr>
                  ))
                : alerts?.map((a) => (
                    <tr key={a.id} className="border-b border-line last:border-0">
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-fg-2">
                        <time dateTime={a.timestamp} title={fmtDateTime.format(new Date(a.timestamp))}>{fmtTime.format(new Date(a.timestamp))}</time>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 capitalize">{a.source}</td>
                      <td className="max-w-[320px] px-4 py-2.5 [overflow-wrap:anywhere]">{a.event_type}</td>
                      <td className="whitespace-nowrap px-4 py-2.5"><SeverityChip severity={a.severity} /></td>
                      <td className="whitespace-nowrap px-4 py-2.5"><AnomalyScore score={a.anomaly_score} band={a.anomaly_band} variant="micro" /></td>
                      <td className="max-w-[200px] px-4 py-2.5 font-mono text-xs text-fg-2 [overflow-wrap:anywhere]">{a.resource}</td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
