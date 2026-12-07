import { MARK } from "../../components/layout/Logo";
import type { Alert, AuditEntry, IncidentDetail } from "../../api/generated/model";
import { BandGlyph, bandLabel } from "../../components/ui/AnomalyScore";
import { SeverityGlyph, severityLabel } from "../../components/ui/SeverityChip";
import { statusLabel } from "../../components/ui/StatusBadge";
import { fmtLong, fmtStamp } from "../../lib/format";

export type ReportData = {
  incident: IncidentDetail;
  alerts: Alert[];
  audit: AuditEntry[];
  generatedAt: Date;
  generatedBy: string;
};

const SOURCE = { wazuh: "Wazuh", suricata: "Suricata" } as const;
const KIND = { alert: "Alerte", system: "Système", analyst: "Analyste" } as const;
const RESULT = { success: "Réussi", failure: "Échec", pending: "En attente" } as const;
const stamp = (iso: string) => fmtStamp.format(new Date(iso));

function Sev({ severity }: { severity: Alert["severity"] }) {
  return <span className="report-mark"><SeverityGlyph severity={severity} />{severityLabel(severity)}</span>;
}

// Composant PUR (aucun hook, aucun lien, aucune API) : rendu tel quel à l'écran ET converti en HTML pour l'export.
export function ReportDocument({ incident: i, alerts, audit, generatedAt, generatedBy }: ReportData) {
  const actions = i.timeline.filter((e) => e.kind === "analyst");
  const footer = `Généré le ${fmtLong.format(generatedAt)} par ${generatedBy}`;
  const nAlerts = alerts.length;

  return (
    <article className="report" lang="fr">
      <div className="report-running report-running--head" aria-hidden="true"><span>ELQORIS · Rapport d'incident {i.id}</span><span>{i.title}</span></div>
      <div className="report-running report-running--foot" aria-hidden="true"><span>{footer}</span><span>Document confidentiel</span></div>

      <header>
        <div className="report-brand">
          <span className="report-logo">
            <svg width="30" height="26" viewBox={MARK.viewBox} role="img" aria-label="ELQORIS">
              {MARK.shapes.map((m) => <path key={m.d} d={m.d} fill={m.fill} stroke="var(--text)" strokeWidth="0.6" />)}
            </svg>
            ELQORIS
          </span>
          <span className="report-kind">Rapport d'incident</span>
        </div>
        <h1>{i.title}</h1>
        <p className="report-id">{i.id}</p>
        <dl className="report-meta">
          <div><dt>Criticité</dt><dd><Sev severity={i.severity} /></dd></div>
          <div><dt>Statut</dt><dd>{statusLabel(i.status)}</dd></div>
          <div><dt>Détecté le</dt><dd>{stamp(i.created_at)}</dd></div>
          <div><dt>Affecté à</dt><dd>{i.assignee ?? "Non affecté"}</dd></div>
          <div><dt>Source</dt><dd>{SOURCE[i.source]}</dd></div>
          <div><dt>Ressource</dt><dd className="mono">{i.resource}</dd></div>
          <div><dt>Score d'anomalie IA</dt><dd><span className="report-mark">{i.anomaly_score}/100 <BandGlyph band={i.anomaly_band} />anomalie {bandLabel[i.anomaly_band]}</span></dd></div>
          {i.mitre_techniques?.length ? <div><dt>Techniques MITRE ATT&amp;CK</dt><dd className="mono">{i.mitre_techniques.join(", ")}</dd></div> : null}
        </dl>
      </header>

      <section aria-labelledby="r-synthese">
        <h2 id="r-synthese">Synthèse</h2>
        <p>
          L'incident {i.id}, « {i.title} », a été détecté le {stamp(i.created_at)} par {SOURCE[i.source]}. Il concerne la ressource {i.resource}
          {" "}et regroupe {nAlerts} alerte{nAlerts > 1 ? "s" : ""} liée{nAlerts > 1 ? "s" : ""}.
        </p>
        <p>
          Criticité : {severityLabel(i.severity).toLowerCase()}. Statut : {statusLabel(i.status).toLowerCase()}. {i.assignee ? `Affecté à ${i.assignee}.` : "Non affecté."}
          {" "}Score d'anomalie IA : {i.anomaly_score} sur 100, anomalie {bandLabel[i.anomaly_band]}.
        </p>
        {i.status === "pending_approval" && <p>Au moment de la génération de ce rapport, une réponse est en attente d'approbation.</p>}
      </section>

      <section aria-labelledby="r-score">
        <h2 id="r-score">Score d'anomalie IA</h2>
        <div className="report-score">
          <strong>{i.anomaly_score}<span className="report-muted" style={{ fontSize: 16 }}>/100</span></strong>
          <span className="report-mark"><BandGlyph band={i.anomaly_band} />Anomalie {bandLabel[i.anomaly_band]}</span>
        </div>
        <p><strong>Pourquoi ce score.</strong> {i.anomaly_explanation}</p>
        <table aria-labelledby="r-score">
          <thead><tr><th scope="col">Facteur</th><th scope="col" className="num">Poids dans le score</th></tr></thead>
          <tbody>{i.anomaly_factors.map((f) => <tr key={f.label}><td>{f.label}</td><td className="num mono">{f.contribution} %</td></tr>)}</tbody>
        </table>
      </section>

      <section aria-labelledby="r-alertes">
        <h2 id="r-alertes">Alertes liées ({nAlerts})</h2>
        {nAlerts === 0 ? <p className="report-muted">Aucune alerte liée.</p> : (
          <table aria-labelledby="r-alertes">
            <thead><tr><th scope="col">Heure</th><th scope="col">Source</th><th scope="col">Type d'événement</th><th scope="col">Criticité</th><th scope="col" className="num">Score IA</th><th scope="col">Ressource</th></tr></thead>
            <tbody>
              {alerts.map((a) => (
                <tr key={a.id}>
                  <td className="mono">{stamp(a.timestamp)}</td><td>{SOURCE[a.source]}</td><td>{a.event_type}</td>
                  <td><Sev severity={a.severity} /></td>
                  <td className="num mono">{a.anomaly_score} ({bandLabel[a.anomaly_band]})</td>
                  <td className="mono">{a.resource}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section aria-labelledby="r-chrono">
        <h2 id="r-chrono">Chronologie</h2>
        <ol className="report-timeline">
          {i.timeline.map((e) => (
            <li key={e.id} className={e.kind === "alert" ? "" : "is-action"}>
              <time dateTime={e.timestamp}>{stamp(e.timestamp)}</time>
              <div><strong>{KIND[e.kind]}.</strong> {e.title}{e.actor ? ` (${e.actor})` : ""}</div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="r-actions">
        <h2 id="r-actions">Actions de réponse et décisions</h2>
        {actions.length === 0 ? <p className="report-muted">Aucune action humaine enregistrée pour l'instant.</p> : (
          <table aria-labelledby="r-actions">
            <thead><tr><th scope="col">Date</th><th scope="col">Acteur</th><th scope="col">Action ou décision (avec justification)</th></tr></thead>
            <tbody>{actions.map((e) => <tr key={e.id}><td className="mono">{stamp(e.timestamp)}</td><td>{e.actor ?? "—"}</td><td>{e.title}</td></tr>)}</tbody>
          </table>
        )}
      </section>

      <section aria-labelledby="r-audit">
        <h2 id="r-audit">Journal d'audit</h2>
        {audit.length === 0 ? <p className="report-muted">Aucune entrée.</p> : (
          <table aria-labelledby="r-audit">
            <thead><tr><th scope="col">Quand</th><th scope="col">Qui</th><th scope="col">Quoi</th><th scope="col">Résultat</th></tr></thead>
            <tbody>{audit.map((a) => <tr key={a.id}><td className="mono">{stamp(a.timestamp)}</td><td>{a.actor}</td><td>{a.action}</td><td>{RESULT[a.result]}</td></tr>)}</tbody>
          </table>
        )}
      </section>

      <p className="report-muted" style={{ marginTop: 28, fontSize: 12 }}>{footer}</p>
    </article>
  );
}
