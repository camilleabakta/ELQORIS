// Technologies réellement prévues au plan de développement (pas de logos tiers : mots-symboles typographiques).
const TECH = [
  { n: "Wazuh", c: "Détection hôtes" },
  { n: "Suricata", c: "Détection réseau" },
  { n: "Shuffle", c: "Orchestration" },
  { n: "FastAPI", c: "Cœur de plateforme" },
  { n: "PostgreSQL", c: "Base de données" },
  { n: "Python", c: "Module IA" },
  { n: "React", c: "Interface" },
  { n: "TypeScript", c: "Interface" },
  { n: "OpenAPI", c: "Contrat d'API" },
  { n: "JWT", c: "Authentification" },
  { n: "Docker", c: "Déploiement" },
  { n: "MITRE ATT&CK", c: "Référentiel" },
];

// Cellules de largeur fixe, sans espace entre elles : les séparateurs verticaux restent alignés d'une rangée à l'autre.
const List = ({ hidden = false, rev = false }: { hidden?: boolean; rev?: boolean }) => (
  <ul aria-hidden={hidden || undefined} className={`flex shrink-0 ${hidden ? "motion-reduce:hidden" : ""}`}>
    {(rev ? [...TECH].reverse() : TECH).map((t) => (
      <li key={t.n} className="flex h-20 w-60 shrink-0 flex-col justify-center border-r border-line px-6">
        <span className="font-display text-lg font-semibold leading-tight">{t.n}</span>
        <span className="lp-2 mt-1 text-xs">{t.c}</span>
      </li>
    ))}
  </ul>
);

/** Bande roulante : se met en pause au survol et au focus ; défilement coupé en mouvement réduit (liste statique). */
export function TechMarquee() {
  return (
    <section aria-label="Technologies utilisées" className="marquee-wrap border-y border-line py-10">
      <div className="mx-auto mb-6 max-w-6xl px-5">
        <h2 className="font-display text-sm font-semibold text-brand">Technologies</h2>
        <p className="lp-2 mt-1 max-w-xl text-sm">Les briques open source et les standards sur lesquels repose la plateforme.</p>
      </div>
      <div className="overflow-hidden border-t border-line [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
        <div className="marquee flex w-max">
          <List />
          <List hidden />
        </div>
        <div aria-hidden className="marquee marquee-rev flex w-max border-t border-line motion-reduce:hidden">
          <List hidden rev />
          <List hidden rev />
        </div>
      </div>
    </section>
  );
}
