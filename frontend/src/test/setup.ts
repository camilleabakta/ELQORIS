import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { resetStore } from "../mock/store";
import { server } from "./server";

configure({ asyncUtilTimeout: 4000 }); // le login simulé attend 500 ms ; une relance réseau 1 s

// jsdom n'a pas ces API (Recharts, thème)
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false, onchange: null })) as unknown as typeof window.matchMedia;
window.scrollTo = () => {};
globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } } as unknown as typeof IntersectionObserver; // révélation au scroll (landing)

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  // le client appelle "/api/..." (relatif) ; le fetch de Node exige une URL absolue. Installé APRÈS MSW pour l'envelopper.
  const real = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
    // `signal` retiré : le fetch intercepté par MSW le gère mal avec jsdom (annulation et délai du mutator non testés ici)
    real(typeof input === "string" && input.startsWith("/") ? location.origin + input : input, { ...init, signal: undefined })) as typeof fetch;
  // React Router crée `new Request(url, { signal })` à chaque navigation ; même incompatibilité jsdom/undici : on retire le signal.
  const Base = globalThis.Request;
  globalThis.Request = class extends Base {
    static [Symbol.hasInstance](v: unknown) { return v instanceof Base; }
    constructor(input: RequestInfo | URL, init?: RequestInit) { super(input, init?.signal ? { ...init, signal: undefined } : init); }
  };
});
beforeEach(() => { localStorage.clear(); resetStore(); });
afterEach(() => { cleanup(); server.resetHandlers(); });
afterAll(() => server.close());
