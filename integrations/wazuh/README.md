# Brancher ELQORIS sur de vraies données (Wazuh + Suricata)

## 1. ELQORIS : repartir d'une base propre
Dans `.env` à la racine (copie de `.env.example`) :

    SEED_DEMO_DATA=false
    FRONTEND_USE_MOCK=false
    INGEST_API_KEY=<résultat de : openssl rand -hex 32>
    JWT_SECRET_KEY=<résultat de : openssl rand -hex 32>

Puis (attention : `-v` efface TOUTE la base) :

    docker compose down -v
    docker compose up -d --build

## 2. Manager Wazuh : installer l'intégration

    sudo cp custom-elqoris /var/ossec/integrations/
    sudo sed -i 's/\r$//' /var/ossec/integrations/custom-elqoris
    sudo chown root:wazuh /var/ossec/integrations/custom-elqoris
    sudo chmod 750 /var/ossec/integrations/custom-elqoris

Dans `/var/ossec/etc/ossec.conf`, à l'intérieur de `<ossec_config>` :

    <integration>
      <name>custom-elqoris</name>
      <hook_url>http://IP_ELQORIS:8000/api/v1/alerts</hook_url>
      <api_key>VOTRE_INGEST_API_KEY</api_key>
      <level>3</level>
      <alert_format>json</alert_format>
    </integration>

    sudo systemctl restart wazuh-manager

## 3. Sonde Suricata
Sur la machine Suricata (avec un agent Wazuh), dans `/var/ossec/etc/ossec.conf` :

    <localfile>
      <log_format>json</log_format>
      <location>/var/log/suricata/eve.json</location>
    </localfile>

    sudo systemctl restart wazuh-agent

## 4. Vérifier
Depuis une machine de test que vous contrôlez, ratez plusieurs connexions SSH
(utilisateur inexistant) vers un hôte surveillé. Puis :

    sudo tail -f /var/ossec/logs/integrations.log     # erreurs d'envoi
    docker compose logs -f backend                    # requêtes POST /api/v1/alerts
