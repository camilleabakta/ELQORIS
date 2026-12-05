# Conventions Git & Collaboration (Phase 0)

## Branches
- `main` : branche stable, protégée (revue croisée obligatoire avant fusion).
- `develop` : branche d'intégration commune.
- `feat/<scope>-<nom>` : nouvelle fonctionnalité (ex: `feat/backend-b4-correlation`, `feat/frontend-f3-incidents`).
- `fix/<scope>-<nom>` : correction de bug.
- `docs/<nom>` : documentation et contrat d'API.

## Commits (Conventional Commits)
Format : `<type>(<scope>): <description courte>`

Exemples :
- `feat(backend): add normalized alert ingestion endpoint (B3)`
- `feat(backend): implement approval workflow and Shuffle trigger (B7-B8)`
- `test(backend): cover end-to-end scenario T08 (B10)`
- `docs(contract): freeze OpenAPI schema and incident statuses`

## Points de synchronisation
1. **Fin de Phase 0** : validation commune du contrat d'API (`docs/API_CONTRACT.md` et `/openapi.json`).
2. **Après B3 / F3** : première démonstration connectée (alertes réelles affichées dans l'interface).
3. **Après B8 / F6** : intégration complète (politiques, approbation, Shuffle, tableau de bord).
4. **Rythme** : point de 15 minutes deux fois par semaine + revue croisée de chaque Pull Request.
