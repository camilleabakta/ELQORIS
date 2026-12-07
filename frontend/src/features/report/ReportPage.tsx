import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useGetIncident, useListIncidentAlerts, useListIncidentAudit } from "../../api/generated/incidents/incidents";
import { useAuth } from "../../app/auth";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { ChevronLeft } from "../../components/ui/icons";
import { roleLabel } from "../../lib/roles";
import { downloadReportHtml } from "./exportHtml";
import { ReportDocument } from "./ReportDocument";
import "./report.css";

export default function ReportPage() {
  const { id = "" } = useParams();
  const [sp, setSp] = useSearchParams();
  const { user } = useAuth();
  const [generatedAt] = useState(() => new Date());
  const detail = useGetIncident(id);
  const alerts = useListIncidentAlerts(id);
  const audit = useListIncidentAudit(id);

  const incident = detail.data?.data;
  const data = incident && alerts.data && audit.data && user
    ? { incident, alerts: alerts.data.data, audit: audit.data.data, generatedAt, generatedBy: `${user.display_name} (${roleLabel[user.role]})` }
    : undefined;

  // le nom proposé par la fenêtre d'impression (PDF) vient du titre du document
  useEffect(() => {
    if (!incident) return;
    const prev = document.title;
    document.title = `Rapport ${incident.id} - ELQORIS`;
    return () => { document.title = prev; };
  }, [incident]);

  // arrivée depuis le menu d'export de F4 (?export=pdf|html) : on exécute une fois, puis on nettoie l'URL
  const done = useRef(false);
  const wanted = sp.get("export");
  useEffect(() => {
    if (!data || !wanted || done.current) return;
    done.current = true;
    setSp({}, { replace: true });
    if (wanted === "html") void downloadReportHtml(data);
    if (wanted === "pdf") requestAnimationFrame(() => window.print());
  }, [data, wanted, setSp]);

  const failed = detail.isError || alerts.isError || audit.isError;
  const retry = () => { detail.refetch(); alerts.refetch(); audit.refetch(); };

  return (
    <div data-theme="light" className="min-h-screen bg-bg px-4 py-6 text-fg">
      <div className="no-print mx-auto mb-5 flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
        <Link to={`/incidents/${id}`} className="inline-flex items-center gap-1 rounded text-sm text-fg-2 hover:text-fg">
          <ChevronLeft width={14} height={14} />Retour à l'incident
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={!data} onClick={() => window.print()}>Imprimer ou enregistrer en PDF</Button>
          <Button disabled={!data} onClick={() => data && void downloadReportHtml(data)}>Télécharger en HTML</Button>
        </div>
        <p className="w-full text-xs text-fg-2">Pour un PDF, choisissez « Enregistrer au format PDF » dans la fenêtre d'impression.</p>
      </div>

      {failed ? (
        <ErrorState className="mx-auto max-w-[210mm]" error={detail.error ?? alerts.error ?? audit.error} what={`l'incident ${id}`} onRetry={retry} back={{ to: "/incidents", label: "Retour à la liste" }} />
      ) : !data ? (
        <div className="mx-auto max-w-[210mm]" aria-busy="true" aria-label="Préparation du rapport"><div className="skeleton h-[60vh] rounded-lg" /></div>
      ) : (
        <div className="report-sheet"><ReportDocument {...data} /></div>
      )}
    </div>
  );
}
