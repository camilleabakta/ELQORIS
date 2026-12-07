import { defineConfig } from "orval";

// Contrat provisoire committé dans le repo (visible au build Docker). À régénérer quand le vrai sort.
export default defineConfig({
  elqoris: {
    input: "./openapi.json",
    output: {
      mode: "tags-split",
      target: "src/api/generated/endpoints.ts",
      schemas: "src/api/generated/model",
      client: "react-query",
      httpClient: "fetch",
      // mocks écrits à la main dans src/mock (données réalistes, filtres/tri/pagination), typés par les modèles générés
      mock: false,
      override: { mutator: { path: "src/api/mutator.ts", name: "apiFetch" } },
    },
  },
});
