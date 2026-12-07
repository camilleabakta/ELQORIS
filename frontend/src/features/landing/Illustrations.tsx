import type React from "react";
// Illustrations géométriques des 3 différenciateurs : dessinées en SVG, couleurs = tokens uniquement.
const wrap = "h-28 w-full";

/** IA lisible : un score et les facteurs pondérés qui l'expliquent. */
export function IllusScore() {
  const bars = [168, 132, 96, 60];
  return (
    <svg aria-hidden viewBox="0 0 240 112" className={wrap}>
      <rect x="0" y="0" width="64" height="112" className="fill-panel" />
      <rect x="0" y="0" width="64" height="3" className="fill-accent" />
      <text x="32" y="64" textAnchor="middle" className="fill-fg font-display text-[34px] font-light">87</text>
      <text x="32" y="86" textAnchor="middle" className="fill-fg-2 font-mono text-[9px]">/ 100</text>
      {bars.map((w, i) => (
        <g key={w}>
          <rect x="80" y={10 + i * 26} width="160" height="14" className="fill-panel" />
          <rect x="80" y={10 + i * 26} width={w * 0.95} height="14" className={i === 0 ? "fill-accent" : "fill-brand"} opacity={i === 0 ? 1 : 0.85 - i * 0.15} />
        </g>
      ))}
    </svg>
  );
}

/** Cloud & on-premise : une baie serveur, un lien, un nuage de nœuds. */
export function IllusHosting() {
  return (
    <svg aria-hidden viewBox="0 0 240 112" className={wrap}>
      <rect x="8" y="8" width="72" height="96" className="fill-panel" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x="16" y={16 + i * 22} width="56" height="16" className="fill-bg" />
          <rect x="22" y={21 + i * 22} width="6" height="6" className={i === 1 ? "fill-accent" : "fill-brand"} />
          <rect x="36" y={23 + i * 22} width="28" height="2" className="fill-line" />
        </g>
      ))}
      <path d="M80 56h56" className="stroke-brand" strokeWidth="2" strokeDasharray="4 4" fill="none" />
      <rect x="136" y="50" width="12" height="12" className="fill-accent" />
      <path d="M148 56h20" className="stroke-brand" strokeWidth="2" fill="none" />
      <path d="M172 78a16 16 0 0 1 2-31 22 22 0 0 1 42 6 14 14 0 0 1-2 25z" className="fill-panel stroke-brand" strokeWidth="2" strokeLinejoin="round" />
      <rect x="186" y="58" width="8" height="8" className="fill-brand" />
      <rect x="202" y="64" width="8" height="8" className="fill-accent" />
    </svg>
  );
}

/** Audit : un journal horizontal d'événements, le dernier approuvé. */
export function IllusAudit() {
  const rows = [["w-24", "w-14"], ["w-20", "w-10"], ["w-28", "w-12"], ["w-16", "w-14"]];
  return (
    <svg aria-hidden viewBox="0 0 240 112" className={wrap}>
      <path d="M20 8v96" className="stroke-line" strokeWidth="2" fill="none" />
      {rows.map((_, i) => {
        const y = 10 + i * 26, last = i === 3;
        return (
          <g key={i}>
            <rect x="12" y={y + 4} width="16" height="16" className={last ? "fill-brand" : "fill-panel stroke-line"} strokeWidth="2" />
            {last && <path d={`M16 ${y + 12}l4 4 7-8`} className="stroke-on-brand" strokeWidth="2.5" fill="none" />}
            <rect x="40" y={y} width="200" height="24" className="fill-panel" />
            <rect x="48" y={y + 6} width={[96, 80, 112, 64][i]} height="4" className="fill-fg" opacity="0.85" />
            <rect x="48" y={y + 14} width={[56, 40, 48, 56][i]} height="3" className="fill-fg-2" opacity="0.7" />
            <rect x="212" y={y + 8} width="20" height="8" className={last ? "fill-brand" : "fill-line"} />
          </g>
        );
      })}
    </svg>
  );
}

/* Pictogrammes de la liste « Fonctionnement » : 40 px, trait currentColor + un seul repère corail. */
const Picto = ({ children }: { children: React.ReactNode }) => (
  <svg aria-hidden width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">{children}</svg>
);
const dot = "fill-accent stroke-none";

/** Détection : plusieurs sources convergent vers une seule file. */
export const PictoDetect = () => (
  <Picto><path d="M4 9h12l6 11M4 20h18M4 31h12l6-11" /><rect x="22" y="14" width="14" height="12" /><rect x="27" y="18" width="4" height="4" className={dot} /></Picto>
);
/** Analyse : barres de facteurs et score. */
export const PictoAnalyse = () => (
  <Picto><path d="M4 34V6M4 34h32" /><path d="M10 28h12M10 21h20M10 14h8" /><rect x="26" y="10" width="8" height="8" className={dot} /></Picto>
);
/** Orchestration : trois étapes enchaînées. */
export const PictoOrchestrate = () => (
  <Picto><rect x="3" y="4" width="10" height="10" /><rect x="27" y="14" width="10" height="10" /><rect x="3" y="26" width="10" height="10" /><path d="M13 9h9v10h5M13 31h9V19" /><rect x="29" y="16" width="6" height="6" className={dot} /></Picto>
);
/** Réponse : une demande validée, tamponnée. */
export const PictoRespond = () => (
  <Picto><path d="M7 4h20l6 6v26H7z" /><path d="M13 14h10M13 20h14" /><path d="M13 29l4 4 9-9" /><rect x="27" y="4" width="6" height="6" className={dot} /></Picto>
);
