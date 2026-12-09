#!/usr/bin/env bash
# Re-records the landing-page clips (www/clips/) from the current app: a throwaway Postgres, the API with
# the demo team (dev,e2e), a production build of the SPA, then www/record-clips.mjs. Args pass through,
# e.g. `scripts/www-clips.sh attend` records only that clip. Commit www/clips/ afterwards.
set -euo pipefail

cd "$(dirname "$0")/.."

PG_PORT="${CLIPS_PG_PORT:-5434}"
PG_CONTAINER=teambalance-www-clips-pg
HEALTH_URL="http://localhost:8080/internal/actuator/health"
LOG_DIR="$(mktemp -d)"

port_open() { (exec 3<>"/dev/tcp/localhost/$1") 2>/dev/null && exec 3>&-; }

command -v ffmpeg >/dev/null || { echo "ffmpeg is missing (brew install ffmpeg)" >&2; exit 1; }
command -v cwebp >/dev/null || { echo "cwebp is missing (brew install webp)" >&2; exit 1; }
# The API must be on 8080 (the Vite preview proxy) and the SPA on 5173 (the dev profile's frontend URL,
# where the fake Bunq connect returns to).
for port in 8080 5173 "$PG_PORT"; do
  if port_open "$port"; then echo "Something is already listening on :$port; stop it first" >&2; exit 1; fi
done

cleanup() {
  # bootRun's JVM is a child of the Gradle daemon, not of the Gradle client: kill by port too.
  kill "${GRADLE_PID:-}" "${PREVIEW_PID:-}" 2>/dev/null || true
  lsof -ti tcp:8080 2>/dev/null | xargs kill 2>/dev/null || true
  lsof -ti tcp:5173 2>/dev/null | xargs kill 2>/dev/null || true
  docker rm -f "$PG_CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup EXIT

# A database of its own: the recorder renames the demo team's positions, types and events per language.
echo "Starting Postgres on :$PG_PORT"
docker rm -f "$PG_CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$PG_CONTAINER" -p "$PG_PORT:5432" \
  -e POSTGRES_DB=teambalance -e POSTGRES_USER=teambalance -e POSTGRES_PASSWORD=teambalance postgres:17-alpine >/dev/null
for _ in $(seq 1 30); do
  docker exec "$PG_CONTAINER" pg_isready -U teambalance -d teambalance >/dev/null 2>&1 && break
  sleep 1
done

echo "Starting the API (dev,e2e), log: $LOG_DIR/api.log"
SPRING_DATASOURCE_URL="jdbc:postgresql://localhost:$PG_PORT/teambalance" \
  ./gradlew :api:bootRun --args='--spring.profiles.active=dev,e2e' >"$LOG_DIR/api.log" 2>&1 &
GRADLE_PID=$!

# Built while the API starts. VITE_API_URL is emptied so the build calls its own origin, not production.
echo "Building the SPA, log: $LOG_DIR/build.log"
./gradlew -q :api:wirespec-typescript >"$LOG_DIR/build.log" 2>&1
(cd app && VITE_API_URL= npx vite build >>"$LOG_DIR/build.log" 2>&1) || { tail -30 "$LOG_DIR/build.log" >&2; exit 1; }
(cd app && npx vite preview --port 5173 --strictPort >"$LOG_DIR/preview.log" 2>&1) &
PREVIEW_PID=$!

for i in $(seq 1 180); do
  curl -sf "$HEALTH_URL" >/dev/null && break
  if ! kill -0 "$GRADLE_PID" 2>/dev/null || [ "$i" -eq 180 ]; then
    echo "The API did not come up; last 50 log lines:" >&2
    tail -50 "$LOG_DIR/api.log" >&2
    exit 1
  fi
  sleep 1
done
for _ in $(seq 1 30); do port_open 5173 && break; sleep 1; done

node www/record-clips.mjs "$@"
echo "Done. Check the clips (make www-serve) and commit www/clips/."
