#!/bin/sh
# Au démarrage du conteneur : schéma à jour, compte propriétaire créé au premier lancement, puis le site.
set -e
cd /app
for i in $(seq 1 30); do pg_isready -d "$DATABASE_URL" -q && break; echo "Attente de la base…"; sleep 2; done
node db/seed.mjs
exec node_modules/next/dist/bin/next start -p "${PORT:-3000}"
