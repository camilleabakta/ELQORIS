# ELQORIS

Plateforme centralisée de détection, d'analyse, d'orchestration et de réponse aux incidents de sécurité (Cloud et On-premise).

---

## Architecture du dépôt

```text
elqoris/
├── backend/                  # Core API FastAPI, SQLAlchemy, Alembic, moteurs métier & Shuffle (Personne 1)
│   ├── alembic/              # Migrations PostgreSQL / SQLite
│   ├── app/                  # Code applicatif (routes, modèles, schémas, services, seed)
│   ├── tests/                # Suite de tests T01 à T08 (pytest)
│   ├── Dockerfile            # Image conteneur backend (utilisateur non-root, healthcheck)
│   ├── docker-entrypoint.sh  # Migrations + seed optionnel + lancement uvicorn
│   └── .dockerignore
├── frontend/                 # Interface React + TypeScript + client OpenAPI (Personne 2)
├── ai/                       # Service Python de scoring d'anomalie sur les alertes (Personne 2)
├── docs/                     # Contrat d'API (API_CONTRACT.md) et format d'alerte (ALERT_SCHEMA.json)
├── CONTRIBUTING.md           # Conventions Git & points de synchronisation
└── docker-compose.yml        # Orchestration PostgreSQL + Backend (+ Frontend/AI)
```

---

## 1. Déploiement avec Docker (recommandé — Linux & Windows)

### Prérequis
- **Linux** : Docker Engine + plugin `docker compose` (`sudo apt install docker.io docker-compose-v2`).
- **Windows** : [Docker Desktop](https://www.docker.com/products/docker-desktop/) avec le backend **WSL 2** activé.

### 1.1 Lancer la pile complète (`PostgreSQL` + `Backend` + `Frontend`)

Depuis la racine `elqoris/` (identique sous Bash Linux et PowerShell Windows) :

```bash
docker compose up -d --build
```

Le conteneur `elqoris-backend` attend que `elqoris-postgres` soit sain (`healthy`), applique automatiquement les migrations (`alembic upgrade head`), injecte les données initiales (`python -m app.seed`) et démarre Uvicorn sur le port `8000`.
Le conteneur `elqoris-frontend` (nginx) démarre ensuite, une fois le backend `healthy`.

| Service | URL | Remarque |
|---|---|---|
| Interface web | http://localhost:3000 | port modifiable avec `FRONTEND_PORT` |
| API + Swagger | http://localhost:8000/docs | API métier `/api/v1` et vue interface `/api/ui` |
| API via l'interface | http://localhost:3000/api/... | nginx redirige `/api/<chemin>` vers `/api/ui/<chemin>` du backend |

Comptes créés par le seed : `admin@elqoris.io` / `AdminPassword123!` et `analyste@elqoris.io` / `AnalystPassword123!` (à changer hors développement). On peut se connecter avec le nom d'utilisateur (`admin`, `analyste`) ou l'e-mail.

Au premier démarrage, `SEED_DEMO_DATA=true` injecte 10 incidents de démonstration via le vrai moteur de corrélation et de politiques (un est en attente d'approbation, un autre déjà en cours de remédiation). L'opération est idempotente : rien n'est ajouté si la base contient déjà des incidents.

**Deux vues d'API, un seul métier.**
- `/api/v1` est l'API métier de référence (noms et valeurs en français).
- `/api/ui` est la vue consommée par l'interface (`frontend/openapi.json` : champs et valeurs en anglais, pagination, `allowed_actions`, tableau de bord agrégé). Elle réutilise les mêmes services (transitions, approbation, Shuffle, audit) et ne duplique aucune règle. Les tests `T09` valident chaque réponse contre le contrat du frontend.

**Mode de l'interface.** Par défaut, l'interface est branchée sur l'API réelle. Pour l'exécuter sur des données simulées (MSW, sans backend) :

```bash
FRONTEND_USE_MOCK=true docker compose up -d --build frontend
```

La valeur est figée au build ; elle peut aussi être placée dans un fichier `.env` (voir `.env.example`).

Limites connues de la vue interface : si aucune politique de réponse ne s'applique à un incident qualifié, l'interface propose « Résoudre » plutôt que « Lancer la réponse ». Le score d'anomalie vaut `0` (et `anomaly_factors` reste vide) si le service IA (`AI_SERVICE_URL`) est désactivé ou indisponible.

Vérifier l'état et les logs :

```bash
docker compose ps
docker compose logs -f backend
```

Tester l'endpoint de santé :
- **Linux** : `curl http://localhost:8000/health`
- **Windows (PowerShell)** : `Invoke-RestMethod http://localhost:8000/health`

Arrêter ou réinitialiser complètement la base :

```bash
docker compose down          # Conserve les données PostgreSQL
docker compose down -v       # Supprime aussi le volume postgres_data
```

### 1.2 Construire et lancer uniquement le conteneur Backend (standalone)

```bash
docker build -t elqoris-backend:latest ./backend

docker run -d --name elqoris-backend \
  -p 8000:8000 \
  -e DATABASE_URL="postgresql+psycopg://elqoris:motdepasse@host.docker.internal:5432/elqoris" \
  -e JWT_SECRET_KEY="remplacer-par-une-cle-secrete-longue" \
  -e RUN_MIGRATIONS="true" \
  -e SEED_ON_STARTUP="true" \
  elqoris-backend:latest
```

> **Note Linux** : pour joindre un PostgreSQL installé sur l'hôte depuis le conteneur, ajoutez `--add-host=host.docker.internal:host-gateway` à `docker run`.  
> **Note Windows** : le `Dockerfile` convertit automatiquement les fins de ligne CRLF de `docker-entrypoint.sh` en LF (`sed -i 's/\r$//'`), évitant tout problème si le dépôt a été cloné sous Windows.

---

## 2. Procédure d'intégration native sur Linux (Ubuntu / Debian)

### 2.1 Prérequis système

```bash
sudo apt update
sudo apt install -y python3 python3-venv python3-pip git postgresql postgresql-contrib
```

### 2.2 Configuration de PostgreSQL (optionnel si vous utilisez SQLite en dev)

```bash
sudo -u postgres psql -c "CREATE USER elqoris WITH PASSWORD 'elqoris_dev_password';"
sudo -u postgres psql -c "CREATE DATABASE elqoris OWNER elqoris;"
```

### 2.3 Installation et démarrage du Backend

```bash
cd elqoris/backend
python3 -m venv .venv
source .venv/bin/activate

pip install --upgrade pip
pip install -r requirements.txt

cp .env.example .env
# Pour PostgreSQL, éditez .env et décommentez :
# DATABASE_URL=postgresql+psycopg://elqoris:elqoris_dev_password@localhost:5432/elqoris

alembic upgrade head
python -m app.seed
pytest -v
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 2.4 Exemple de service `systemd` (production Linux)

Créez `/etc/systemd/system/elqoris-backend.service` :

```ini
[Unit]
Description=ELQORIS Core FastAPI Backend
After=network.target postgresql.service

[Service]
User=www-data
WorkingDirectory=/opt/elqoris/backend
EnvironmentFile=/opt/elqoris/backend/.env
ExecStart=/opt/elqoris/backend/.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2
Restart=always

[Install]
WantedBy=multi-user.target
```

Puis activez le service :

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now elqoris-backend
```

---

## 3. Procédure d'intégration native sur Windows (PowerShell)

### 3.1 Prérequis
- **Python 3.11 à 3.15** ([python.org](https://www.python.org/downloads/) — cocher *"Add Python to PATH"*).
- **Git for Windows** ([git-scm.com](https://git-scm.com/download/win)).
- **PostgreSQL 16** (ou utilisez `sqlite:///./elqoris_dev.db` configuré par défaut dans `.env.example`, ou PostgreSQL via Docker Compose).

### 3.2 Installation et démarrage du Backend

Ouvrez **PowerShell** :

```powershell
cd C:\chemin\vers\elqoris\backend

python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

> Si PowerShell bloque l'activation du script avec une erreur `ExecutionPolicy`, exécutez une fois :  
> `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser`

Installez les dépendances, migrez et lancez les tests :

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt

Copy-Item .env.example .env
alembic upgrade head
python -m app.seed
pytest -v
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

> Si vous avez déplacé/copié un dossier `.venv` existant vers un autre répertoire Windows, préférez `.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload` (ou recréez `.venv` dans le nouveau dossier).

---

## 4. Intégration avec les autres composants ELQORIS

### 4.1 Frontend React + TypeScript (Personne 2)
- **Schéma OpenAPI** : `http://localhost:8000/openapi.json` (pour générer le client TypeScript en étape F1).
- **Documentation interactive** : `http://localhost:8000/docs` (Swagger) et `http://localhost:8000/redoc`.
- **Référentiels dynamiques** : `GET /api/v1/meta` retourne exactement les valeurs attendues pour les statuts d'incident, rôles, criticités, niveaux de risque et sources.
- **CORS** : ajoutez l'URL du frontend (ex: `http://localhost:5173`) dans `CORS_ORIGINS` (`.env` ou `docker-compose.yml`).
- **Authentification** : `POST /api/v1/auth/login` retourne `access_token`, à transmettre dans `Authorization: Bearer <token>`.

### 4.2 Sondes Wazuh & Suricata (ingestion d'alertes)

Les sondes envoient leurs alertes normalisées ([ALERT_SCHEMA.json](docs/ALERT_SCHEMA.json)) sur `POST /api/v1/alerts` avec l'en-tête `X-Ingest-Key` (`INGEST_API_KEY` dans `.env`, par défaut `elqoris-ingest-key`).

**Test depuis Linux (`curl`) :**
```bash
curl -X POST http://localhost:8000/api/v1/alerts \
  -H "Content-Type: application/json" \
  -H "X-Ingest-Key: elqoris-ingest-key" \
  -d '{
    "source": "wazuh",
    "horodatage": "2026-12-05T10:15:00Z",
    "ressource_concernee": "srv-prod-01",
    "type_evenement": "ssh_brute_force",
    "criticite": "haute",
    "donnees_brutes": {"src_ip": "185.220.101.45", "attempts": 18}
  }'
```

**Test depuis Windows (`Invoke-RestMethod`) :**
```powershell
$headers = @{ "X-Ingest-Key" = "elqoris-ingest-key" }
$body = @{
  source = "wazuh"
  horodatage = "2026-12-05T10:15:00Z"
  ressource_concernee = "srv-prod-01"
  type_evenement = "ssh_brute_force"
  criticite = "haute"
  donnees_brutes = @{ src_ip = "185.220.101.45"; attempts = 18 }
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:8000/api/v1/alerts" -Method Post -Headers $headers -ContentType "application/json" -Body $body
```

### 4.3 Module IA
Renseignez `AI_SERVICE_URL=http://localhost:8001` (ou `http://ai:8001` sous Docker Compose, déjà configuré par défaut). À chaque alerte ingérée, le backend appelle `POST ${AI_SERVICE_URL}/score` avec l'alerte normalisée et enregistre `anomaly_score`, `factors` et `explanation` (avec dégradation gracieuse si le service IA est indisponible). Le service lit son historique de baseline directement dans PostgreSQL et active `IsolationForest` en complément à partir de `IF_MIN_SAMPLES` alertes (200 par défaut).

### 4.4 Orchestrateur SOAR Shuffle (étape B8)
- En développement local : `SHUFFLE_MODE=mock` simule les déclenchements sans instance Shuffle externe.
- En intégration réelle : passez `SHUFFLE_MODE=http`, `SHUFFLE_BASE_URL=http://<shuffle-host>:5001` et `SHUFFLE_API_KEY=<votre_cle>`.
- Configurez votre workflow Shuffle pour renvoyer le résultat sur `POST /api/v1/shuffle/callback` avec l'en-tête `X-Shuffle-Secret: <SHUFFLE_WEBHOOK_SECRET>`.
- Avant toute clôture (`statut = clos`), l'effet de la remédiation doit être validé via `POST /api/v1/shuffle/executions/{id}/verify`.

---

## 5. Comptes de test créés par `app.seed`

| Rôle | Identifiant | Email | Mot de passe |
|---|---|---|---|
| `admin` | `admin` | `admin@elqoris.io` | `AdminPassword123!` |
| `analyste` | `analyste` | `analyste@elqoris.io` | `AnalystPassword123!` |

> Changez impérativement ces mots de passe et `JWT_SECRET_KEY` / `INGEST_API_KEY` / `SHUFFLE_WEBHOOK_SECRET` avant tout déploiement hors développement.

---

## 6. Suite de tests (B10 — cas T01 à T08)

- `T01` : Authentification JWT et contrôle d'accès par rôle (`admin` vs `analyste`).
- `T02` : Réception d'alertes Wazuh/Suricata et validation Pydantic.
- `T03` : Corrélation temporelle et escalade automatique de criticité.
- `T04` : CRUD incidents, affectation, transitions de statuts et statistiques.
- `T05` : Moteur de politiques (exécution auto vs demande d'approbation).
- `T06` : Circuit d'approbation (validation / refus motivé / séparation des tâches).
- `T07` : Boucle Shuffle (déclenchement, callback webhook, garde de vérification avant clôture).
- `T08` : Scénario complet de bout en bout, exhaustivité du journal d'audit et contrat OpenAPI.
