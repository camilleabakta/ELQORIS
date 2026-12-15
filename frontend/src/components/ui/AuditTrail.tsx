import type { AuditEntry } from "../../api/generated/model";
import { fmtDateTime } from "../../lib/format";

const g = { width: 12, height: 12, viewBox: "0 0 12 12", "aria-hidden": true } as const;
const RESULT = {
  success: { label: "Réussi", glyph: <svg {...g}><path d="M2 6.500l2.600 2.600L10 3.500" fill="none" stroke="var(--sev-resolved)" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" /></svg> },
  failure: { label: "Échec", glyph: <svg {...g}><path d="M2.500 2.500l7 7M9.500 2.500l-7 7" fill="none" stroke="var(--sev-critical)" strokeWidth="1.800" strokeLinecap="round" /></svg> },
  pending: { label: "En attente", glyph: <svg {...g}><rect x="2.500" y="2" width="2.500" height="8" rx=".5" fill="currentColor" /><rect x="7" y="2" width="2.500" height="8" rx=".5" fill="currentColor" /></svg> },
} as const;

// qui, quoi, quand, résultat : le résultat porte un libellé et un glyphe, pas seulement une couleur.
export function AuditTrail({ entries }: { entries: AuditEntry[] }) {
  return (
    <ul className="divide-y divide-line">
      {entries.map((e) => {
        const r = RESULT[e.result];
        return (
          <li key={e.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="text-sm [overflow-wrap:anywhere]">{e.action}</p>
              <p className="mt-0.5 text-xs text-fg-2">
                {e.actor} · <time dateTime={e.timestamp} className="font-mono">{fmtDateTime.format(new Date(e.timestamp))}</time>
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-fg-2">{r.glyph}{r.label}</span>
          </li>
        );
      })}
    </ul>
  );
}
