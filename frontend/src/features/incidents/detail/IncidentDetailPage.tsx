import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  getGetIncidentQueryKey, getListIncidentAuditQueryKey, getListIncidentsQueryKey,
  useGetIncident, useListIncidentAlerts, useListIncidentAudit, usePerformIncidentAction,
} from "../../../api/generated/incidents/incidents";
import type { IncidentActionType } from "../../../api/generated/model";
import { AnomalyScore } from "../../../components/ui/AnomalyScore";
import { Button } from "../../../components/ui/Button";
import { ChevronLeft } from "../../../components/ui/icons";
import { Panel } from "../../../components/ui/Panel";
import { SeverityChip } from "../../../components/ui/SeverityChip";
import { StatusBadge } from "../../../components/ui/StatusBadge";
import { Timeline } from "../../../components/ui/Timeline";
import { fmtDateTime } from "../../../lib/format";
import { dur } from "../../../lib/motion";
import { actionMessage } from "../../../api/errors";
import { ErrorState } from "../../../components/ui/ErrorState";
import { ActionBar } from "./ActionBar";
import { ExportMenu } from "./ExportMenu";
import { LinkedAlerts } from "./LinkedAlerts";
import { AuditPanel, ResourcePanel, ScorePanel } from "./SidePanels";

function Skeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Chargement de l'incident">
      <div className="skeleton h-40 rounded-lg" />
      <div className="skeleton h-20 rounded-lg" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="skeleton h-96 rounded-lg" />
        <div className="skeleton h-96 rounded-lg" />
      </div>
    </div>
  );
}

export default function IncidentDetailPage() {
  const { id = "" } = useParams();
  const back = `/incidents${(useLocation().state as { from?: string } | null)?.from ?? ""}`;
  const qc = useQueryClient();

  const detail = useGetIncident(id);
  const alerts = useListIncidentAlerts(id);
  const audit = useListIncidentAudit(id);
  const act = usePerformIncidentAction({
    mutation: {
      onSuccess: (res) => {
        qc.setQueryData(getGetIncidentQueryKey(id), res); // l'UI reflète le statut renvoyé par l'API
        qc.invalidateQueries({ queryKey: getListIncidentAuditQueryKey(id) });
        qc.invalidateQueries({ queryKey: getListIncidentsQueryKey() });
      },
      // 409 : l'état a changé côté serveur, on recharge pour regrisser les boutons
      onError: () => qc.invalidateQueries({ queryKey: getGetIncidentQueryKey(id) }),
    },
  });

  const crumb = (
    <nav aria-label="Fil d'ariane" className="flex items-center gap-2 text-sm text-fg-2">
      <Link to={back} className="inline-flex items-center gap-1 rounded hover:text-fg"><ChevronLeft width={14} height={14} />Incidents</Link>
      <span aria-hidden="true">/</span>
      <span className="min-w-0 font-mono text-fg [overflow-wrap:anywhere]" aria-current="page">{id}</span>
    </nav>
  );

  if (detail.isPending) return <div className="mx-auto flex max-w-[1400px] flex-col gap-4">{crumb}<Skeleton /></div>;

  if (detail.isError) {
    return (
      <div className="mx-auto flex max-w-[1400px] flex-col gap-4">
        {crumb}
        <ErrorState error={detail.error} what={`l'incident ${id}`} onRetry={() => detail.refetch()} back={{ to: back, label: "Retour à la liste" }} />
      </div>
    );
  }

  const i = detail.data.data;
  const critical = i.severity === "critical" && i.status !== "resolved" && i.status !== "closed";
  const mutationError = act.isError ? actionMessage(act.error, "L'action a échoué.", "La page est à jour, vérifiez les actions disponibles.") : undefined;
  const run = (action: IncidentActionType, assignee?: string) => {
    act.mutate({ incidentId: id, data: { action, assignee } });
  };

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-5">
      {crumb}

      <header className="rounded-lg border border-line bg-panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <SeverityChip severity={i.severity} pulse={critical} />
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={i.status} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast }}>
              <StatusBadge status={i.status} />
            </motion.span>
          </AnimatePresence>
          <span className="font-mono text-xs text-fg-2">{i.id}</span>
        </div>
          <ExportMenu incidentId={i.id} />
        </div>
        <h1 className="mt-3 max-w-3xl text-2xl font-semibold leading-snug [overflow-wrap:anywhere]">{i.title}</h1>
        <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3 text-sm">
          <div><dt className="text-xs text-fg-2">Score IA</dt><dd className="mt-1"><AnomalyScore score={i.anomaly_score} band={i.anomaly_band} /></dd></div>
          <div><dt className="text-xs text-fg-2">Source</dt><dd className="mt-1 capitalize">{i.source}</dd></div>
          <div className="min-w-0 max-w-full"><dt className="text-xs text-fg-2">Ressource</dt><dd className="mt-1 font-mono text-xs leading-5 [overflow-wrap:anywhere]">{i.resource}</dd></div>
          <div><dt className="text-xs text-fg-2">Détecté</dt><dd className="mt-1"><time dateTime={i.created_at}>{fmtDateTime.format(new Date(i.created_at))}</time></dd></div>
          <div className="min-w-0 max-w-full"><dt className="text-xs text-fg-2">Affecté à</dt><dd className="mt-1 [overflow-wrap:anywhere]">{i.assignee ?? "Non affecté"}</dd></div>
          {i.mitre_techniques?.length ? <div><dt className="text-xs text-fg-2">Techniques MITRE ATT&amp;CK</dt><dd className="mt-1 font-mono text-xs leading-5">{i.mitre_techniques.join(", ")}</dd></div> : null}
        </dl>
      </header>

      <ActionBar key={i.status} incident={i} busy={act.isPending} error={mutationError} onAct={run} />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          <LinkedAlerts alerts={alerts.data?.data} loading={alerts.isPending} error={alerts.isError} cause={alerts.error} onRetry={() => alerts.refetch()} />
          <Panel title="Chronologie">
            <Timeline events={i.timeline} />
          </Panel>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <ScorePanel incident={i} />
          <ResourcePanel incident={i} />
          <AuditPanel entries={audit.data?.data} loading={audit.isPending} error={audit.isError} cause={audit.error} onRetry={() => audit.refetch()} />
        </div>
      </div>
    </div>
  );
}
