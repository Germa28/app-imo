#!/usr/bin/env bash
# Restaure une sauvegarde : ./scripts/restore.sh /var/backups/immo/daily/immo_AAAA-MM-JJ_HHMM.dump
# ATTENTION : remplace toutes les données actuelles. Arrêtez l'application avant (pm2 stop immo).
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; [ -f .env ] && . ./.env; set +a
[ -f "${1:-}" ] || { echo "Usage : $0 fichier.dump"; exit 1; }
read -r -p "Remplacer toutes les données par $1 ? Tapez OUI : " ok
[ "$ok" = "OUI" ] || { echo "Annulé."; exit 1; }
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" "$1"
echo "Restauration terminée. Relancez l'application : pm2 restart immo"
