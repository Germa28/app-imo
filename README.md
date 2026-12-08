# Gestion immobilière — phase 4

Application pour **une seule entreprise immobilière** : un propriétaire (administrateur unique, accès total),
des employés aux droits limités, plusieurs résidences et appartements, des locations à la nuit, au mois ou à l'année.

Stack : Next.js 15 (App Router) · PostgreSQL 14+ · `pg` (SQL direct) · sessions signées (jose) · bcrypt · SDK FedaPay.

## Ce que fait l'application

### Site public
- `/` : liste des appartements publiés.
- `/appartements/<slug>` : mini-site — galerie, description, équipements, tarifs, « Bon à savoir » (horaires,
  règlement), calendrier de disponibilité, emplacement, réservation en ligne, barre « Réserver » fixe sur mobile.
- `/fiche/<slug>` : **fiche descriptive A4** (photos, caractéristiques, tarifs, équipements, règlement, QR code vers
  le mini-site) à imprimer ou enregistrer en PDF.
- `/reservation/<référence>` : page de paiement — montant, référence, numéros Mobile Money à copier, virement,
  espèces, formulaire « J'ai payé », WhatsApp, et bouton **Payer en ligne** si le paiement automatique est activé.

### Comptes clients (phase 3)
- `/compte/inscription`, `/compte/connexion` : écran partagé, mot de passe visible à la demande, anti-robot.
- `/compte` : séjours **À payer / À venir / Passés / Annulés**, avec pour chacun : payer, détails, fiche PDF,
  itinéraire, WhatsApp, réserver à nouveau, et **annuler** une réservation pas encore payée (les dates sont libérées).
- `/compte/profil` : nom, téléphone, mot de passe (changer le mot de passe déconnecte les autres appareils).
- Un client connecté réserve avec ses coordonnées préremplies, et la réservation va directement dans son compte.
- Rattacher une ancienne réservation exige sa référence **et** le même numéro de téléphone : impossible de
  récupérer la réservation de quelqu'un d'autre. La page d'inscription ne révèle jamais le téléphone ni l'e-mail.
- Session client séparée de celle de l'équipe (cookie et jeton distincts) : un compte client n'ouvre jamais
  l'administration. Connexion limitée à 5 échecs par e-mail en 15 minutes ; 5 inscriptions par IP et par heure.
- Mot de passe oublié : bouton WhatsApp, puis l'équipe génère un mot de passe provisoire dans **Admin → Clients**
  (en attendant un envoi automatique par e-mail ou SMS).

### Notifications (phase 4, sur le modèle de RILS)

**Trois canaux.** Une **cloche** avec compteur dans l'espace client et dans l'administration (actualisée toutes
les 30 s), des **e-mails** via Resend, et **WhatsApp/SMS** via un webhook n8n. La cloche fonctionne toujours ;
e-mail et WhatsApp s'ajoutent dès que leurs variables sont renseignées dans `.env`.

| Événement | Client | Équipe |
|---|---|---|
| Réservation en ligne | E-mail + WhatsApp avec lien de paiement | Cloche + e-mail + alerte WhatsApp |
| Paiement signalé par le client | Cloche | Cloche + e-mail + alerte WhatsApp « à vérifier » |
| Paiement validé (manuel, sur place ou en ligne) | Reçu par e-mail + WhatsApp | Alerte si paiement en ligne |
| Rappel de paiement (6 h avant l'échéance) | E-mail + WhatsApp | — |
| Délai dépassé (dates libérées automatiquement) | E-mail + WhatsApp | — |
| Veille d'arrivée (dès 9 h) | Adresse, heure, itinéraire | — |
| Loyer J-3, jour J, retard de 3 jours | E-mail + WhatsApp | Cloche si retard |
| Loyer encaissé | Reçu par e-mail + WhatsApp | — |
| Annulation par l'équipe / par le client | E-mail + WhatsApp / — | — / Cloche |
| Lendemain du départ (court séjour) | Remerciement par e-mail | — |
| Résumé du jour (dès 7 h) | — | Arrivées, départs, paiements à vérifier, loyers en retard |
| Intervention confiée / prévue aujourd'hui | — | Personne assignée |
| Compte créé, mot de passe réinitialisé | Bienvenue, alerte de sécurité | — |

**Fiabilité.**
- Les notifications sont écrites dans la même transaction que l'action : une réservation refusée n'envoie rien.
- Les envois passent par une file (`outbox`) : 5 tentatives espacées de 1 min à 4 h si Resend ou n8n sont
  indisponibles, puis « échec », que l'on peut relancer depuis les Paramètres.
- Chaque rappel a une clé anti-doublon : relancer le planificateur n'envoie jamais deux fois le même message.

**Planificateur.** Il tourne dans le serveur Next.js toutes les 5 minutes (`instrumentation.ts`), sans rien
installer de plus. Il passe aussi les séjours finis en « terminé » et les réservations non payées en « expiré »
(une réservation expirée reste validable par l'équipe si le client a payé en retard et que les dates sont libres).
Déclenchement externe possible : `POST /api/cron` avec `Authorization: Bearer CRON_SECRET`.

**Confidentialité.** Le destinataire est toujours déterminé par la session, jamais par le navigateur : un client
ne peut lire que ses notifications, et une session client n'accède jamais aux alertes de l'équipe. C'est la
correction de la fuite entre comptes déjà faite sur RILS. Quand un client rattache une réservation à son compte,
l'historique de ses notifications le suit.

**Préférences.**
- Le client coupe les e-mails ou WhatsApp dans son profil.
- Chaque employé choisit s'il reçoit ses alertes par e-mail (Mon compte).
- Le propriétaire choisit le numéro WhatsApp d'alerte, peut couper les envois aux clients, envoyer un test et voir
  le journal des envois (Paramètres → Notifications automatiques).

**Brancher WhatsApp avec n8n.** L'application envoie à `NOTIFY_WEBHOOK_URL` :
```json
{ "channel": "whatsapp", "to": "2290197554433", "text": "…", "kind": "rappel", "booking_reference": "RES-ABC123", "message_id": 42 }
```
L'en-tête `X-Immo-Signature: t=<timestamp>,s=<hmac>` contient `hmac = HMAC-SHA256(NOTIFY_WEBHOOK_SECRET, timestamp + "." + corps brut)`.
Dans n8n : nœud Webhook (POST), vérification de la signature, puis appel à votre passerelle (WhatsApp Cloud API,
Green-API, UltraMsg, ou un fournisseur SMS). Le webhook doit répondre 200 ; une réponse 5xx déclenche une nouvelle tentative.

### Recherche
La barre de recherche de l'accueil filtre par quartier, nombre de voyageurs, type de séjour et **dates réellement
libres** (réservations actives et dates bloquées exclues). Les dates choisies suivent le visiteur jusqu'à la fiche.

### Design
Refonte inspirée de composants [21st.dev](https://21st.dev), adaptés au CSS du projet (pas de Tailwind) :
[Real Estate Search Hero](https://21st.dev/@felipemenezes098/components/hero-09) pour l'accueil,
[Property Preview Card](https://21st.dev/@shadcnspace/components/card-02) pour les cartes,
[Sign In Split Screen](https://21st.dev/@felipemenezes098/components/sign-in-6) pour la connexion,
[Trip Details Card](https://21st.dev/@kavikatiyar/components/trip-details-card) pour les séjours du client,
[Account Settings](https://21st.dev/@clevision/components/shadcn-studio-account-settings-01) pour le profil.
Icônes : lucide-react. Styles publics dans `app/(site)/site.css`.

### Administration (`/admin`)
| Écran | Rôle |
|---|---|
| Tableau de bord | Revenus, dépenses, résultat, occupation du mois ; rentabilité par appartement ; réservations à traiter ; arrivées ; loyers dus |
| **Planning** | Tous les appartements sur 5 semaines : réservations confirmées, en attente, dates bloquées. Clic sur une case libre = nouvelle réservation. Blocage et déblocage de dates |
| Clients | Fiches clients, comptes, séjours, total payé, mot de passe oublié, désactivation |
| Réservations | Liste, recherche, **saisie par l'équipe** (agence, téléphone, Airbnb…) avec prix négocié et paiement sur place, validation des paiements, loyers mensuels, caution |
| Appartements | Création, modification, photos (envoi multiple, ordre, couverture, légendes), horaires, règlement, dates bloquées, archivage, lien vers la fiche |
| Résidences | Création et modification des résidences, immeubles, villas et bâtiments, avec description |
| Maintenance | Interventions confiées à un employé, blocage automatique de l'appartement pendant les travaux, coût réel enregistré en dépense |
| Finances | Grand livre du mois par appartement ou pour toute l'entreprise, saisie des dépenses |
| **Employés** | Comptes, rôles personnalisés, permissions, réinitialisation de mot de passe, désactivation |
| Journal | Qui a fait quoi, et tentatives de connexion échouées |
| Paramètres | **Identité visuelle** (6 palettes prêtes ou vos propres couleurs, contraste vérifié), entreprise, moyens de paiement, délai de paiement, répartition des charges, **paiement en ligne** (propriétaire seul) |

## Charte graphique (provisoire)

Les couleurs ne sont écrites nulle part en dur : tout le site, l'administration, les e-mails et l'icône de l'onglet utilisent deux couleurs enregistrées en base (`brand_color`, `accent_color`).
- Par défaut : **Indigo & terracotta** (`#3B3FB5` / `#EE7B45`).
- Paramètres → Identité visuelle : 6 palettes prêtes ou un code couleur libre. Si la couleur choisie est trop claire, elle est automatiquement assombrie pour que le texte blanc des boutons reste lisible (contraste ≥ 4,5:1).
- Le jour où l'entreprise a ses couleurs officielles, il suffit de les saisir à cet endroit, sans toucher au code.

## Sans compte d'abord

Un visiteur peut tout voir et réserver sans créer de compte : disponibilités, prix, photos, paiement.
- Accueil : nombre d'appartements libres ce soir, raccourcis (Libre ce soir, Ce week-end, Au mois, En famille), éventail des appartements, et une barre de disponibilité des 14 prochains jours sur chaque carte.
- **/suivi** : le client retrouve sa réservation avec sa référence et son téléphone (limité à 10 essais par 15 minutes ; même message d'erreur que la référence existe ou non).
- Le compte client reste facultatif : il sert seulement à regrouper ses séjours et à recevoir les notifications dans le site.

## Phase 6 : ce qui a été ajouté

### Côté client
- **Calendrier de recherche en français** sur l'accueil (deux mois sur ordinateur, tiroir sur mobile).
- **Anglais et euros** : bouton FR/EN et € dans l'en-tête. Un navigateur réglé en anglais voit le site en anglais
  d'office. Les euros sont indicatifs (parité fixe 1 € = 655,957 FCFA) ; on paie toujours en FCFA. Les textes de
  chaque appartement ont une version anglaise facultative (fiche appartement → « Version anglaise »), sinon le
  français s'affiche. Restent en français : l'espace client, les e-mails, les messages d'erreur du serveur et les
  documents (contrat, reçus).
- **Aperçu des liens** (WhatsApp, Facebook) : photo, prix et quartier de l'appartement ; image générée pour l'accueil.
- **Application installable** sur le téléphone (« Ajouter à l'écran d'accueil »), icônes aux couleurs de la charte,
  page claire en cas de coupure réseau. Plan du site (`/sitemap.xml`) pour Google.
- **Avis vérifiés** : le lendemain du départ, le client reçoit un lien personnel (un avis par séjour). Note globale,
  propreté, emplacement, qualité-prix ; prénom + initiale seulement. Moyenne affichée sur les cartes et la fiche.
- **Carte** des résidences (OpenStreetMap, gratuite, sans clé). Sur la fiche, l'emplacement est volontairement
  approximatif : l'adresse exacte n'est donnée qu'après réservation.
- **Guide d'arrivée** sur la page de réservation, visible 2 jours avant l'arrivée : Wi-Fi, accès et clés, infos
  utiles, itinéraire. Le rappel de la veille renvoie dessus.
- **Documents** : contrat de location (ou de séjour), reçu pour chaque paiement, quittance pour chaque loyer payé,
  montants en toutes lettres, prêts à imprimer ou enregistrer en PDF. Le modèle de contrat est une base : faites-le
  relire par un juriste avant usage.

### Côté équipe
- **Double authentification** (Google Authenticator, Microsoft Authenticator…) dans Mon compte, avec 8 codes de
  secours. Le propriétaire peut l'imposer à toute l'équipe (Paramètres → Sécurité) et la réinitialiser pour un
  employé qui a perdu son téléphone (Employés → Gérer).
- **Airbnb, Booking… (iCal)** dans chaque fiche appartement : notre adresse à coller dans la plateforme, et
  l'adresse de la plateforme à coller chez nous. Synchronisation toutes les 30 minutes ; une réservation importée
  qui tombe sur des dates déjà prises ici déclenche une alerte urgente (cloche + planning). Les « Not available »
  d'Airbnb, qui sont souvent l'écho de nos propres réservations, ne déclenchent pas d'alerte.
- **Ménage** : une tâche par départ, créée automatiquement, avec la date de la prochaine arrivée. Le responsable
  la confie à quelqu'un (nouveau rôle « Agent d'entretien », qui ne voit que ses ménages). L'agent coche la liste
  sur son téléphone, ajoute des photos et signale un problème, qui devient une intervention de maintenance.
- **Tarifs et promos** : week-end (+x %), remise dès 7 et dès 28 nuits, périodes spéciales (fêtes, vacances…)
  pour tous les appartements ou un seul, codes promo (pourcentage ou montant, dates, nombre d'utilisations,
  nuits minimum). Le client voit le détail de chaque nuit avant de réserver.
- **Avis clients** : réponse publique, masquage d'un avis injurieux, moyennes par appartement.
- **Relances de loyer** : déjà en place depuis la phase 4 (J-3, jour J, 3 jours de retard).

### Sauvegardes
`scripts/backup.sh` sauvegarde la base et les photos, vérifie que le fichier est lisible, garde 14 sauvegardes
quotidiennes et 8 hebdomadaires, et copie le tout hors du serveur si `BACKUP_REMOTE` est défini (rclone).
La dernière sauvegarde est affichée dans Paramètres, avec une alerte si elle a plus de 36 heures.

    sudo apt install postgresql-client rclone          # une fois
    rclone config                                      # une fois : relier Google Drive, Backblaze…
    crontab -e
    30 3 * * * /var/www/immo/scripts/backup.sh >> /var/log/immo-backup.log 2>&1

Restaurer (remplace toutes les données ; arrêtez l'application avant) :

    pm2 stop immo && ./scripts/restore.sh /var/backups/immo/daily/immo_AAAA-MM-JJ_HHMM.dump && pm2 restart immo

### Mise à jour d'un serveur existant
`npm install` (nouvelle dépendance : leaflet), `node db/migrate.mjs` (migrations 006 et 007), `npm run build`,
`pm2 restart immo`, puis programmez la sauvegarde ci-dessus.

## Aucun chevauchement possible

Trois niveaux de protection, du plus souple au plus strict :
1. **Le calendrier** n'affiche comme libres que les dates sans réservation active ni blocage.
2. **Le serveur** revérifie chaque demande dans une transaction, avec un verrou par appartement : deux clients qui
   cliquent en même temps ne peuvent pas obtenir les mêmes dates. Les réservations, les blocages et les travaux
   passent tous par le même contrôle (`lib/availability.ts`).
3. **PostgreSQL** refuse lui-même deux réservations confirmées qui se chevauchent, et deux blocages qui se
   chevauchent (contraintes d'exclusion `bookings_no_overlap`). Même un bug ou une saisie directe en base est bloqué.

Un départ et une arrivée le même jour sont autorisés : les dates sont des plages « arrivée incluse, départ exclu ».

## Sécurité

- Mots de passe hachés avec bcrypt (coût 12) ; 10 caractères minimum avec lettres et chiffres.
- **Connexion limitée** : 5 échecs par e-mail ou 20 par adresse IP en 15 minutes bloquent les essais 15 minutes.
  Même temps de réponse, que l'e-mail existe ou non.
- Sessions de 12 h en cookie `HttpOnly`, `SameSite=Strict`, `Secure` en HTTPS. Changer un mot de passe, désactiver
  un employé ou modifier son rôle **coupe immédiatement** ses sessions ouvertes.
- Les employés reçoivent un mot de passe provisoire et ne peuvent rien faire avant de l'avoir changé.
- Le rôle Administrateur est réservé au propriétaire : il ne peut être ni modifié, ni attribué, ni retiré.
- Chaque page et chaque action vérifie la permission correspondante côté serveur (pas seulement le menu).
- Anti-abus des réservations : champ piège contre les robots, 2 réservations non payées maximum par numéro de
  téléphone, 4 par adresse IP et par heure.
- Photos : le contenu réel du fichier est vérifié (JPG, PNG, WebP), 8 Mo maximum, 30 par appartement, noms aléatoires.
- En-têtes de sécurité : CSP stricte, anti-iframe, `nosniff`, HSTS en HTTPS, pas d'en-tête `X-Powered-By`.
- Requêtes SQL toujours paramétrées. Les actions serveur Next.js vérifient l'origine des requêtes.
- Clés API du paiement en ligne **chiffrées en base** (AES-256-GCM) et jamais réaffichées en entier.
- Journal d'activité de toutes les actions sensibles.

## Paiement en ligne (prêt, désactivé)

Le paiement par transfert Mobile Money avec validation manuelle reste le fonctionnement par défaut.
Le paiement automatique via **FedaPay** (MTN MoMo, Moov, cartes) est entièrement branché et s'active dans
**Paramètres → Paiement en ligne** :

1. Créer un compte sur fedapay.com, récupérer la clé secrète (`sk_sandbox_…` puis `sk_live_…`).
2. Dans FedaPay, déclarer le webhook `https://VOTRE-DOMAINE/api/paiements/fedapay` et copier son secret.
3. Coller les deux dans les Paramètres, tester en « sandbox », puis passer en « live ».

Sécurité du circuit : la signature de chaque webhook est vérifiée (`X-FEDAPAY-SIGNATURE`), puis le statut est
**redemandé à FedaPay** avec la clé secrète, avec contrôle du montant et de la référence. Un paiement n'est jamais
enregistré deux fois, même si FedaPay renvoie l'avis plusieurs fois. Le retour du client sur le site déclenche la même
vérification. Les derniers avis reçus s'affichent dans les Paramètres.

Le circuit a été testé de bout en bout contre un serveur FedaPay simulé (`tests/fake-fedapay.mjs`). Avant la mise en
service, faites un vrai paiement de test en environnement sandbox.

## Lancer en local

```bash
npm install
cp .env.example .env          # renseigner DATABASE_URL, SESSION_SECRET, PAYMENT_ENC_KEY, SITE_URL
node db/seed.mjs              # tables + migrations + données de démo + compte propriétaire
npm run dev                   # http://localhost:3000
```

Compte de démo : `admin@exemple.bj` / `ChangeMoi2026!`. `node db/seed.mjs --reset` efface tout :
**jamais en production**.

## Mettre à jour un serveur qui tourne déjà

Les migrations s'appliquent dans l'ordre et une seule fois (`db/migrations/002_…`, `003_comptes_clients.sql`).

```bash
cd /var/www/immo && git pull
npm ci
nano .env        # ajouter SITE_URL et PAYMENT_ENC_KEY (openssl rand -hex 32) ; SESSION_SECRET de 32 caractères minimum
node db/migrate.mjs          # applique db/migrations/*.sql, sans toucher aux données
npm run build && pm2 restart immo
```

La migration a besoin de l'extension `btree_gist` (fournie avec PostgreSQL ; elle est créée automatiquement).
Tous les utilisateurs devront se reconnecter une fois.

## Premier déploiement sur le VPS Hostinger (Ubuntu)

> **VPS avec n8n (Docker + Traefik)** : suivez plutôt `deploy/DEPLOIEMENT.md` (installation Docker, sans toucher à n8n).
> La procédure ci-dessous convient à un VPS vide.

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs postgresql nginx
sudo npm i -g pm2

sudo -u postgres psql -c "CREATE USER immo WITH PASSWORD 'MOT_DE_PASSE';"
sudo -u postgres psql -c "CREATE DATABASE immo OWNER immo;"

cd /var/www && git clone <votre-dépôt> immo && cd immo
npm ci
cp .env.example .env && nano .env
sudo mkdir -p /var/www/immo-uploads && sudo chown $USER /var/www/immo-uploads
NODE_ENV=production node db/seed.mjs     # exige OWNER_PASSWORD en production
npm run build
pm2 start ecosystem.config.cjs && pm2 save && pm2 startup
```

Nginx (`/etc/nginx/sites-available/immo`) :

```nginx
server {
  server_name votre-domaine.bj;
  client_max_body_size 60m;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

`X-Forwarded-For $remote_addr` (et non `$proxy_add_x_forwarded_for`) empêche un visiteur de falsifier son adresse IP
pour contourner les limites anti-abus. Puis :
`sudo ln -s /etc/nginx/sites-available/immo /etc/nginx/sites-enabled/ && sudo nginx -t && sudo systemctl reload nginx`
et `sudo certbot --nginx -d votre-domaine.bj` pour le HTTPS.

Sauvegarde conseillée chaque nuit : `pg_dump immo` + le dossier `UPLOAD_DIR`, copiés hors du serveur.

## Tests

`tests/e2e-phase1.py` et `tests/e2e-phase2.py` (Playwright) rejouent les parcours complets : réservation client,
paiement, validation, planning, blocages, chevauchements refusés, employés et permissions, sécurité, maintenance,
fiche, paiement en ligne avec `tests/fake-fedapay.mjs` (lancé avec `FEDAPAY_API_BASE=http://localhost:3999`).
`tests/e2e-phase3.py` couvre les comptes clients, la recherche et le mobile.
`tests/e2e-notifications.py` couvre la cloche, les e-mails, WhatsApp, les rappels, les reprises et l'isolation entre
comptes, avec de faux Resend et n8n (`tests/fake-channels.mjs`, variables `RESEND_API_BASE` et `NOTIFY_WEBHOOK_URL`
pointées dessus, `SCHEDULER=off`).
`tests/e2e-phase6.py` couvre le calendrier de recherche, l'anglais et les euros, les prix variables et les codes promo,
la synchronisation iCal (avec un faux calendrier Airbnb sur le port 3997, serveur lancé avec `ICAL_ALLOW_PRIVATE=1`),
le ménage, les documents, les avis, le guide d'arrivée, l'application installable, la double authentification et
les sauvegardes. Les navigateurs de test sont en français (`locale="fr-FR"`).
Dernier passage : phase 6 56/56, notifications 32/32, phase 3 22/22, phase 2 36/36, parcours complet de la phase 1,
sans erreur dans le navigateur (hors tuiles de carte, bloquées dans l'environnement de test).

## Structure

```
app/(site)/            site public et actions client
app/fiche/             fiche descriptive imprimable
app/api/paiements/     webhook FedaPay
app/admin/             connexion et actions (actions.ts, actions-gestion.ts, actions-equipe.ts)
app/admin/(panel)/     écrans de l'administration
components/            galerie, calendrier, réservation, paiement, planning, formulaires
lib/                   db, dates, prix, disponibilités, réservations, grand livre, finances, sessions,
                       droits, chiffrement, paiement en ligne
db/schema.sql          schéma de base
db/migrations/         évolutions du schéma (appliquées par db/migrate.mjs)
middleware.ts          protège /admin
```
