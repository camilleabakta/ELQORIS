import { useState } from "react";
import { Link } from "react-router-dom";
import type { IncidentActionType, IncidentDetail } from "../../../api/generated/model";
import { Button } from "../../../components/ui/Button";

// Ordre d'affichage seulement : ce qui est actif vient de `allowed_actions` (l'API), jamais d'une règle côté front.
const ACTIONS: { key: IncidentActionType; label: string }[] = [
  { key: "qualify", label: "Qualifier" },
  { key: "assign", label: "Assigner" },
  { key: "launch_response", label: "Lancer une réponse" },
  { key: "resolve", label: "Résoudre" },
  { key: "close", label: "Clôturer" },
];

type Props = {
  incident: IncidentDetail;
  busy: boolean;
  error?: string;
  onAct: (action: IncidentActionType, assignee?: string) => void;
};

export function ActionBar({ incident, busy, error, onAct }: Props) {
  const [assigning, setAssigning] = useState(false);
  const [assignee, setAssignee] = useState(incident.assignee ?? incident.assignable_to[0] ?? "");
  const allowed = new Map(incident.allowed_actions.map((a) => [a.action, a]));
  const primary = incident.allowed_actions[0]?.action; // une seule action primaire : la première proposée par l'API
  const needsApproval = incident.allowed_actions.some((a) => a.requires_approval);

  return (
    <section aria-label="Actions sur l'incident" className="rounded-lg border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center gap-2">
        {ACTIONS.map(({ key, label }) => (
          <Button
            key={key}
            variant={key === primary ? "primary" : "ghost"}
            disabled={!allowed.has(key) || busy}
            onClick={() => (key === "assign" ? setAssigning((v) => !v) : onAct(key))}
            aria-expanded={key === "assign" ? assigning : undefined}
          >
            {label}
          </Button>
        ))}
      </div>

      {assigning && allowed.has("assign") && (
        <form
          className="mt-3 flex flex-wrap items-end gap-3 border-t border-line pt-3"
          onSubmit={(e) => { e.preventDefault(); onAct("assign", assignee); setAssigning(false); }}
        >
          <div className="flex flex-col gap-1">
            <label htmlFor="assignee" className="text-xs text-fg-2">Affecter à</label>
            <select id="assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)} className="h-9 rounded-md border border-line bg-panel px-3 text-sm">
              {incident.assignable_to.map((u) => <option key={u}>{u}</option>)}
            </select>
          </div>
          <Button type="submit" variant="primary" disabled={busy || !assignee}>Confirmer l'affectation</Button>
          <Button onClick={() => setAssigning(false)}>Annuler</Button>
        </form>
      )}

      <div className="mt-3 text-sm text-fg-2" aria-live="polite">
        {incident.status === "pending_approval" ? (
          <p>
            Une réponse attend une approbation. Elle se traite dans <Link to="/approvals" className="underline hover:text-fg">Approbations</Link>.
          </p>
        ) : incident.allowed_actions.length === 0 ? (
          <p>Aucune action disponible pour ce statut.</p>
        ) : needsApproval ? (
          <p>Lancer une réponse demandera une approbation avant son exécution.</p>
        ) : null}
        {busy && <p>Envoi de l'action…</p>}
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-medium">{error}</p>}
    </section>
  );
}
