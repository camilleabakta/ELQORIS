// Modèle d'erreur unique : le mutator lève toujours une ApiError, les écrans n'interprètent jamais un fetch brut.
export type ApiErrorKind =
  | "network" // serveur injoignable
  | "timeout"
  | "unauthorized" // 401
  | "forbidden" // 403
  | "not_found" // 404 d'une ressource (corps JSON)
  | "unavailable" // endpoint pas encore livré (404/405/501 sans corps JSON) ou passerelle HS (502/503/504)
  | "conflict" // 409
  | "validation" // 422
  | "server" // 5xx
  | "unknown";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly kind: ApiErrorKind,
    /** 422 : un message par champ ({ justification: "…" }) */
    readonly fields: Record<string, string> = {},
  ) {
    super(`API ${status} ${kind}`); // jamais affiché : les écrans passent par errorCopy
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;
export const errorKind = (e: unknown): ApiErrorKind | undefined => (isApiError(e) ? e.kind : undefined);

export function kindFromStatus(status: number, hasJsonBody: boolean): ApiErrorKind {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 409) return "conflict";
  if (status === 422) return "validation";
  if (status === 404) return hasJsonBody ? "not_found" : "unavailable";
  if (status === 405 || status === 501 || status === 502 || status === 503 || status === 504) return "unavailable";
  return status >= 500 ? "server" : "unknown";
}

// FastAPI : { detail: [{ loc: ["body","justification"], msg: "…" }] } ou { detail: "…" }
export function fieldsFromBody(body: unknown): Record<string, string> {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (!Array.isArray(detail)) return {};
  const out: Record<string, string> = {};
  for (const d of detail as { loc?: unknown[]; msg?: string }[]) {
    const field = String(d.loc?.[d.loc.length - 1] ?? "");
    if (field && d.msg && !(field in out)) out[field] = d.msg;
  }
  return out;
}

export type ErrorCopy = { title: string; detail: string; retryable: boolean };

/** Texte d'écran (chargement d'une ressource). `what` = « les incidents », « l'incident »… */
export function errorCopy(e: unknown, what: string): ErrorCopy {
  switch (errorKind(e)) {
    case "network":
      return { title: `Impossible de charger ${what}.`, detail: "Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez.", retryable: true };
    case "timeout":
      return { title: `Le chargement de ${what} est trop long.`, detail: "Le serveur met trop de temps à répondre. Réessayez dans un instant.", retryable: true };
    case "forbidden":
      return { title: "Accès non autorisé.", detail: "Votre rôle ne permet pas de consulter cette page. Contactez un administrateur.", retryable: false };
    case "not_found":
      return { title: `${what[0].toUpperCase()}${what.slice(1)} n'existe pas.`, detail: "Il a peut-être été supprimé, ou l'adresse est incorrecte.", retryable: false };
    case "unavailable":
      return { title: "Cette fonction n'est pas encore disponible.", detail: "Le service correspondant n'est pas prêt côté serveur. Le reste de l'application fonctionne.", retryable: true };
    default:
      return { title: `Impossible de charger ${what}.`, detail: "Une erreur est survenue côté serveur. Réessayez dans un instant ; si elle persiste, contactez un administrateur.", retryable: true };
  }
}

/** Texte d'une action (mutation). `fallback` = « L'action a échoué. » ; 409 : `staleHint` dit ce qui a été resynchronisé. */
export function actionMessage(e: unknown, fallback: string, staleHint = "L'écran est à jour, vérifiez l'état actuel."): string {
  switch (errorKind(e)) {
    case "forbidden":
      return "Action non autorisée pour votre rôle. Contactez un administrateur.";
    case "conflict":
      return `Cet élément a changé entre-temps. ${staleHint}`;
    case "validation": {
      const msgs = Object.values((e as ApiError).fields);
      return msgs.length ? `Saisie invalide : ${msgs.join(" ; ")}` : "Saisie invalide. Vérifiez les champs, puis réessayez.";
    }
    case "network":
    case "timeout":
      return `${fallback} Le serveur ne répond pas : vérifiez votre connexion, puis réessayez.`;
    case "unavailable":
      return "Cette action n'est pas encore disponible côté serveur.";
    case "not_found":
      return "Cet élément n'existe plus. Rechargez la page.";
    default:
      return `${fallback} Réessayez dans un instant.`;
  }
}

/** React Query : on ne rejoue jamais une erreur que le serveur a déjà tranchée (4xx), seulement réseau/5xx, une fois. */
export const shouldRetry = (count: number, e: unknown) => count < 1 && ["network", "timeout", "server", undefined].includes(errorKind(e));
