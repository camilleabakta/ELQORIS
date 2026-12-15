import { useState, type FormEvent } from "react";
import { actionMessage } from "../../api/errors";
import type { AlertSource, RiskLevel, Severity } from "../../api/generated/model";
import {
  type PolicyCreateInput,
  type ResponsePolicy,
  useCreatePolicy,
  useDeletePolicy,
  useListPolicies,
  useUpdatePolicy,
} from "../../api/policies";
import { useAuth } from "../../app/auth";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { Panel } from "../../components/ui/Panel";
import { RiskMeter } from "../../components/ui/RiskMeter";
import { SeverityChip } from "../../components/ui/SeverityChip";
import { canManagePolicies } from "../../lib/roles";

const EVENT_SUGGESTIONS = [
  "ssh_brute_force",
  "c2_communication",
  "port_scan",
  "malware_detected",
  "privilege_escalation",
  "data_exfiltration",
  "dns_tunneling",
  "file_integrity_change",
  "failed_login",
];

const ACTION_SUGGESTIONS = ["block_source_ip", "isolate_host", "notify_soc", "disable_user"];

type FormState = {
  name: string;
  description: string;
  priority: number;
  match_source: "" | AlertSource;
  match_event_type: string;
  min_severity: Severity;
  action_type: string;
  shuffle_workflow_id: string;
  risk_level: RiskLevel;
  requires_approval: boolean;
  is_active: boolean;
  verification_check: string;
};

const EMPTY_FORM: FormState = {
  name: "",
  description: "",
  priority: 50,
  match_source: "",
  match_event_type: "",
  min_severity: "medium",
  action_type: "block_source_ip",
  shuffle_workflow_id: "wf-block-ip-firewall",
  risk_level: "medium",
  requires_approval: false,
  is_active: true,
  verification_check: "Vérifier l'effet de la remédiation avant clôture",
};

function formFromPolicy(p: ResponsePolicy): FormState {
  return {
    name: p.name,
    description: p.description,
    priority: p.priority,
    match_source: p.match_source ?? "",
    match_event_type: p.match_event_type ?? "",
    min_severity: p.min_severity,
    action_type: p.action_type,
    shuffle_workflow_id: p.shuffle_workflow_id,
    risk_level: p.risk_level,
    requires_approval: p.requires_approval,
    is_active: p.is_active,
    verification_check: p.verification_check,
  };
}

function toPayload(f: FormState): PolicyCreateInput {
  return {
    name: f.name.trim(),
    description: f.description.trim(),
    priority: Number(f.priority) || 100,
    match_source: f.match_source || null,
    match_event_type: f.match_event_type.trim() || null,
    min_severity: f.min_severity,
    action_type: f.action_type.trim(),
    shuffle_workflow_id: f.shuffle_workflow_id.trim(),
    risk_level: f.risk_level,
    requires_approval: f.requires_approval,
    is_active: f.is_active,
    verification_check: f.verification_check.trim() || "confirm_remediation_effect",
  };
}

export default function PoliciesPage() {
  const { role } = useAuth();
  const canManage = canManagePolicies(role);

  const query = useListPolicies();
  const createMut = useCreatePolicy();
  const updateMut = useUpdatePolicy();
  const deleteMut = useDeletePolicy();

  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const items = query.data?.data ?? [];
  const busy = createMut.isPending || updateMut.isPending || deleteMut.isPending;

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormError(undefined);
    setEditingId("new");
  };

  const openEdit = (p: ResponsePolicy) => {
    setForm(formFromPolicy(p));
    setFormError(undefined);
    setEditingId(p.id);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(undefined);
    if (form.name.trim().length < 3) {
      setFormError("Le nom de la politique doit contenir au moins 3 caractères.");
      return;
    }
    if (form.action_type.trim().length < 2 || form.shuffle_workflow_id.trim().length < 2) {
      setFormError("Le type d'action et l'identifiant du workflow Shuffle sont requis.");
      return;
    }
    if (form.priority < 1 || form.priority > 10000) {
      setFormError("La priorité doit être comprise entre 1 et 10000.");
      return;
    }

    const payload = toPayload(form);
    if (editingId === "new") {
      createMut.mutate(payload, {
        onSuccess: ({ data }) => {
          setEditingId(null);
          setNotice(`Politique « ${data.name} » créée.`);
        },
        onError: (err) => setFormError(actionMessage(err, "Impossible de créer la politique.", "Vérifiez les champs saisis.")),
      });
    } else if (editingId) {
      updateMut.mutate(
        { policyId: editingId, data: payload },
        {
          onSuccess: ({ data }) => {
            setEditingId(null);
            setNotice(`Politique « ${data.name} » mise à jour.`);
          },
          onError: (err) => setFormError(actionMessage(err, "Impossible de modifier la politique.", "Vérifiez les champs saisis.")),
        },
      );
    }
  };

  const onToggleActive = (p: ResponsePolicy) => {
    setNotice(undefined);
    updateMut.mutate(
      { policyId: p.id, data: { is_active: !p.is_active } },
      {
        onSuccess: ({ data }) => {
          setNotice(`Politique « ${data.name} » ${data.is_active ? "activée" : "désactivée"}.`);
        },
        onError: (err) => setNotice(actionMessage(err, "Impossible de changer l'état de la politique.", "Réessayez.")),
      },
    );
  };

  const onDelete = (p: ResponsePolicy) => {
    deleteMut.mutate(p.id, {
      onSuccess: () => {
        setConfirmDeleteId(null);
        if (editingId === p.id) setEditingId(null);
        setNotice(`Politique « ${p.name} » supprimée.`);
      },
      onError: (err) => setNotice(actionMessage(err, "Impossible de supprimer la politique.", "Réessayez.")),
    });
  };

  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Politiques de réponse</h1>
          <p className="mt-1 text-sm text-fg-2" aria-live="polite">
            {query.isPending ? "Chargement…" : `${items.length} politique${items.length > 1 ? "s" : ""} configurée${items.length > 1 ? "s" : ""}`}
          </p>
        </div>
        {canManage && editingId !== "new" && (
          <Button variant="primary" onClick={openCreate}>Nouvelle politique</Button>
        )}
      </div>

      {!canManage && (
        <p className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
          Lecture seule : seul un administrateur peut créer, modifier ou supprimer une politique de réponse.
        </p>
      )}
      {notice && <p role="status" className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">{notice}</p>}

      {canManage && editingId !== null && (
        <Panel title={editingId === "new" ? "Nouvelle politique de réponse" : "Modifier la politique"}>
          <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="pol-name" className="text-sm font-medium">Nom</label>
              <input
                id="pol-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ex. Isolation hôte sur activité C2"
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 text-sm hover:border-fg-2"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="pol-desc" className="text-sm font-medium">Description</label>
              <input
                id="pol-desc"
                type="text"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Quand et comment cette règle s'applique"
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 text-sm hover:border-fg-2"
              />
            </div>

            <div>
              <label htmlFor="pol-source" className="text-sm font-medium">Sonde ciblée</label>
              <select
                id="pol-source"
                value={form.match_source}
                onChange={(e) => setForm((f) => ({ ...f, match_source: e.target.value as "" | AlertSource }))}
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 text-sm hover:border-fg-2"
              >
                <option value="">Toutes les sondes</option>
                <option value="wazuh">Wazuh</option>
                <option value="suricata">Suricata</option>
              </select>
            </div>

            <div>
              <label htmlFor="pol-event" className="text-sm font-medium">Type d'événement</label>
              <input
                id="pol-event"
                type="text"
                list="policy-event-suggestions"
                value={form.match_event_type}
                onChange={(e) => setForm((f) => ({ ...f, match_event_type: e.target.value }))}
                placeholder="Vide = tous les événements"
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 font-mono text-sm hover:border-fg-2"
              />
              <datalist id="policy-event-suggestions">
                {EVENT_SUGGESTIONS.map((ev) => <option key={ev} value={ev} />)}
              </datalist>
            </div>

            <div>
              <label htmlFor="pol-sev" className="text-sm font-medium">Criticité minimale</label>
              <select
                id="pol-sev"
                value={form.min_severity}
                onChange={(e) => setForm((f) => ({ ...f, min_severity: e.target.value as Severity }))}
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 text-sm hover:border-fg-2"
              >
                <option value="info">Info</option>
                <option value="low">Faible</option>
                <option value="medium">Moyenne</option>
                <option value="high">Haute</option>
                <option value="critical">Critique</option>
              </select>
            </div>

            <div>
              <label htmlFor="pol-prio" className="text-sm font-medium">Priorité (1 = plus prioritaire)</label>
              <input
                id="pol-prio"
                type="number"
                min={1}
                max={10000}
                value={form.priority}
                onChange={(e) => setForm((f) => ({ ...f, priority: Number(e.target.value) }))}
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 font-mono text-sm hover:border-fg-2"
              />
            </div>

            <div>
              <label htmlFor="pol-action" className="text-sm font-medium">Action de remédiation</label>
              <input
                id="pol-action"
                type="text"
                required
                list="policy-action-suggestions"
                value={form.action_type}
                onChange={(e) => setForm((f) => ({ ...f, action_type: e.target.value }))}
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 font-mono text-sm hover:border-fg-2"
              />
              <datalist id="policy-action-suggestions">
                {ACTION_SUGGESTIONS.map((a) => <option key={a} value={a} />)}
              </datalist>
            </div>

            <div>
              <label htmlFor="pol-wf" className="text-sm font-medium">Workflow Shuffle (ID)</label>
              <input
                id="pol-wf"
                type="text"
                required
                value={form.shuffle_workflow_id}
                onChange={(e) => setForm((f) => ({ ...f, shuffle_workflow_id: e.target.value }))}
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 font-mono text-sm hover:border-fg-2"
              />
            </div>

            <div>
              <label htmlFor="pol-risk" className="text-sm font-medium">Niveau de risque de l'action</label>
              <select
                id="pol-risk"
                value={form.risk_level}
                onChange={(e) => setForm((f) => ({ ...f, risk_level: e.target.value as RiskLevel }))}
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 text-sm hover:border-fg-2"
              >
                <option value="low">Faible</option>
                <option value="medium">Moyen</option>
                <option value="high">Élevé (exige une approbation)</option>
              </select>
            </div>

            <div>
              <label htmlFor="pol-verify" className="text-sm font-medium">Contrôle de vérification</label>
              <input
                id="pol-verify"
                type="text"
                value={form.verification_check}
                onChange={(e) => setForm((f) => ({ ...f, verification_check: e.target.value }))}
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 text-sm hover:border-fg-2"
              />
            </div>

            <div className="flex flex-wrap gap-6 pt-1 sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                  className="h-4 w-4 rounded border-line"
                />
                Politique active
              </label>
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.requires_approval}
                  onChange={(e) => setForm((f) => ({ ...f, requires_approval: e.target.checked }))}
                  className="h-4 w-4 rounded border-line"
                />
                Exiger une approbation administrateur
              </label>
            </div>

            {formError && <p role="alert" className="text-sm font-medium sm:col-span-2">{formError}</p>}

            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" variant="primary" disabled={busy}>
                {editingId === "new" ? "Créer la politique" : "Enregistrer"}
              </Button>
              <Button disabled={busy} onClick={() => setEditingId(null)}>Annuler</Button>
            </div>
          </form>
        </Panel>
      )}

      {query.isError ? (
        <ErrorState error={query.error} what="les politiques de réponse" onRetry={() => query.refetch()} />
      ) : query.isPending ? (
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Chargement des politiques">
          {[0, 1].map((i) => <div key={i} className="skeleton h-40 rounded-lg" />)}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-line bg-panel p-8 text-center">
          <p className="font-medium">Aucune politique de réponse configurée.</p>
          <p className="mt-1 text-sm text-fg-2">Les incidents devront être résolus manuellement tant qu'aucune règle n'est active.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {items.map((p) => {
            const needsApproval = p.requires_approval || p.risk_level === "high";
            return (
              <li key={p.id} className="rounded-lg border border-line bg-panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="rounded border border-line bg-bg px-2 py-0.5 font-mono text-xs text-fg-2">
                        Priorité #{p.priority}
                      </span>
                      <span className={`rounded border px-2 py-0.5 text-xs ${p.is_active ? "border-fg font-semibold text-fg" : "border-line text-fg-2"}`}>
                        {p.is_active ? "Active" : "Inactive"}
                      </span>
                      <SeverityChip severity={p.min_severity} />
                      <RiskMeter level={p.risk_level} />
                      <span className="rounded border border-line px-2 py-0.5 text-xs text-fg-2">
                        {needsApproval ? "Approbation admin requise" : "Exécution automatique"}
                      </span>
                    </div>
                    <h2 className="mt-3 text-lg font-semibold break-words">{p.name}</h2>
                    {p.description && <p className="mt-1 text-sm text-fg-2 break-words">{p.description}</p>}
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button disabled={busy} onClick={() => onToggleActive(p)}>
                        {p.is_active ? "Désactiver" : "Activer"}
                      </Button>
                      <Button disabled={busy} onClick={() => openEdit(p)}>Modifier</Button>
                      {confirmDeleteId === p.id ? (
                        <>
                          <Button variant="primary" disabled={busy} onClick={() => onDelete(p)}>Confirmer</Button>
                          <Button disabled={busy} onClick={() => setConfirmDeleteId(null)}>Annuler</Button>
                        </>
                      ) : (
                        <Button disabled={busy} onClick={() => setConfirmDeleteId(p.id)}>Supprimer</Button>
                      )}
                    </div>
                  )}
                </div>

                <dl className="mt-4 grid gap-x-8 gap-y-2 border-t border-line pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-xs text-fg-2">Sonde</dt>
                    <dd className="mt-0.5 capitalize">{p.match_source ?? "Toutes"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-fg-2">Type d'événement</dt>
                    <dd className="mt-0.5 font-mono text-xs break-words">{p.match_event_type ?? "Tous"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-fg-2">Action &amp; Workflow Shuffle</dt>
                    <dd className="mt-0.5 font-mono text-xs break-words">{p.action_type} · {p.shuffle_workflow_id}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-fg-2">Vérification avant clôture</dt>
                    <dd className="mt-0.5 text-xs text-fg-2 break-words">{p.verification_check}</dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
