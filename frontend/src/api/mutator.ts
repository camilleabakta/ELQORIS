// Seul point d'accès réseau : base URL + authentification. Mock ou API réelle = VITE_USE_MOCK, rien d'autre ne change.
import { ApiError, fieldsFromBody, kindFromStatus } from "./errors";

export const USE_MOCK = import.meta.env.VITE_USE_MOCK === "true";
export const API_BASE: string = import.meta.env.VITE_API_URL ?? "/api";
/** "bearer" : JWT en localStorage (défaut). "cookie" : cookie httpOnly posé par le backend + en-tête CSRF. À trancher avec le binôme. */
export const AUTH_MODE: "bearer" | "cookie" = import.meta.env.VITE_AUTH_MODE === "cookie" ? "cookie" : "bearer";
const TIMEOUT_MS = Number(import.meta.env.VITE_API_TIMEOUT_MS ?? 15000);

export const TOKEN_KEY = "elq_token";
export const UNAUTHORIZED_EVENT = "elq:unauthorized";

// À CONFIRMER avec le backend : nom du cookie CSRF (double-submit) et de l'en-tête attendu.
const csrfToken = () => document.cookie.match(/(?:^|; )csrf_token=([^;]*)/)?.[1];

// orval (httpClient "fetch") attend { data, status, headers } et non le JSON brut.
export async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(init.headers as Record<string, string>) };
  const method = (init.method ?? "GET").toUpperCase();
  if (AUTH_MODE === "bearer") {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) headers.Authorization = `Bearer ${token}`;
  } else if (method !== "GET" && method !== "HEAD") {
    const csrf = csrfToken();
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }

  // délai maximal ; le signal de React Query (annulation) reste honoré
  const timer = new AbortController();
  const timeout = setTimeout(() => timer.abort(), TIMEOUT_MS);
  let signal = timer.signal;
  if (init.signal) {
    const external = init.signal;
    if ("any" in AbortSignal) signal = AbortSignal.any([external, timer.signal]);
    else { // navigateurs sans AbortSignal.any : on relaie l'annulation
      if (external.aborted) timer.abort(); else external.addEventListener("abort", () => timer.abort(), { once: true });
    }
  }

  let res: Response;
  try {
    res = await fetch(API_BASE + url, { ...init, headers, signal, credentials: AUTH_MODE === "cookie" ? "include" : init.credentials });
  } catch (e) {
    if (init.signal?.aborted) throw e; // annulation voulue : pas une erreur à afficher
    throw new ApiError(0, timer.signal.aborted ? "timeout" : "network");
  } finally {
    clearTimeout(timeout);
  }

  const isJson = res.headers.get("content-type")?.includes("application/json") ?? false;
  if (!res.ok) {
    const body = isJson ? await res.json().catch(() => null) : null;
    // session refusée hors connexion : fermée par AuthProvider, le routage renvoie vers /login
    if (res.status === 401 && !url.startsWith("/auth/login")) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    throw new ApiError(res.status, kindFromStatus(res.status, isJson), res.status === 422 ? fieldsFromBody(body) : {});
  }
  // 200 mais pas du JSON (page HTML d'une passerelle, route inconnue servie par le SPA) : endpoint absent, pas un crash de parsing
  if (res.status !== 204 && !isJson) throw new ApiError(res.status, "unavailable");
  const data = res.status === 204 ? undefined : await res.json();
  return { data, status: res.status, headers: res.headers } as T;
}
