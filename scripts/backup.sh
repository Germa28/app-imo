#!/usr/bin/env bash
# Sauvegarde nocturne : base PostgreSQL + photos envoyées.
# - garde 14 sauvegardes quotidiennes et 8 hebdomadaires (dimanche) dans BACKUP_DIR ;
# - copie facultative hors du serveur avec rclone (Google Drive, Backblaze, S3…) si BACKUP_REMOTE est défini.
# Installation (crontab -e) :  30 3 * * * /var/www/immo/scripts/backup.sh >> /var/log/immo-backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; [ -f .env ] && . ./.env; set +a

BACKUP_DIR="${BACKUP_DIR:-/var/backups/immo}"
KEEP_DAILY="${BACKUP_KEEP_DAILY:-14}"
KEEP_WEEKLY="${BACKUP_KEEP_WEEKLY:-8}"
STAMP="$(date +%Y-%m-%d_%H%M)"
mkdir -p "$BACKUP_DIR/daily" "$BACKUP_DIR/weekly"
umask 077   # les sauvegardes contiennent des données clients : lisibles par root seulement

DB_FILE="$BACKUP_DIR/daily/immo_$STAMP.dump"
pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" --file="$DB_FILE"
pg_restore --list "$DB_FILE" > /dev/null   # vérifie que le fichier est lisible

UP_FILE="$BACKUP_DIR/daily/photos_$STAMP.tar.gz"
if [ -d "${UPLOAD_DIR:-./uploads}" ]; then tar -czf "$UP_FILE" -C "$(dirname "${UPLOAD_DIR:-./uploads}")" "$(basename "${UPLOAD_DIR:-./uploads}")"; fi

# le dimanche, une copie est gardée plus longtemps
if [ "$(date +%u)" = "7" ]; then cp "$DB_FILE" "$BACKUP_DIR/weekly/"; [ -f "$UP_FILE" ] && cp "$UP_FILE" "$BACKUP_DIR/weekly/"; fi

# rotation : on garde les N plus récentes de chaque sorte
rotate() {
  find "$1" -maxdepth 1 -type f -name "$2" -printf '%T@ %p\n' | sort -rn | tail -n +$(($3 + 1)) | cut -d' ' -f2- | xargs -r rm -f
}
rotate "$BACKUP_DIR/daily" 'immo_*.dump' "$KEEP_DAILY"
rotate "$BACKUP_DIR/daily" 'photos_*.tar.gz' "$KEEP_DAILY"
rotate "$BACKUP_DIR/weekly" 'immo_*.dump' "$KEEP_WEEKLY"
rotate "$BACKUP_DIR/weekly" 'photos_*.tar.gz' "$KEEP_WEEKLY"

# copie hors du serveur (fortement conseillé : si le VPS disparaît, les sauvegardes locales aussi)
if [ -n "${BACKUP_REMOTE:-}" ] && command -v rclone >/dev/null; then rclone copy "$BACKUP_DIR" "$BACKUP_REMOTE" --max-age 8d; fi

# trace visible dans Paramètres
psql "$DATABASE_URL" -qc "INSERT INTO backup_runs (file, size_bytes) VALUES ('$(basename "$DB_FILE")', $(stat -c %s "$DB_FILE"))" || true
echo "[$(date -Is)] sauvegarde OK : $DB_FILE ($(du -h "$DB_FILE" | cut -f1))"
