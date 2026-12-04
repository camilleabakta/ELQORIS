# ELQORIS – Backend (Personne 1)

## Prérequis
Python 3.12+, Docker Desktop (Windows/macOS) ou Docker Engine (Linux), Git.

## Démarrage

### Linux / macOS (bash)
```bash
cp backend/.env.example backend/.env
docker compose up -d db

cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
export DATABASE_URL=postgresql+psycopg2://elqoris:elqoris@localhost:5432/elqoris

# 1re migration (une seule fois, à committer)
alembic revision --autogenerate -m "init"
alembic upgrade head

python -m app.scripts.seed admin@elqoris.local MotDePasse123
uvicorn app.main:app --reload      # Swagger : http://localhost:8000/docs
pytest
```

### Windows (PowerShell)
```powershell
Copy-Item backend\.env.example backend\.env
docker compose up -d db

cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1        # si bloqué : Set-ExecutionPolicy -Scope Process Bypass
pip install -r requirements.txt
$env:DATABASE_URL = "postgresql+psycopg2://elqoris:elqoris@localhost:5432/elqoris"

# 1re migration (une seule fois, à committer)
alembic revision --autogenerate -m "init"
alembic upgrade head

python -m app.scripts.seed admin@elqoris.local MotDePasse123
uvicorn app.main:app --reload      # Swagger : http://localhost:8000/docs
pytest
```

> Windows (cmd.exe) : `copy backend\.env.example backend\.env`, `.venv\Scripts\activate.bat`
> et `set DATABASE_URL=postgresql+psycopg2://elqoris:elqoris@localhost:5432/elqoris`.

### Tout en Docker (identique sur les deux systèmes)
```bash
docker compose up --build
```
Lance db + api (le conteneur exécute `alembic upgrade head`, la migration initiale doit donc exister).

### Notes
- Dans `backend/.env`, `DATABASE_URL` pointe vers l'hôte `db` (réseau Docker). En local hors Docker, utilisez `localhost` comme ci-dessus.
- Fins de ligne : si Git sous Windows convertit en CRLF, ajoutez un `.gitattributes` avec `* text=auto eol=lf` pour éviter des soucis dans le conteneur.

## Simuler des alertes (démo connectée)
Le script envoie des alertes Wazuh/Suricata factices (5 scénarios, 11 alertes qui forment 5 incidents) :
```bash
python -m app.scripts.send_test_alerts --url http://localhost:8000 --key <INGEST_API_KEY>
python -m app.scripts.send_test_alerts --rounds 3 --interval 2   # plusieurs passages, plus lent
```
La même commande fonctionne sous PowerShell et cmd. `--key` doit valoir `INGEST_API_KEY` de votre `.env`.

## Tests
`pytest` (SQLite en mémoire, Shuffle simulé) : ingestion, corrélation, politiques, circuit d'approbation, vérification avant clôture, audit.

## Contrat d'API pour le front
`openapi.json` (à la racine) est exporté du code ; pour le régénérer :
`python -c "import json; from app.main import app; json.dump(app.openapi(), open('../openapi.json','w'), indent=2)"` (depuis `backend/`).
Les `operationId` sont lisibles (`listIncidents`, `approveAction`...) pour le client généré côté front.

## Structure
- `app/api/v1/` : routes (auth, alerts, incidents, policies, actions, dashboard, audit)
- `app/services/` : ingestion, correlation (B4), response/politiques (B6-B8), shuffle, ai_client, audit (B9)
- `app/models/` : tables SQLAlchemy ; `app/schemas/` : Pydantic (contrat d'API)
- `alembic/` : migrations ; `tests/` : pytest (SQLite en mémoire)

## Couverture du plan
B1 ✔ squelette · B2 ✔ JWT/rôles · B3 ✔ ingestion (X-API-Key) · B4 ✔ corrélation (règle simple)
B5 ✔ CRUD + historique · B6 ✔ moteur de politiques · B7 ✔ approve/reject · B8 ⚠ Shuffle (à ajuster)
B9 ✔ audit · B10 ⚠ tests de base seulement
