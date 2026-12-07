import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import { useState } from "react";
import { Link } from "react-router-dom";
import { actionMessage, errorKind } from "../../api/errors";
import { getListApprovalsQueryKey, useDecideApproval, useListApprovals } from "../../api/generated/approvals/approvals";
import { getGetIncidentQueryKey, getListIncidentAuditQueryKey, getListIncidentsQueryKey } from "../../api/generated/incidents/incidents";
import type { ApprovalDecision, ApprovalRequest } from "../../api/generated/model";
import { useAuth } from "../../app/auth";
import { ApprovalCard } from "../../components/ui/ApprovalCard";
import { ErrorState } from "../../components/ui/ErrorState";
import { statusLabel } from "../../components/ui/StatusBadge";
import { dur, easeOut } from "../../lib/motion";
import { canDecideApprovals } from "../../lib/roles";

const list: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const item: Variants = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: dur.base, ease: easeOut } },
  exit: { opacity: 0, scale: 0.98, transition: { duration: dur.base, ease: easeOut } },
};

export default function ApprovalsPage() {
  const { role } = useAuth();
  const canDecide = canDecideApprovals(role);
  const qc = useQueryClient();
  const query = useListApprovals();
  const decide = useDecideApproval();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string>();
  const [pendingId, setPendingId] = useState<string>();

  const items = query.data?.data;

  const onDecide = (a: ApprovalRequest, decision: ApprovalDecision, justification: string) => {
    setErrors(({ [a.id]: _, ...rest }) => rest);
    setPendingId(a.id);
    decide.mutate(
      { approvalId: a.id, data: { decision, justification } },
      {
        onSuccess: ({ data }) => {
          // la demande quitte la file tout de suite ; le statut de l'incident est celui renvoyé par l'API
          qc.setQueryData(getListApprovalsQueryKey(), (old: { data: ApprovalRequest[] } | undefined) => old && { ...old, data: old.data.filter((x) => x.id !== a.id) });
          qc.invalidateQueries({ queryKey: getListApprovalsQueryKey() });
          qc.invalidateQueries({ queryKey: getListIncidentsQueryKey() });
          qc.invalidateQueries({ queryKey: getGetIncidentQueryKey(a.incident_id) });
          qc.invalidateQueries({ queryKey: getListIncidentAuditQueryKey(a.incident_id) });
          setNotice(`Demande « ${a.action} » ${data.approval.status === "approved" ? "approuvée" : "refusée"}. L'incident ${data.incident.id} est maintenant « ${statusLabel(data.incident.status)} ».`);
        },
        onError: (e) => {
          setErrors((m) => ({ ...m, [a.id]: actionMessage(e, "La décision n'a pas été enregistrée.", "La file est à jour.") }));
          if (errorKind(e) === "conflict") qc.invalidateQueries({ queryKey: getListApprovalsQueryKey() });
        },
        onSettled: () => setPendingId(undefined),
      },
    );
  };

  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">Approbations</h1>
        <p className="mt-1 text-sm text-fg-2" aria-live="polite">
          {query.isPending ? "Chargement…" : `${items?.length ?? 0} demande${(items?.length ?? 0) > 1 ? "s" : ""} en attente`}
        </p>
      </div>

      {!canDecide && (
        <p className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
          Lecture seule : seul un administrateur peut approuver ou refuser une action sensible.
        </p>
      )}
      {notice && <p role="status" className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">{notice}</p>}

      {query.isError ? (
        <ErrorState error={query.error} what="les demandes d'approbation" onRetry={() => query.refetch()} />
      ) : query.isPending ? (
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Chargement des demandes">
          {[0, 1, 2].map((i) => <div key={i} className="skeleton h-48 rounded-lg" />)}
        </div>
      ) : items?.length === 0 ? (
        <div className="rounded-lg border border-line bg-panel p-8 text-center">
          <p className="font-medium">Aucune action en attente d'approbation.</p>
          <p className="mt-1 text-sm text-fg-2">Les actions sensibles lancées depuis un incident apparaîtront ici.</p>
          <Link to="/incidents" className="mt-4 inline-flex min-h-9 items-center rounded-md bg-brand px-3 text-sm font-semibold text-on-brand">Voir les incidents</Link>
        </div>
      ) : (
        <motion.ul variants={list} initial="hidden" animate="show" className="flex flex-col gap-4">
          <AnimatePresence initial={false} mode="popLayout">
            {items?.map((a) => (
              <motion.li key={a.id} layout variants={item} exit="exit">
                <ApprovalCard
                  approval={a}
                  canDecide={canDecide}
                  busy={pendingId === a.id}
                  error={errors[a.id]}
                  onDecide={(d, j) => onDecide(a, d, j)}
                />
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>
      )}
    </div>
  );
}
