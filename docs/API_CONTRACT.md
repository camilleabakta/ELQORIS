# ELQORIS — Contrat d'API & Schéma de base (Phase 0)

## 1. Référentiels métier figés

### Rôles utilisateurs
- `admin` : gestion des utilisateurs, configuration des politiques de réponse, approbation/refus des actions sensibles, consultation complète.
- `analyste` : consultation des alertes et incidents, qualification, affectation, déclenchement d'actions autorisées sans approbation, vérification d'effets.

### Statuts d'un incident
1. `nouveau`
2. `qualifié`
3. `en attente d'approbation`
4. `en cours`
5. `résolu`
6. `clos`

### Criticité des alertes & incidents
`critique` > `haute` > `moyenne` > `faible` > `info`

### Sources d'alertes supportées
`wazuh`, `suricata`

---

## 2. Schéma de base de données (PostgreSQL)

- **users** (`id`, `email`, `username`, `full_name`, `hashed_password`, `role`, `is_active`, `created_at`)
- **incidents** (`id`, `title`, `description`, `status`, `criticite`, `ressource_concernee`, `type_evenement`, `correlation_key`, `assigned_to_id -> users.id`, `alert_count`, `ai_risk_summary`, `verification_status`, `created_at`, `updated_at`, `closed_at`)
- **alerts** (`id`, `source`, `horodatage`, `ressource_concernee`, `type_evenement`, `criticite`, `donnees_brutes`, `correlation_key`, `ai_anomaly_score`, `incident_id -> incidents.id`, `created_at`)
- **incident_history** (`id`, `incident_id -> incidents.id`, `actor_id -> users.id`, `from_status`, `to_status`, `comment`, `created_at`)
- **response_policies** (`id`, `name`, `description`, `is_active`, `priority`, `match_source`, `match_event_type`, `min_criticite`, `action_type`, `shuffle_workflow_id`, `risk_level`, `requires_approval`, `verification_check`, `created_at`, `updated_at`)
- **approval_requests** (`id`, `incident_id -> incidents.id`, `policy_id -> response_policies.id`, `requested_by_id -> users.id`, `action_type`, `risk_level`, `justification_demande`, `status`, `decided_by_id -> users.id`, `decision_comment`, `decided_at`, `created_at`)
- **shuffle_executions** (`id`, `incident_id -> incidents.id`, `policy_id -> response_policies.id`, `approval_request_id -> approval_requests.id`, `workflow_id`, `external_execution_id`, `payload`, `status`, `result_payload`, `effect_verified`, `verification_details`, `triggered_by_id -> users.id`, `triggered_at`, `completed_at`, `verified_at`)
- **audit_logs** (`id`, `actor_id`, `actor_email`, `actor_role`, `action`, `resource_type`, `resource_id`, `result`, `details`, `ip_address`, `created_at`)

---

## 3. Endpoints OpenAPI (`/api/v1`)

| Domaine | Méthode & Chemin | Rôle requis |
|---|---|---|
| Santé / Meta | `GET /health`, `GET /api/v1/meta` | Public |
| Auth | `POST /api/v1/auth/login` | Public |
| Auth / Users | `GET /api/v1/auth/me`, `GET /api/v1/auth/users`, `POST /api/v1/auth/users` | Auth / `admin` |
| Alertes (B3-B4) | `POST /api/v1/alerts`, `POST /api/v1/alerts/batch`, `GET /api/v1/alerts`, `GET /api/v1/alerts/{id}` | Auth / Collecteur |
| Incidents (B5) | `GET /api/v1/incidents`, `GET /api/v1/incidents/stats`, `GET /api/v1/incidents/{id}`, `PATCH /api/v1/incidents/{id}`, `GET /api/v1/incidents/{id}/history`, `POST /api/v1/incidents/{id}/evaluate-policies` | Auth |
| Politiques (B6) | `GET /api/v1/policies`, `POST /api/v1/policies`, `PATCH /api/v1/policies/{id}`, `DELETE /api/v1/policies/{id}` | Auth / `admin` écriture |
| Approbations (B7) | `GET /api/v1/approvals`, `GET /api/v1/approvals/{id}`, `POST /api/v1/approvals/{id}/approve`, `POST /api/v1/approvals/{id}/reject` | Auth / `admin` décision |
| Shuffle (B8) | `POST /api/v1/shuffle/trigger`, `POST /api/v1/shuffle/callback`, `POST /api/v1/shuffle/executions/{id}/verify`, `GET /api/v1/shuffle/executions` | Auth / Webhook |
| Audit (B9) | `GET /api/v1/audit` | Auth |
