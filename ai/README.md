# Module IA ELQORIS

Microservice FastAPI (`port 8001`) de scoring d'anomalie sur les alertes normalisées.

## Approche hybride locale

1. **Baseline comportementale par ressource** : calculée à partir des alertes historiques stockées dans PostgreSQL (`alerts`) : fréquence horaire habituelle, heures d'activité habituelles, IP sources déjà vues et types d'événements habituels pour la ressource concernée.
2. **Facteurs explicables (`factors`)** : chaque écart mesuré par rapport à la baseline génère un facteur (`label`, `contribution` sur 100) directement exploitable par l'interface ELQORIS.
   > **Note méthodologique** : ces facteurs représentent des **écarts à la baseline**, et non des valeurs SHAP (que `IsolationForest` ne fournit pas nativement).
3. **Complément `IsolationForest` (`scikit-learn`)** : activé automatiquement dès que l'historique atteint `IF_MIN_SAMPLES` (par défaut `200` alertes) pour repérer des combinaisons atypiques d'attributs.

## Endpoints

- `GET /health` : état du service, disponibilité de `scikit-learn`, connexion base et taille de l'historique en cache.
- `POST /score` : reçoit une alerte normalisée et renvoie :
  ```json
  {
    "anomaly_score": 0.84,
    "factors": [
      { "label": "IP source externe jamais vue sur cette ressource", "contribution": 42 },
      { "label": "Volume 6 fois supérieur à l'habitude", "contribution": 34 }
    ],
    "explanation": "Score d'anomalie 84/100 (...)",
    "model_mode": "baseline_only",
    "baseline_alerts_count": 48
  }
  ```

## Repli silencieux & limites

- Si le service IA est indisponible ou dépasse `AI_TIMEOUT_SECONDS` (2 s), le backend continue d'ingérer et de corréler les alertes sans blocage.
- Sur un environnement de laboratoire restreint (quelques hôtes et scénarios ciblés type Hydra/Nmap), le score permet de démontrer la réaction aux écarts par rapport à l'historique, sans prétendre constituer une mesure statistique de performance de détection en production.
