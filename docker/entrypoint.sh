#!/bin/sh
# Start-up for the app container: migrate -> seed from CSV -> serve.
# The seed is idempotent (it truncates and reloads), so restarting is always safe.
set -e

echo "[start] applying database migrations"
npm run --silent db:migrate

if [ "${SEED_ON_START:-true}" = "true" ]; then
  if [ -d "${DATA_DIR}/tables" ]; then
    echo "[start] loading and cleaning CSVs from ${DATA_DIR}"
    npm run --silent db:seed
  else
    echo "[start] WARNING: ${DATA_DIR}/tables not found. Put the take-home data/ folder next to docker-compose.yml."
    echo "[start] Starting without data."
  fi
fi

echo "[start] starting Next.js on port ${PORT:-3000}"
exec npm run start
