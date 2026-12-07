import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../app/auth";
import { Logo } from "../../components/layout/Logo";
import { dur, easeOut } from "../../lib/motion";
import approvals from "../../assets/landing/approvals.png";
import dashboard from "../../assets/landing/dashboard.png";
import incidents from "../../assets/landing/incidents.png";
import investigation from "../../assets/landing/investigation.png";
import { Capabilities } from "./Capabilities";
import { Constat } from "./Constat";
import { HeroObject } from "./HeroObject";
import { Intro, shouldPlayIntro } from "./Intro";
import { Arrow, btn, Eyebrow, Heading, Line, Reveal, Screen, Slash } from "./parts";
import { IllusAudit, IllusHosting, IllusScore } from "./Illustrations";
import { TechMarquee } from "./TechMarquee";
import { Cursor } from "./Cursor";
import { Scene3D } from "./Scene3D";
import { StepsRing } from "./StepsRing";
import { Tilt } from "./Tilt";
import { Typed } from "./Typed";

const TITLE = "ELQORIS — Plateforme SOC centralisée";
const DESCRIPTION = "ELQORIS centralise détection, analyse, orchestration et réponse aux incidents de sécurité, en Cloud ou on-premise, avec approbation et audit complets.";

const NAV = [
  { href: "#produit", label: "Produit" },
  { href: "#fonctionnement", label: "Comment ça marche" },
  { href: "#apercu", label: "Aperçu" },
];

const STEPS = [
  { title: "Sources", tag: "Wazuh · Suricata", text: "Les alertes hôtes et réseau arrivent dans une file unique." },
  { title: "Corrélation", tag: "Incidents", text: "Les alertes liées forment un seul incident." },
  { title: "Score IA", tag: "Anomalie", text: "Un score classe l'incident, facteurs à l'appui." },
  { title: "Décision", tag: "Approbation", text: "Un analyste habilité approuve ou rejette l'action." },
  { title: "Réponse", tag: "Shuffle", text: "Le playbook s'exécute et l'audit est conservé." },
];

const SHOTS = [
  { id: "dashboard", label: "Tableau de bord", src: dashboard, alt: "Tableau de bord ELQORIS : incidents ouverts, criticité, délai de résolution et score IA moyen", text: "Incidents ouverts, critiques, approbations en attente, délai de résolution et score IA moyen, sur 7, 14 ou 30 jours." },
  { id: "incidents", label: "Incidents", src: incidents, alt: "Liste des incidents ELQORIS avec criticité, statut et score IA", text: "Une liste filtrable par criticité et par statut, avec le score IA et la source de chaque incident." },
  { id: "investigation", label: "Investigation", src: investigation, alt: "Détail d'un incident ELQORIS : alertes liées, score d'anomalie IA et actions de réponse", text: "Alertes liées, score d'anomalie expliqué par ses facteurs, techniques MITRE ATT&CK et actions de réponse." },
  { id: "approbations", label: "Approbations", src: approvals, alt: "File d'approbation ELQORIS : demandes d'action avec justification obligatoire", text: "Chaque action sensible attend une justification et la décision d'un analyste habilité." },
];

const DIFFS = [
  { icon: <IllusScore />, title: "IA d'anomalie lisible", text: "Un score accompagné des facteurs qui l'expliquent : vous priorisez sans deviner.", tags: ["Score sur 100", "Facteurs pondérés"] },
  { icon: <IllusHosting />, title: "Cloud & on-premise", text: "Hébergez ELQORIS là où vos données doivent rester : dans le Cloud ou sur votre propre infrastructure.", tags: ["Cloud", "On-premise", "Souveraineté"] },
  { icon: <IllusAudit />, title: "Audit complet", text: "Qui a décidé quoi, et quand : chaque approbation et chaque action est journalisée.", tags: ["Approbation", "Journal", "Export du rapport"] },
];

/* ——— navigation : logo | burger à deux traits | bouton ; menu plein écran ——— */
function Menu({ onClose, to }: { onClose: () => void; to: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    document.body.style.overflow = "hidden";
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !ref.current) return;
      const f = ref.current.querySelectorAll<HTMLElement>("a,button");
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = ""; prev?.focus(); };
  }, [onClose]);
  return (
    <motion.div
      ref={ref}
      id="menu"
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
      data-theme="dark"
      className="lp-root fixed inset-0 z-40 overflow-y-auto bg-bg text-fg"
      initial={{ clipPath: "polygon(100% 0,100% 0,100% 100%,100% 100%)" }}
      animate={{ clipPath: "polygon(0 0,100% 0,100% 100%,0 100%)" }}
      exit={{ clipPath: "polygon(100% 0,100% 0,100% 100%,100% 100%)" }}
      transition={{ duration: dur.slow * 1.6, ease: easeOut }}
    >
      <div className="mx-auto flex min-h-full max-w-6xl flex-col px-5 py-3">
        <div className="flex items-center justify-between">
          <Logo lockup />
          <button type="button" onClick={onClose} className="inline-flex min-h-11 cursor-pointer items-center gap-3 px-2 font-mono text-[11px]">
            Fermer
            <svg aria-hidden width="28" height="28" viewBox="0 0 28 28" stroke="currentColor" strokeWidth="1.5"><path d="M5 5l18 18M23 5L5 23" /></svg>
          </button>
        </div>
        <ol className="my-auto py-10">
          {NAV.map((n, i) => (
            <li key={n.href} className="border-b border-line">
              <a href={n.href} onClick={onClose} className="group flex min-h-[5.5rem] items-baseline gap-5 py-4 font-display text-[clamp(2.25rem,8vw,5.5rem)] font-light uppercase leading-none transition-colors duration-base ease-out hover:text-brand">
                <span aria-hidden className="font-mono text-sm text-fg-2">0{i + 1}</span>
                {n.label}<Slash />
              </a>
            </li>
          ))}
        </ol>
        <div className="pb-6">
          <Link to={to} className={`${btn} group gap-3 bg-brand text-on-brand`}>Accéder à la plateforme <Arrow /></Link>
        </div>
      </div>
    </motion.div>
  );
}

function Header({ to }: { to: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
    <header className="sticky top-0 z-30 border-b border-line bg-bg">
      <nav aria-label="Navigation principale" className="relative mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
        <a href="#top" aria-label="ELQORIS, haut de page">
          <span className="sm:hidden"><Logo /></span>
          <span className="hidden sm:block"><Logo lockup /></span>
        </a>
        <button type="button" aria-expanded={open} aria-controls="menu" aria-label="Menu" onClick={() => setOpen(true)} className="group inline-flex h-11 w-16 cursor-pointer flex-col items-center justify-center gap-2 md:absolute md:left-1/2 md:-translate-x-1/2">
          <span className="h-px w-9 bg-fg transition-transform duration-base ease-out group-hover:scale-x-75" />
          <span className="h-px w-9 bg-fg transition-transform duration-base ease-out group-hover:scale-x-110" />
        </button>
        <Link to={to} className={`${btn} group gap-3 bg-brand px-4 text-on-brand sm:px-6`}><span>Accéder<span className="sr-only sm:not-sr-only">&nbsp;à la plateforme</span></span><Arrow /></Link>
      </nav>
    </header>
    {/* hors du <header> : son backdrop-filter ferait de lui le repère des éléments fixes */}
    <AnimatePresence>{open && <Menu onClose={close} to={to} />}</AnimatePresence>
    </>
  );
}

/* ——— aperçu : onglets accessibles (flèches, tabindex itinérant) ——— */
function Showcase({ to }: { to: string }) {
  const [i, setI] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: KeyboardEvent, n: number) => {
    const next = e.key === "ArrowRight" || e.key === "ArrowDown" ? (n + 1) % SHOTS.length : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (n + SHOTS.length - 1) % SHOTS.length : e.key === "Home" ? 0 : e.key === "End" ? SHOTS.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    setI(next);
    tabs.current[next]?.focus();
  };
  const cur = SHOTS[i];
  const demo = (cls: string) => (
    <Link to={to} className={`min-h-11 items-center gap-2 font-display text-sm font-semibold uppercase tracking-[0.08em] underline decoration-accent decoration-2 underline-offset-8 ${cls}`}>
      Voir une démo <span aria-hidden>→</span>
    </Link>
  );
  return (
    <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[17rem_1fr] lg:gap-10">
      <div>
        <div role="tablist" aria-label="Écrans de la plateforme" aria-orientation="vertical" className="flex gap-px overflow-x-auto lg:flex-col lg:overflow-visible">
          {SHOTS.map((s, n) => (
            <button
              key={s.id}
              ref={(el) => { tabs.current[n] = el; }}
              role="tab"
              id={`tab-${s.id}`}
              aria-selected={n === i}
              aria-controls="panneau-apercu"
              tabIndex={n === i ? 0 : -1}
              onClick={() => setI(n)}
              onKeyDown={(e) => move(e, n)}
              className={`min-h-14 shrink-0 cursor-pointer border-l-2 px-5 py-3 text-left font-display text-base font-semibold transition-colors duration-base ease-out ${n === i ? "border-accent bg-panel text-fg" : "lp-2 border-line hover:text-fg"}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <p className="lp-2 mt-6 hidden min-h-[6rem] leading-relaxed lg:block" aria-live="polite">{cur.text}</p>
        {demo("mt-4 hidden lg:inline-flex")}
      </div>
      <div data-theme="dark" className="relative bg-bg p-4 sm:p-8">
        <div aria-hidden className="grid-bg absolute inset-0" />
        <div id="panneau-apercu" role="tabpanel" aria-labelledby={`tab-${cur.id}`} className="relative">
          <AnimatePresence mode="wait">
            <motion.div key={cur.id} initial={{ opacity: 0, rotateY: -28, x: -24, transformPerspective: 1500 }} animate={{ opacity: 1, rotateY: 0, x: 0 }} exit={{ opacity: 0, rotateY: 28, x: 24 }} transition={{ duration: dur.slow * 1.5, ease: easeOut }}>
              <Tilt max={5}>
                <Screen src={cur.src} alt={cur.alt} className="lift" />
              </Tilt>
            </motion.div>
          </AnimatePresence>
          <p className="mt-4 flex items-center gap-2 text-xs text-fg-2"><span aria-hidden className="h-1.5 w-1.5 shrink-0 bg-accent" />Captures de l'application, données de démonstration</p>
        </div>
      </div>
      <div className="lg:hidden">
        <p className="lp-2 leading-relaxed">{cur.text}</p>
        {demo("mt-3 inline-flex")}
      </div>
    </div>
  );
}

const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`cut flex h-full flex-col bg-panel p-6 ${className}`}>{children}</div>;
const Mark = ({ children }: { children: ReactNode }) => <span className="flex h-12 w-12 shrink-0 items-center justify-center bg-brand text-on-brand">{children}</span>;

export default function LandingPage() {
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const [intro, setIntro] = useState(shouldPlayIntro);
  const to = user ? "/incidents" : "/login"; // déjà connecté : vue par défaut de l'app

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const prev = { title: document.title, desc: meta?.content };
    document.title = TITLE;
    if (meta) meta.content = DESCRIPTION;
    return () => {
      document.title = prev.title;
      if (meta && prev.desc !== undefined) meta.content = prev.desc;
    };
  }, []);

  return (
    <div id="top" data-theme="dark" className="lp-root overflow-x-clip bg-bg text-fg">
      <Cursor />
      <AnimatePresence>{intro && <Intro onDone={() => setIntro(false)} />}</AnimatePresence>
      <a href="#contenu" className="sr-only z-40 bg-brand px-4 py-2 text-on-brand focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Aller au contenu</a>
      <Header to={to} />

      <main id="contenu">
        {/* Hero : titre géant et fin, cube 3D, halos, */}
        <section className="relative flex min-h-[calc(100svh-4rem)] items-center">
          <div aria-hidden className="grid-bg pointer-events-none absolute inset-0" />
          <div className="relative mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-16 lg:grid-cols-[1.25fr_0.75fr]">
           <div>
            <h1 className="font-display whitespace-nowrap text-[clamp(2rem,6.6vw,6rem)] font-light uppercase leading-[1.02] tracking-[0.005em]">
              <Line><span className="lp-dim">De l'alerte</span><Slash /></Line>
              <Line delay={0.1}>à la réponse<Slash /></Line>
            </h1>
            <div className="mt-12 max-w-xl">
              <Reveal delay={0.2} className="min-w-0">
                <p className="flex gap-3 text-lg leading-relaxed"><span aria-hidden className="text-accent">/</span><span className="lp-2">Un seul poste de commande : ELQORIS réunit détection, analyse, orchestration et réponse, dans le Cloud ou en on-premise.</span></p>
                <p className="mt-6 font-display text-xl font-semibold">ELQORIS <span className="text-brand"><Typed words={["détecte", "analyse", "orchestre", "répond"]} reduce={!!reduce} /></span></p>
                <div className="mt-9 flex flex-wrap gap-3">
                  <Link to={to} className={`${btn} group gap-3 bg-brand text-on-brand`}>Demander une démo <Arrow /></Link>
                  <Link to={to} className="inline-flex min-h-11 items-center font-display text-sm font-semibold underline decoration-accent decoration-2 underline-offset-8">Accéder à la plateforme</Link>
                </div>
              </Reveal>
            </div>
           </div>
            <HeroObject className="relative hidden aspect-square w-[125%] max-w-none -translate-x-[8%] lg:block" />
          </div>
        </section>

        {/* Technologies : bande roulante */}
        <TechMarquee />

        {/* Le constat : le bruit contre le signal */}
        <section className="overflow-hidden">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <Reveal className="max-w-2xl">
              <Eyebrow>Le constat</Eyebrow>
              <Heading a="Beaucoup d'alertes." b="Un seul incident." />
              <p className="lp-2 mt-5 text-lg leading-relaxed">ELQORIS regroupe ce que vos outils éparpillent, puis vous laisse décider.</p>
            </Reveal>
            <Constat />
          </div>
        </section>

        {/* Capacités : barres obliques du monogramme */}
        <section id="produit" data-theme="light" className="slant scroll-mt-16 bg-bg text-fg">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal className="grid items-end gap-6 lg:grid-cols-[1fr_22rem] lg:gap-12">
              <div>
                <Eyebrow>Le produit</Eyebrow>
                <Heading a="Quatre capacités," b="une même chaîne." />
              </div>
              <p className="lp-2 max-w-md text-lg leading-relaxed lg:pb-2">Chaque capacité alimente la suivante : des alertes brutes jusqu'à l'action approuvée et tracée.</p>
            </Reveal>
            <div className="mt-12"><Capabilities /></div>
          </div>
        </section>

        {/* Comment ça marche : anneau 3D piloté par le scroll (liste classique sous lg / mouvement réduit) */}
        <section id="fonctionnement" className="scroll-mt-16">
          <StepsRing
            steps={STEPS}
            header={
              <Reveal className="grid items-end gap-6 lg:grid-cols-[1fr_22rem] lg:gap-12">
                <div>
                  <Eyebrow n={3}>Comment ça marche</Eyebrow>
                  <Heading a="Cinq étapes," b="sans zone d'ombre." />
                </div>
                <p className="lp-2 max-w-md text-lg leading-relaxed lg:pb-2">De la source d'alerte à la réponse journalisée, chaque étape reste visible et traçable.</p>
              </Reveal>
            }
            list={
              <ol className="mt-14 grid gap-8 sm:grid-cols-2 lg:grid-cols-5 lg:gap-5">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative">
                  <Reveal delay={i * 0.07} className="h-full">
                    <div className="cut relative h-full border border-line bg-panel p-5">
                      <span aria-hidden className="absolute right-4 top-2 font-display text-6xl font-bold text-transparent [-webkit-text-stroke:1px_var(--border)]">0{i + 1}</span>
                      <span aria-hidden className={`flex h-10 w-10 items-center justify-center font-display text-lg font-bold text-on-brand ${i === 2 ? "bg-accent" : "bg-brand"}`}>{i + 1}</span>
                      <p className="mt-5 flex items-center gap-2 font-mono text-[11px] text-brand"><span className="h-1.5 w-1.5 bg-accent" />{s.tag}</p>
                      <h3 className="mt-1 text-lg font-semibold">{s.title}</h3>
                      <p className="lp-2 mt-2 text-sm leading-relaxed">{s.text}</p>
                    </div>
                  </Reveal>
                  
                </li>
              ))}
            </ol>
            }
          />
        </section>

        {/* Aperçu produit */}
        <section id="apercu" data-theme="light" className="slant scroll-mt-16 bg-bg text-fg">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal className="grid items-end gap-6 lg:grid-cols-[1fr_22rem] lg:gap-12">
              <div>
                <Eyebrow>Aperçu produit</Eyebrow>
                <Heading a="Voir large," b="puis creuser." />
              </div>
              <p className="lp-2 max-w-md text-lg leading-relaxed lg:pb-2">Du tableau de bord à la demande d'approbation, les écrans que vos analystes utilisent au quotidien.</p>
            </Reveal>
            <Showcase to={to} />
          </div>
        </section>

        {/* Différence */}
        <section id="difference" className="scroll-mt-16">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <div className="grid items-center gap-6 md:grid-cols-[1fr_18rem] md:gap-12">
              <Reveal>
                <Eyebrow>Ce qui fait la différence</Eyebrow>
                <Heading a="Décider vite," b="et pouvoir le prouver." />
                <p className="lp-2 mt-6 max-w-md text-lg leading-relaxed">Trois choix qui rendent chaque décision lisible, déployable chez vous et traçable.</p>
              </Reveal>
              <Scene3D kind="lock" className="relative hidden h-72 w-full md:block" />
            </div>
            <ul className="mt-14 grid gap-px border border-line bg-line md:grid-cols-3">
              {DIFFS.map((d, i) => (
                <li key={d.title} className="bg-bg">
                  <Reveal delay={i * 0.08} className="flex h-full flex-col p-8">
                    <div className="border border-line bg-bg p-3">{d.icon}</div>
                    <h3 className="mt-8 text-2xl font-semibold">{d.title}</h3>
                    <p className="lp-2 mt-3 leading-relaxed">{d.text}</p>
                    <ul className="mt-auto flex flex-wrap gap-2 pt-8">
                      {d.tags.map((t) => <li key={t} className="border border-line px-3 py-1.5 font-mono text-xs">{t}</li>)}
                    </ul>
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* CTA final : fond citron, texte graphite ; focus rebasculé en graphite pour rester visible */}
        <section aria-labelledby="cta-titre" className="relative bg-brand">
          <div className="[--focus:var(--bg)] [--signal:var(--bg)] relative mx-auto max-w-6xl px-5 text-bg">
            <div className="flex flex-col items-start gap-10 py-24">
              <Reveal className="max-w-4xl">
                <h2 id="cta-titre" className="font-display text-[clamp(2.25rem,6vw,5rem)] font-light uppercase leading-[1.02]">Prêt à centraliser votre SOC ?</h2>
                <p className="mt-5 max-w-lg text-lg leading-relaxed">Ouvrez la plateforme et suivez un incident, de l'alerte à la réponse.</p>
              </Reveal>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link to={to} className={`${btn} group shrink-0 gap-3 bg-bg text-fg`}>Demander une démo <Arrow /></Link>
                <Link to={to} className="inline-flex min-h-11 items-center font-display text-sm font-semibold underline decoration-2 underline-offset-8">Accéder à la plateforme</Link>
              </div>
            </div>
            <ul className="grid border-t border-bg/30 text-sm font-semibold sm:grid-cols-3">
              {["Cloud ou on-premise", "Approbation et audit à chaque action", "Wazuh, Suricata et Shuffle intégrés"].map((t) => (
                <li key={t} className="flex items-center gap-3 py-5"><span aria-hidden className="h-1.5 w-1.5 shrink-0 bg-bg" />{t}</li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="lp-2 mt-4 max-w-xs text-sm leading-relaxed">Plateforme SOC centralisée : détection, analyse, orchestration et réponse, en Cloud ou on-premise.</p>
          </div>
          <nav aria-label="Produit">
            <p className="font-display text-sm font-semibold">Produit</p>
            <ul className="mt-3">
              {[...NAV, { href: "#difference", label: "Ce qui nous distingue" }].map((n) => <li key={n.href}><a href={n.href} className="lp-2 inline-block cursor-pointer py-1.5 text-sm hover:text-fg">{n.label}</a></li>)}
            </ul>
          </nav>
          <nav aria-label="Plateforme">
            <p className="font-display text-sm font-semibold">Plateforme</p>
            <ul className="mt-3">
              <li><Link to={to} className="lp-2 inline-block py-1.5 text-sm hover:text-fg">Accéder à la plateforme</Link></li>
              <li><Link to={to} className="lp-2 inline-block py-1.5 text-sm hover:text-fg">Demander une démo</Link></li>
            </ul>
          </nav>
        </div>
        <div className="border-t border-line">
          <div className="lp-2 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 text-sm">
            <p>© 2026 ELQORIS · <Link to="/mentions-legales" className="hover:text-fg">Mentions légales</Link></p>
            <a href="#contenu" className="inline-flex min-h-11 items-center hover:text-fg">Haut de page</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
