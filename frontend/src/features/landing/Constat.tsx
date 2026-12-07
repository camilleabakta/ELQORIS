import type { CSSProperties } from "react";
import { Reveal } from "./parts";
import { Scene3D } from "./Scene3D";

const sev = (k: string): CSSProperties => ({ background: `color-mix(in srgb, var(--sev-${k}) 18%, transparent)`, color: `var(--sev-${k}-text)`, borderColor: `var(--sev-${k})` });

const NOISE = [
  { t: "Trafic C2 sur HTTPS", s: "high" },
  { t: "Brute force SSH", s: "high" },
  { t: "Antivirus désactivé", s: "high" },
  { t: "Outil d'accès à distance", s: "critical" },
  { t: "Clé Run suspecte", s: "medium" },
  { t: "Exfiltration DNS", s: "critical" },
  { t: "PowerShell encodé", s: "high" },
  { t: "Mouvement latéral SMB", s: "critical" },
  { t: "Scan de ports", s: "low" },
  { t: "Connexion inhabituelle", s: "medium" },
];

const LEVELS = [["critical", "Critique"], ["high", "Élevée"], ["medium", "Moyenne"], ["low", "Faible"]] as const;

/** Avant / après : dix alertes séparées d'un côté, un seul incident de l'autre. Les deux colonnes partagent la même grille. */
export function Constat() {
  return (
    <>
    <Scene3D kind="converge" className="relative mt-10 hidden h-64 w-full md:block" tags={NOISE.map((n) => n.t)} tagClass="flex h-8 items-center whitespace-nowrap border-l-2 px-3 text-xs font-semibold" tagStyle={(i) => sev(NOISE[i].s)} />
    <div className="mt-6 grid gap-px bg-line lg:grid-cols-2">
      <Reveal className="bg-bg py-8 lg:pr-10">
        <div className="flex items-baseline justify-between gap-4">
          <p className="font-display text-lg font-semibold">Sans corrélation</p>
          <p className="lp-2 font-display text-5xl font-light tabular-nums">{NOISE.length}<span className="ml-2 text-base">alertes</span></p>
        </div>
        <ul className="mt-8 space-y-2">
          {LEVELS.map(([k, label]) => (
            <li key={k} className="flex h-12 items-center justify-between border-l-2 px-4 text-sm font-semibold" style={sev(k)}>
              {label}
              <span className="font-display text-lg tabular-nums">{NOISE.filter((n) => n.s === k).length}</span>
            </li>
          ))}
        </ul>
      </Reveal>
      <Reveal delay={0.1} className="flex flex-col bg-bg py-8 lg:pl-10">
        <div className="flex items-baseline justify-between gap-4">
          <p className="font-display text-lg font-semibold text-brand">Avec ELQORIS</p>
          <p className="font-display text-5xl font-light tabular-nums">1<span className="ml-2 text-base">incident</span></p>
        </div>
        <div className="cut mt-8 flex flex-1 flex-col justify-between bg-panel p-6">
          <div>
            <p className="flex flex-wrap items-center gap-3 text-lg font-semibold"><span className="px-2 py-0.5 text-xs" style={sev("critical")}>Critique</span>Balise C2 vers 198.51.100.69</p>
            <p className="lp-2 mt-3 text-sm leading-relaxed">Une seule fiche : les alertes liées, le score IA et les actions possibles.</p>
          </div>
          <dl className="mt-8 grid grid-cols-3 gap-px bg-line text-center">
            {[["Alertes liées", "regroupées"], ["Score IA", "expliqué"], ["Action", "à approuver"]].map(([k, v]) => (
              <div key={k} className="bg-bg px-2 py-4"><dt className="lp-2 text-xs">{k}</dt><dd className="mt-1 font-display text-sm font-semibold">{v}</dd></div>
            ))}
          </dl>
        </div>
      </Reveal>
    </div>
    </>
  );
}
