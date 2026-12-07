import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";

// Filet de sécurité : erreur de rendu ou chunk introuvable (déploiement en cours) = écran lisible, jamais une page blanche.
// Autonome (pas de AppShell ni de données) pour rester affichable quoi qu'il arrive.
export function RouteError() {
  const e = useRouteError();
  const notFound = isRouteErrorResponse(e) && e.status === 404;
  return (
    <main className="grid min-h-screen place-items-center bg-bg p-6 text-fg">
      <div role="alert" className="max-w-md rounded-lg border border-line bg-panel p-8 text-center">
        <h1 className="text-xl font-semibold">{notFound ? "Page introuvable" : "Cet écran n'a pas pu s'afficher"}</h1>
        <p className="mt-2 text-sm text-fg-2">
          {notFound ? "L'adresse n'existe pas." : "Une erreur inattendue est survenue. Rechargez la page ; si elle persiste, contactez un administrateur."}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          {!notFound && <button type="button" onClick={() => location.reload()} className="min-h-9 rounded-md bg-brand px-3 text-sm font-semibold text-on-brand">Recharger</button>}
          <Link to="/incidents" className="inline-flex min-h-9 items-center rounded-md border border-line px-3 text-sm">Aller aux incidents</Link>
        </div>
      </div>
    </main>
  );
}
