#!/bin/sh
# Start-up for the app container: check data -> migrate -> seed from CSV -> serve -> say "Ready".
# The seed is idempotent (it truncates and reloads), so restarting is always safe.
set -e

PORT="${PORT:-3000}"
OPEN_AT="http://localhost:${APP_PORT:-3000}"

if [ "${SEED_ON_START:-true}" = "true" ] && [ ! -d "${DATA_DIR}/tables" ]; then
  echo ""
  echo "=================================================================="
  echo " The take-home data is missing: ${DATA_DIR}/tables was not found."
  echo ""
  echo " Fix: copy the take-home data/ folder (with tables/ and bonus/ in it)"
  echo " next to docker-compose.yml, so that data/tables/*.csv exists, then run"
  echo "     docker compose up --build"
  echo " The data is not in git on purpose: it must not be published."
  echo ""
  echo " The database keeps running: press Ctrl+C to stop, then start again."
  echo "=================================================================="
  echo ""
  exit 1
fi

echo "[start] 1/3 applying database migrations"
npm run --silent db:migrate

if [ "${SEED_ON_START:-true}" = "true" ]; then
  echo "[start] 2/3 loading and cleaning the CSVs from ${DATA_DIR} (every fix is logged in data_issues)"
  SEED_SUMMARY=short npm run --silent db:seed
else
  echo "[start] 2/3 SEED_ON_START is not true: keeping the data already in the database"
fi

echo "[start] 3/3 starting the app and working out December's score, plan and trend (under a minute)"
node node_modules/next/dist/bin/next start -p "$PORT" -H 0.0.0.0 &
APP_PID=$!
# Stop the app cleanly when Docker stops the container.
trap 'kill -TERM "$APP_PID" 2>/dev/null; wait "$APP_PID"; exit 0' TERM INT

# "Ready" only once the pre-warm is done: December's score, action plan, back-tests and score trend
# (the trend is warmed last, D-082). Before that the pre-warm keeps the CPU busy and a first page waits.
i=0
until wget -q -O /dev/null "http://127.0.0.1:${PORT}/api/score/trend?asOf=2026-12-15&month=2026-12" 2>/dev/null; do
  if ! kill -0 "$APP_PID" 2>/dev/null; then
    echo "[start] the app stopped while starting; see the lines above"
    exit 1
  fi
  i=$((i + 1))
  if [ "$i" -gt 300 ]; then
    echo "[start] still not answering after 10 minutes; see the lines above"
    break
  fi
  sleep 2
done

echo ""
echo "=================================================================="
echo " Ready: open ${OPEN_AT}"
echo "=================================================================="
echo ""
wait "$APP_PID"
