# Déployer sur le VPS Hostinger (à côté de n8n)

Le VPS Hostinger « Ubuntu + n8n » fait tourner n8n dans Docker, derrière **Traefik**, qui occupe les ports 80 et 443
et fournit les certificats HTTPS. L'application s'installe à côté, dans ses propres conteneurs (site + base
PostgreSQL), et Traefik lui envoie le trafic de son domaine. n8n n'est pas touché.

## 1. Le nom de domaine

Chez votre registraire (ou dans hPanel → Domaines → DNS), créez un enregistrement :

| Type | Nom | Valeur |
|---|---|---|
| A | `reservation` (ou `@` pour le domaine principal) | l'adresse IP du VPS |

Attendez qu'il réponde : `ping reservation.votre-domaine.bj` doit afficher l'IP du VPS.

## 2. Récupérer le projet sur le VPS

Connectez-vous (hPanel → VPS → Terminal du navigateur, ou `ssh root@IP`), puis :

    cd /root
    git clone https://github.com/Germa28/app-imo.git
    cd app-imo

## 3. Trouver le réseau et le « certresolver » de Traefik

    docker network ls                       # repérez le réseau de n8n, souvent « root_default »
    grep -i certresolver /root/docker-compose.yml   # souvent « mytlschallenge »

## 4. Le fichier de configuration

    cp deploy/env.production.example .env
    openssl rand -hex 32    # lancez-le 3 fois : POSTGRES_PASSWORD, SESSION_SECRET, PAYMENT_ENC_KEY
    nano .env

Remplissez au minimum : `DOMAIN`, `SITE_URL` (avec https://), `TRAEFIK_NETWORK`, `TRAEFIK_CERTRESOLVER`, les trois
secrets, `OWNER_EMAIL`, `OWNER_PASSWORD` (10 caractères minimum, lettres et chiffres) et `COMPANY_NAME`.
**Démo pour un client** : gardez `SEED_DEMO=1` et `DEMO_MODE=1` (données de démonstration, bandeau « Version de
démonstration », site non indexé par Google). **Mise en service réelle** : `SEED_DEMO=0` et `DEMO_MODE=0` sur une
base neuve (le site démarre vide, sans appartements ni avis fictifs).

## 5. Lancer

    docker compose up -d --build
    docker compose logs -f app       # attendez « Ready », puis Ctrl+C

Ouvrez `https://votre-domaine/admin`, connectez-vous avec `OWNER_EMAIL` / `OWNER_PASSWORD`, puis :
1. **Mon compte** → activez la double authentification.
2. **Paramètres** → coordonnées, slogan, couleurs, **moyens de paiement** (vos vrais numéros MoMo, puis cochez
   « Proposé aux clients »).
3. **Résidences** (avec la position GPS), puis **Appartements** (photos, prix, guide d'arrivée).

## 6. Sauvegardes chaque nuit

    mkdir -p /root/app-imo/backups
    crontab -e
    30 3 * * * cd /root/app-imo && docker compose exec -T app scripts/backup.sh >> /var/log/immo-backup.log 2>&1

Les fichiers arrivent dans `/root/app-imo/backups`. Pour une copie hors du serveur (conseillé), installez rclone
sur le VPS (`apt install rclone`, puis `rclone config`) et ajoutez à la même ligne cron :
`&& rclone copy /root/app-imo/backups gdrive:immo-sauvegardes --max-age 8d`.

Restaurer : `docker compose exec -it app scripts/restore.sh /backups/daily/immo_AAAA-MM-JJ_HHMM.dump`
puis `docker compose restart app`.

## 7. Mettre à jour plus tard

    cd /root/app-imo && git pull && docker compose up -d --build

Les migrations de la base s'appliquent toutes seules au démarrage ; les données et les photos sont conservées
(volumes Docker `pgdata` et `uploads`).

## En cas de souci

- **Le site ne répond pas / erreur 404 de Traefik** : vérifiez `TRAEFIK_NETWORK` (`docker network ls`) et que le
  DNS pointe bien vers le VPS. `docker compose logs app` montre les erreurs de l'application.
- **Certificat invalide** : le nom du `certresolver` ne correspond pas à celui de n8n (étape 3).
- **VPS sans n8n ni Traefik** : suivez plutôt la section « Premier déploiement sur le VPS Hostinger » du README
  (nginx + PM2 + Certbot).
