#!/usr/bin/env bash
# One-shot deploy script for the Hostinger VPS.
# Run from the `lms/` directory:  bash scripts/deploy.sh
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

log() {
  echo "==> $*"
}

fail() {
  echo "!! $*" >&2
  exit 1
}

trap 'echo "!! Deploy failed near line ${LINENO}: ${BASH_COMMAND}" >&2' ERR

log "LMS deploy started from $(pwd)"

run_node_script() {
  local script="$1"
  # Host Node is only usable if it can resolve the driver. The app's
  # node_modules live inside the image, not in this checkout, so a VPS that
  # merely has Node installed still has to take the Docker path.
  if command -v node >/dev/null 2>&1 && node -e "require.resolve('mongodb')" >/dev/null 2>&1; then
    timeout 30 node "$script"
    return
  fi

  log "mongodb driver not available to host Node; running ${script} inside Docker..."
  timeout 90 docker run --rm \
    -e ENV_FILE=/app/.env \
    -v "$PWD:/app:ro" \
    -w /tmp/lms-check \
    node:20-alpine \
    sh -lc "npm install mongodb@6.8.0 --no-save --omit=dev --ignore-scripts >/tmp/npm-install.log && cp /app/${script} ./check-mongodb-access.cjs && node ./check-mongodb-access.cjs"
}

# 1. .env check
if [ ! -f .env ]; then
  echo "!! .env not found. Copy and fill it first:" >&2
  echo "   cp .env.example .env && nano .env"
  exit 1
fi

command -v docker >/dev/null 2>&1 || fail "Docker is not installed or not available in PATH."
docker compose version >/dev/null 2>&1 || fail "Docker Compose is not available."

# 2. Pull Stockfish if missing
if [ ! -s public/stockfish/stockfish.js ] || [ ! -s public/stockfish/stockfish.wasm ]; then
  log "Stockfish not found, fetching..."
  timeout 180 bash scripts/setup-assets.sh || fail "Stockfish setup did not finish within 3 minutes."
fi

# 2b. Self-hosted MongoDB passwords (docker-compose `mongo` service). Generated
# once, hex only so they never need URL-escaping in MONGODB_URI. They must exist
# before compose runs: the mongo service refuses to start without them.
ensure_env_secret() {
  local key="$1"
  if ! grep -qE "^${key}=.+" .env; then
    command -v openssl >/dev/null 2>&1 || fail "openssl is needed to generate ${key}"
    printf '\n%s="%s"\n' "$key" "$(openssl rand -hex 24)" >> .env
    log "Generated ${key} in .env"
  fi
}
ensure_env_secret MONGO_ROOT_PASSWORD
ensure_env_secret MONGO_APP_PASSWORD

# 3. Check database access before rebuilding
MONGODB_URI_VALUE="$(grep -E '^MONGODB_URI=' .env | tail -1 | cut -d= -f2- | tr -d '\"')"
if [[ "$MONGODB_URI_VALUE" == *"@envision-mongo:"* ]]; then
  # Self-hosted: the database is a container on the internal network, so the
  # throwaway checker container cannot reach it. Start it and wait for healthy.
  log "Starting self-hosted MongoDB (envision-mongo)..."
  docker compose up -d mongo
  for _ in $(seq 1 30); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' envision-mongo 2>/dev/null)" = healthy ] && break
    sleep 5
  done
  [ "$(docker inspect -f '{{.State.Health.Status}}' envision-mongo 2>/dev/null)" = healthy ]     || fail "envision-mongo is not healthy - check: docker logs envision-mongo"
  log "MongoDB (self-hosted) is healthy."
else
  run_node_script scripts/check-mongodb-access.cjs || fail "MongoDB Atlas check failed or timed out."
fi

# 4. Ensure shared docker network exists (Traefik / n8n network)
if ! docker network ls --format '{{.Name}}' | grep -qx root_default; then
  log "Creating 'root_default' docker network (shared with n8n + Traefik)"
  docker network create root_default
fi

# 5. Build & start
log "Building and starting envision-lms..."
docker compose up -d --build

# 5b. Reclaim disk. Every build leaves ~1.5 GB in the BuildKit cache (it
# reached 43 GB by Nov 2026). On this containerd image store the layers are
# "shared", so `--filter until=` and `--reserved-space` free nothing; only a
# full prune does. Do that once the disk passes 40%, so most deploys keep their
# cache and stay fast, and the occasional one after a prune rebuilds in full.
docker image prune -f >/dev/null || true
DISK_PCT="$(df --output=pcent / | tail -1 | tr -dc '0-9')"
if [ "${DISK_PCT:-0}" -ge 40 ]; then
  log "Disk at ${DISK_PCT}%: clearing Docker build cache..."
  docker builder prune -af >/dev/null || true
fi

# 6. Tail logs briefly to confirm boot
log "Tailing logs for 15s..."
( timeout 15 docker compose logs -f envision-lms || true )

APP_URL="$(grep -E '^NEXT_PUBLIC_APP_URL=' .env | tail -1 | cut -d= -f2- | tr -d '\"')"
if [ -z "$APP_URL" ]; then
  LMS_HOST_VALUE="$(grep -E '^LMS_HOST=' .env | tail -1 | cut -d= -f2- | tr -d '\"')"
  if [ -n "$LMS_HOST_VALUE" ]; then
    APP_URL="https://${LMS_HOST_VALUE}"
  fi
fi

log "Done. Visit ${APP_URL:-your configured LMS domain}"
echo "   (DNS A record must point at this VPS, Traefik will issue TLS automatically)"
