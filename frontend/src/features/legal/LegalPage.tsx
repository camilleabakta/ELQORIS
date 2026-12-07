import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../../components/layout/Logo";

// Les champs entre crochets sont à compléter par l'éditeur : aucune information juridique n'est inventée ici.
const TODO = (s: string) => <span className="border-b border-accent">[{s}]</span>;

const SECTIONS: { id: string; title: string; body: ReactNode }[] = [
  {
    id: "editeur",
    title: "Éditeur du site",
    body: (
      <ul className="space-y-1">
        <li>Raison sociale : {TODO("à compléter")}</li>
        <li>Forme juridique et capital : {TODO("à compléter")}</li>
        <li>Siège social : {TODO("adresse")}</li>
        <li>Immatriculation (RCS / SIRET) : {TODO("à compléter")}</li>
        <li>Directeur de la publication : {TODO("nom")}</li>
        <li>Contact : {TODO("adresse e-mail")}</li>
      </ul>
    ),
  },
  { id: "hebergeur", title: "Hébergement", body: <p>Hébergeur : {TODO("nom, adresse et téléphone de l'hébergeur")}</p> },
  {
    id: "donnees",
    title: "Données personnelles",
    body: (
      <>
        <p>Le site vitrine ne dépose aucun cookie publicitaire ni de mesure d'audience. Il garde dans le navigateur, le temps de la session, un seul indicateur technique : l'introduction animée a déjà été lue.</p>
        <p className="mt-3">La connexion à la plateforme utilise une session technique nécessaire au fonctionnement du service. Les comptes de la version de démonstration sont fictifs et ne contiennent aucune donnée réelle.</p>
        <p className="mt-3">Responsable de traitement : {TODO("à compléter")}. Conformément au RGPD, vous pouvez exercer vos droits d'accès, de rectification et d'effacement en écrivant à {TODO("adresse e-mail")}.</p>
      </>
    ),
  },
  { id: "propriete", title: "Propriété intellectuelle", body: <p>Les marques, logos, textes et visuels du site sont la propriété de l'éditeur. Les captures de l'application présentent des données de démonstration. Wazuh, Suricata, Shuffle et les autres technologies citées appartiennent à leurs propriétaires respectifs.</p> },
];

export default function LegalPage() {
  return (
    <div data-theme="dark" className="lp-root min-h-screen bg-bg text-fg">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-5">
          <Link to="/" aria-label="ELQORIS, accueil"><Logo lockup /></Link>
          <Link to="/" className="inline-flex min-h-11 items-center font-display text-sm font-semibold hover:text-brand">← Retour au site</Link>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-5 py-20">
        <p className="flex items-center gap-3 font-display text-xs font-semibold text-brand"><span aria-hidden className="text-accent">/</span>Informations légales</p>
        <h1 className="mt-5 font-display text-[clamp(2rem,5vw,3.5rem)] font-light uppercase leading-[1.05]">Mentions légales</h1>
        <p className="lp-2 mt-4 text-sm">Dernière mise à jour : décembre 2026</p>
        <div className="mt-14 divide-y divide-line border-y border-line">
          {SECTIONS.map((s, i) => (
            <section key={s.id} aria-labelledby={s.id} className="grid gap-4 py-8 md:grid-cols-[14rem_1fr]">
              <h2 id={s.id} className="flex items-baseline gap-3 font-display text-lg font-semibold"><span aria-hidden className="font-mono text-xs font-normal text-fg-2">0{i + 1}</span>{s.title}</h2>
              <div className="lp-2 leading-relaxed">{s.body}</div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
