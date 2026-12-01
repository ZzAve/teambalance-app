#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

HEALTH_URL="http://localhost:8080/internal/actuator/health"
BACKEND_LOG="${BACKEND_LOG:-/tmp/teambalance-e2e-backend.log}"

port_open() { (exec 3<>"/dev/tcp/localhost/$1") 2>/dev/null && exec 3>&-; }

if ! port_open 5432; then
  echo "Postgres not detected on :5432 — starting docker compose infra"
  docker compose up -d
fi
for _ in $(seq 1 30); do
  port_open 5432 && break
  sleep 1
done
port_open 5432 || { echo "Postgres did not come up on :5432" >&2; exit 1; }

# --- Own database: the demo reset step drops every schema of its database, so e2e never shares dev's `teambalance` ---
E2E_DB=teambalance_e2e
run_psql() {
  if command -v psql >/dev/null 2>&1; then
    PGPASSWORD=teambalance psql -h localhost -U teambalance -d postgres -tAc "$1"
  else
    docker exec "$(docker ps -q --filter publish=5432 | head -n1)" psql -U teambalance -d postgres -tAc "$1"
  fi
}
# Port 5432 accepts TCP before Postgres accepts logins: retry for up to 30 s.
for _ in $(seq 1 30); do
  run_psql "SELECT 1" >/dev/null 2>&1 && break
  sleep 1
done
run_psql "SELECT 1" >/dev/null || { echo "Postgres on :5432 does not accept logins as teambalance (run make infra)" >&2; exit 1; }
if [ "$(run_psql "SELECT 1 FROM pg_database WHERE datname = '$E2E_DB'")" != "1" ]; then
  echo "Creating database $E2E_DB"
  run_psql "CREATE DATABASE $E2E_DB" >/dev/null
fi

if port_open 8080; then
  echo "Something is already listening on :8080 — stop it first (make e2e owns the backend)" >&2
  exit 1
fi

echo "Starting backend (e2e profile), logs: $BACKEND_LOG"
./gradlew :api:bootRun --args='--spring.profiles.active=e2e' >"$BACKEND_LOG" 2>&1 &
GRADLE_PID=$!

cleanup() {
  # bootRun's JVM is a child of the Gradle daemon, not of $GRADLE_PID — kill by port too.
  kill "$GRADLE_PID" 2>/dev/null || true
  lsof -ti tcp:8080 2>/dev/null | xargs kill 2>/dev/null || true
  wait "$GRADLE_PID" 2>/dev/null || true
}
trap cleanup EXIT

echo "Waiting for backend health at $HEALTH_URL"
for i in $(seq 1 120); do
  if curl -sf "$HEALTH_URL" >/dev/null; then
    echo "Backend healthy after ${i}s"
    break
  fi
  if ! kill -0 "$GRADLE_PID" 2>/dev/null; then
    echo "Backend process died during startup — last 50 log lines:" >&2
    tail -50 "$BACKEND_LOG" >&2
    exit 1
  fi
  if [ "$i" -eq 120 ]; then
    echo "Backend not healthy after 120s — last 50 log lines:" >&2
    tail -50 "$BACKEND_LOG" >&2
    exit 1
  fi
  sleep 1
done

cd app && npm run e2e:real
