# Tests du frontend

## Lancer

```bash
npm test            # Vitest + Testing Library + MSW (une passe)
npm run test:cov    # idem avec la couverture (v8)
npx vitest          # mode watch
```

Les tests réutilisent les handlers de `src/mock` (même faux backend que la démo, données déterministes).
`resetStore()` remet ce faux backend à zéro avant chaque test.

| Fichier | Contenu |
|---|---|
| `src/components/ui/ui.test.tsx` | SeverityChip, StatusBadge, AnomalyScore/Gauge, RiskMeter, KpiTile, ApprovalCard, IncidentTable, ErrorState |
| `src/api/errors.test.ts` | classement des erreurs (401/403/404/409/422/5xx/endpoint absent), relance unique |
| `src/test/parcours.test.tsx` | parcours F2 à F8 sur l'application complète, puis chemins d'erreur |

## Pannes simulées (aussi utilisables à la main en mode mock)

`localStorage.elq_fault = "<statut|network|slow|html|422>[:<préfixe de route>]"`, par exemple `"500:/dashboard"`.

## Environnement de test : deux contournements jsdom (voir `src/test/env.ts` et `setup.ts`)

jsdom fournit son propre `AbortSignal`, que `Request` de Node refuse. Donc : l'environnement `jsdom-abort-compat` ajuste la classe,
et le setup retire `signal` des appels `fetch` / `Request`. Conséquence : **l'annulation et le délai maximal du mutator ne sont pas testés ici.**

## Bout en bout (Playwright) : non installé

Non fait : l'outil de navigateur n'a pas pu se connecter dans cet environnement. Pour l'ajouter :

```bash
npm i -D --save-exact @playwright/test
npx playwright install chromium
# playwright.config.ts : webServer = { command: "npm run dev -- --port 5173", url: "http://127.0.0.1:5173" }, baseURL idem
npx playwright test
```

Parcours à couvrir en premier : connexion admin (admin / admin-demo) → liste filtrée → détail → « Lancer une réponse »
→ Approbations (justification) → export du rapport (`page.pdf()` ou téléchargement HTML).
