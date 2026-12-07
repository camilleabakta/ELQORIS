import type { ReactNode } from "react";
import type { IncidentStatus } from "../../api/generated/model";

const g = { width: 12, height: 12, viewBox: "0 0 12 12", "aria-hidden": true } as const;

// Chaque statut a un libellé et un glyphe propre. « En attente d'approbation » est mis en avant : action humaine requise.
const META: Record<IncidentStatus, { label: string; glyph: ReactNode; strong?: boolean }> = {
  new: { label: "Nouveau", glyph: <svg {...g}><circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" strokeWidth="1.500" /></svg> },
  qualified: { label: "Qualifié", glyph: <svg {...g}><circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" strokeWidth="1.500" /><path d="M6 2a4 4 0 010 8z" fill="currentColor" /></svg> },
  pending_approval: { label: "En attente d'approbation", strong: true, glyph: <svg {...g}><rect x="2.500" y="2" width="2.500" height="8" rx=".5" fill="currentColor" /><rect x="7" y="2" width="2.500" height="8" rx=".5" fill="currentColor" /></svg> },
  in_progress: { label: "En cours", glyph: <svg {...g}><path d="M3 2l6.500 4L3 10z" fill="currentColor" /></svg> },
  resolved: { label: "Résolu", glyph: <svg {...g}><path d="M2 6.500l2.600 2.600L10 3.500" fill="none" stroke="var(--sev-resolved)" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" /></svg> },
  closed: { label: "Clos", glyph: <svg {...g}><circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" strokeWidth="1.500" /><path d="M3.500 8.500l5-5" stroke="currentColor" strokeWidth="1.500" /></svg> },
};

export const statusLabel = (s: IncidentStatus) => META[s].label;

export function StatusBadge({ status }: { status: IncidentStatus }) {
  const { label, glyph, strong } = META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-2 py-0.5 text-xs ${
        strong ? "border-fg font-semibold text-fg" : "border-line text-fg-2"
      }`}
    >
      {glyph}
      {label}
    </span>
  );
}
