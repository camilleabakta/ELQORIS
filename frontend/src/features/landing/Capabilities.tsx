import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { dur, easeOut } from "../../lib/motion";
import approvals from "../../assets/landing/approvals.png";
import investigation from "../../assets/landing/investigation.png";
import { PictoAnalyse, PictoDetect, PictoOrchestrate, PictoRespond } from "./Illustrations";
import { Crop } from "./parts";

const CAPS = [
  { icon: <PictoDetect />, title: "Détection", line: "Wazuh et Suricata, une seule file", text: "Wazuh et Suricata remontent les alertes hôtes et réseau vers une file unique, au même format.", tags: ["Wazuh", "Suricata", "Alertes normalisées"], crop: { src: investigation, x: 272, y: 470, w: 756, h: 330, alt: "Alertes liées à un incident, issues de Wazuh et Suricata" } },
  { icon: <PictoAnalyse />, title: "Analyse", line: "Corrélation et score d'anomalie IA", text: "Les alertes sont corrélées en incidents et reçoivent un score d'anomalie par IA, avec les facteurs qui l'expliquent.", tags: ["Corrélation", "Score sur 100", "Facteurs pondérés"], crop: { src: investigation, x: 1048, y: 428, w: 360, h: 472, alt: "Score d'anomalie IA d'un incident, avec l'explication et les facteurs pondérés" } },
  { icon: <PictoOrchestrate />, title: "Orchestration", line: "Les playbooks Shuffle font le travail", text: "Les playbooks Shuffle enchaînent enrichissements et actions, sans ressaisie.", tags: ["Shuffle", "Playbooks"], crop: { src: investigation, x: 272, y: 128, w: 1136, h: 280, alt: "En-tête d'un incident et actions disponibles : qualifier, assigner, lancer une réponse, résoudre, clôturer" } },
  { icon: <PictoRespond />, title: "Réponse", line: "Approbation et audit, à chaque action", text: "Chaque action sensible attend une approbation justifiée, puis laisse une trace d'audit.", tags: ["Approbation", "Justification", "Audit"], crop: { src: approvals, x: 290, y: 164, w: 1100, h: 290, alt: "Demande d'approbation : action, incident lié, score IA et justification obligatoire" } },
];

/** Quatre lignes d'une même grille (icône | numéro | titre | résumé | signe), séparées par des filets ; une seule ouverte à la fois. */
export function Capabilities() {
  const [open, setOpen] = useState(0);
  const reduce = useReducedMotion();
  return (
    <ul data-theme="dark" className="divide-y divide-line border border-line bg-bg text-fg">
      {CAPS.map((c, i) => {
        const on = open === i;
        return (
          <li key={c.title} className={`border-l-4 transition-colors duration-base ease-out ${on ? "border-accent" : "border-transparent"}`}>
            <h3>
              <button
                type="button"
                aria-expanded={on}
                aria-controls={`cap-${i}`}
                onClick={() => setOpen(on ? -1 : i)}
                className="grid min-h-24 w-full cursor-pointer grid-cols-[5rem_3rem_1fr_1.5rem] items-center text-left transition-colors duration-base ease-out hover:bg-panel focus-visible:[outline-offset:-4px] md:grid-cols-[5rem_3rem_13rem_1fr_1.5rem]"
              >
                <span aria-hidden className={`flex h-24 items-center justify-center border-r border-line transition-colors duration-base ease-out ${on ? "bg-brand text-on-brand" : "text-fg-2"}`}>{c.icon}</span>
                <span className="pl-5 font-mono text-xs text-fg-2">0{i + 1}</span>
                <span className="font-display text-2xl font-semibold">{c.title}</span>
                <span className="lp-2 hidden text-sm md:block">{c.line}</span>
                <svg aria-hidden width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="2" className="justify-self-center">{on ? <path d="M2 7h10" /> : <path d="M2 7h10M7 2v10" />}</svg>
              </button>
            </h3>
            <AnimatePresence initial={false}>
              {on && (
                <motion.div id={`cap-${i}`} role="region" aria-label={c.title} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: reduce ? 0 : dur.slow * 1.5, ease: easeOut }} className="overflow-hidden">
                  <div className="grid gap-8 border-t border-line py-8 pl-5 pr-6 md:grid-cols-[0.8fr_1.2fr] md:items-center md:pl-[8rem]">
                    <div>
                      <p className="lp-2 text-lg leading-relaxed">{c.text}</p>
                      <ul className="mt-5 flex flex-wrap gap-2">{c.tags.map((t) => <li key={t} className="border border-line px-3 py-1.5 font-mono text-xs">{t}</li>)}</ul>
                    </div>
                    <figure>
                      <Crop {...c.crop} className="cut-sm max-h-72" />
                      <figcaption className="lp-2 mt-3 flex items-center gap-2 text-xs"><span aria-hidden className="h-1.5 w-1.5 shrink-0 bg-accent" />Capture de l'application, données de démonstration</figcaption>
                    </figure>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ul>
  );
}
