#!/usr/bin/env bash
# Move the LMS database from MongoDB Atlas to the self-hosted envision-mongo.
# Runbook: docs/SELF-HOSTED-MONGO.md
#
#   bash scripts/mongo-migrate-from-atlas.sh rehearse   # no downtime: copy Atlas into
#                                                      # <db>_rehearsal, compare counts, time it
#   bash scripts/mongo-migrate-from-atlas.sh cutover    # DOWNTIME: stop app, copy, verify,
#                                                      # point .env at local, start app
#   bash scripts/mongo-migrate-from-atlas.sh rollback   # point the app back at Atlas
#
# Atlas is never written to. The Atlas URI is kept in .env as MONGODB_URI_ATLAS
# after cutover so rollback (and a last look at the old data) stays possible.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

MODE="${1:-}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/envision-mongo}"
LOCAL_HOST="envision-mongo:27017"

log() { echo "==> $*"; }
fail() { echo "!! $*" >&2; exit 1; }

env_value() {
  # A missing key is normal (optional settings); don't let pipefail end the script.
  { grep -E "^$1=" .env 2>/dev/null || true; } | tail -1 | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//'
}

# Replace (or append) KEY="value" in .env without touching any other line.
set_env_value() {
  local key="$1" value="$2" tmp
  tmp="$(mktemp .env.tmp.XXXXXX)"
  awk -v k="$key" -v v="$value" '
    BEGIN { done = 0 }
    $0 ~ "^" k "=" { if (!done) { print k "=\"" v "\""; done = 1 } ; next }
    { print }
    END { if (!done) print k "=\"" v "\"" }
  ' .env > "$tmp"
  chmod --reference=.env "$tmp" 2>/dev/null || chmod 600 "$tmp"
  mv "$tmp" .env
}

[ -f .env ] || fail ".env not found (run from the lms checkout on the VPS)"
DB_NAME="$(env_value MONGODB_DB)"; DB_NAME="${DB_NAME:-envision_chess}"
APP_PASSWORD="$(env_value MONGO_APP_PASSWORD)"
LOCAL_URI="mongodb://lms:${APP_PASSWORD}@${LOCAL_HOST}/${DB_NAME}?replicaSet=rs0&authSource=${DB_NAME}"

CURRENT_URI="$(env_value MONGODB_URI)"
ATLAS_URI="$(env_value MONGODB_URI_ATLAS)"
if [ -z "$ATLAS_URI" ] && [[ "$CURRENT_URI" != *"@${LOCAL_HOST}"* ]]; then
  ATLAS_URI="$CURRENT_URI"
fi

# Secrets go to docker exec through a private env file, never the command line.
ENV_FILE="$(mktemp)"
chmod 600 "$ENV_FILE"
# If cutover stops the app and then fails before switching .env, bring the app
# back up on Atlas whatever went wrong (functions called under `||` ignore set -e,
# so this trap is the one place that guarantees it).
APP_STOPPED=0
SWITCHED=0
on_exit() {
  rm -f "$ENV_FILE"
  if [ "$APP_STOPPED" = 1 ] && [ "$SWITCHED" = 0 ]; then
    echo "!! Cutover aborted - starting the app again on Atlas (nothing was switched)." >&2
    docker start envision-lms >/dev/null || echo "!! could not restart envision-lms - run: docker start envision-lms" >&2
  fi
}
trap on_exit EXIT
# mongodump refuses a database both in the URI path and in --db, so drop the
# path (auth for mongodb+srv comes from the SRV/TXT records, not the path).
ATLAS_URI_NO_DB="$(printf '%s' "$ATLAS_URI" | sed -E 's#^(mongodb(\+srv)?://[^/]+)/[^?]*#\1/#')"
printf 'ATLAS_URI=%s\nDB_NAME=%s\n' "$ATLAS_URI_NO_DB" "$DB_NAME" > "$ENV_FILE"

in_mongo() { docker exec -i --env-file "$ENV_FILE" envision-mongo bash -c "$1"; }

ROOT_LOCAL='mongosh --quiet -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin'

ensure_local_mongo() {
  [ -n "$APP_PASSWORD" ] && [ -n "$(env_value MONGO_ROOT_PASSWORD)" ] \
    || fail "MONGO_ROOT_PASSWORD / MONGO_APP_PASSWORD missing from .env - run scripts/deploy.sh first"
  log "Starting envision-mongo (if not running) and waiting for it to be healthy..."
  docker compose up -d mongo >/dev/null
  for _ in $(seq 1 30); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' envision-mongo 2>/dev/null)" = healthy ] && break
    sleep 5
  done
  [ "$(docker inspect -f '{{.State.Health.Status}}' envision-mongo)" = healthy ] \
    || fail "envision-mongo did not become healthy - check: docker logs envision-mongo"
  in_mongo 'mongodump --version >/dev/null && mongorestore --version >/dev/null' \
    || fail "mongodump/mongorestore are not in the mongo image"
  # Class credit deductions (src/lib/fees.ts) run in a transaction, which MongoDB
  # only allows on a replica set. Prove one commits before any data moves.
  in_mongo "$ROOT_LOCAL --eval '
    const s = db.getMongo().startSession();
    const c = s.getDatabase(\"txn_check\").getCollection(\"t\");
    db.getSiblingDB(\"txn_check\").createCollection(\"t\");
    s.startTransaction(); c.insertOne({ ok: 1 }); s.commitTransaction(); s.endSession();
    const n = db.getSiblingDB(\"txn_check\").t.countDocuments({});
    db.getSiblingDB(\"txn_check\").dropDatabase();
    if (n !== 1) quit(1);
  '" >/dev/null || fail "Transactions do not work on envision-mongo - credit deductions would fail. Check: docker logs envision-mongo"
  log "Transactions work (needed for class credit deductions)."
}

# Prints "collection count" lines, sorted, for one database.
COUNT_JS='db.getCollectionNames().filter(c => !c.startsWith("system.")).sort().forEach(c => print(c + " " + db.getCollection(c).countDocuments({})))'

atlas_counts() { in_mongo "mongosh --quiet \"\$ATLAS_URI\" --eval 'db = db.getSiblingDB(process.env.DB_NAME); $COUNT_JS'"; }
local_counts() { in_mongo "$ROOT_LOCAL --eval 'db = db.getSiblingDB(\"$1\"); $COUNT_JS'"; }

# Dump Atlas to a file on the host, then restore it into database $1.
copy_atlas_into() {
  local target="$1" stamp file started
  stamp="$(date -u +%Y%m%d-%H%M%S)"
  mkdir -p "$BACKUP_DIR"; chmod 700 "$BACKUP_DIR"
  file="${BACKUP_DIR}/atlas-${DB_NAME}-${stamp}.archive.gz"
  started=$(date +%s)
  log "Dumping Atlas ${DB_NAME} -> ${file} (Atlas Free throttles reads; this can take a while)..."
  in_mongo 'mongodump --quiet --uri "$ATLAS_URI" --db "$DB_NAME" --archive --gzip' > "$file"     || { echo "!! mongodump from Atlas failed" >&2; return 1; }
  gzip -t "$file" || { echo "!! Atlas dump is incomplete" >&2; return 1; }
  chmod 600 "$file"
  log "  dump done in $(( $(date +%s) - started ))s, $(du -h "$file" | cut -f1)"
  started=$(date +%s)
  log "Restoring into local database ${target}..."
  local rename=""
  [ "$target" = "$DB_NAME" ] || rename="--nsFrom \"\${DB_NAME}.*\" --nsTo \"${target}.*\""
  in_mongo "mongorestore --quiet -u root -p \"\$MONGO_INITDB_ROOT_PASSWORD\" --authenticationDatabase admin \
    --archive --gzip --drop --nsInclude \"\${DB_NAME}.*\" $rename" < "$file" \
    || { echo "!! mongorestore failed" >&2; return 1; }
  log "  restore done in $(( $(date +%s) - started ))s"
}

compare_counts() {
  local target="$1" a b
  a="$(atlas_counts)" || { echo "!! could not count Atlas documents" >&2; return 1; }
  b="$(local_counts "$target")" || { echo "!! could not count local documents" >&2; return 1; }
  [ -n "$a" ] || { echo "!! Atlas returned no collections" >&2; return 1; }
  if [ "$a" != "$b" ]; then
    echo "!! Document counts differ (Atlas vs local ${target}):" >&2
    diff <(echo "$a") <(echo "$b") >&2 || true
    return 1
  fi
  log "  counts match: $(echo "$a" | wc -l) collections, $(echo "$a" | awk '{s+=$2} END {print s}') documents"
}

case "$MODE" in
  rehearse)
    [ -n "$ATLAS_URI" ] || fail "No Atlas URI found in .env"
    ensure_local_mongo
    copy_atlas_into "${DB_NAME}_rehearsal"
    # The app keeps writing to Atlas during a rehearsal, so a small difference
    # in busy collections is expected here (cutover stops the app first).
    compare_counts "${DB_NAME}_rehearsal" || log "  (some drift is normal while the app is live)"
    log "Rehearsal done. The timings above are roughly the downtime cutover will need."
    log "Drop the rehearsal copy any time with: bash scripts/mongo-migrate-from-atlas.sh drop-rehearsal"
    ;;

  drop-rehearsal)
    ensure_local_mongo
    in_mongo "$ROOT_LOCAL --eval 'db.getSiblingDB(\"${DB_NAME}_rehearsal\").dropDatabase()'" >/dev/null
    log "Dropped ${DB_NAME}_rehearsal"
    ;;

  cutover)
    [[ "$CURRENT_URI" != *"@${LOCAL_HOST}"* ]] || fail "MONGODB_URI already points at the local database"
    [ -n "$ATLAS_URI" ] || fail "No Atlas URI found in .env"
    ensure_local_mongo
    cp -p .env ".env.before-mongo-$(date -u +%Y%m%d-%H%M%S)"

    log "Stopping envision-lms - the site is DOWN from here until the end of this script."
    APP_STOPPED=1
    docker stop envision-lms >/dev/null
    copy_atlas_into "$DB_NAME" || exit 1
    compare_counts "$DB_NAME" || exit 1

    log "Pointing .env at the local database (Atlas URI kept as MONGODB_URI_ATLAS)..."
    set_env_value MONGODB_URI_ATLAS "$ATLAS_URI"
    set_env_value MONGODB_URI "$LOCAL_URI"
    SWITCHED=1

    log "Starting envision-lms on the local database..."
    docker compose up -d --no-deps --no-build --force-recreate envision-lms >/dev/null
    for _ in $(seq 1 24); do
      docker exec envision-lms node -e "fetch('http://127.0.0.1:3000/api/time').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))" >/dev/null 2>&1 && break
      sleep 5
    done
    docker exec envision-lms node -e "fetch('http://127.0.0.1:3000/api/time').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))" >/dev/null 2>&1 \
      || fail "App did not answer after 2 minutes - check: docker logs envision-lms (rollback: $0 rollback)"
    sleep 10
    if docker logs --since 2m envision-lms 2>&1 | grep -iE "MongoServerError|MongoNetworkError|Authentication failed|ECONNREFUSED" | head -5 | grep -q .; then
      fail "App logs show database errors - check: docker logs envision-lms (rollback: $0 rollback)"
    fi
    log "Cutover done. The site is up on the self-hosted database."
    log "Next: sign in and check classrooms, fees and a live class; then set up the nightly backup cron."
    ;;

  rollback)
    [ -n "$ATLAS_URI" ] || fail "No MONGODB_URI_ATLAS in .env to roll back to"
    [[ "$CURRENT_URI" == *"@${LOCAL_HOST}"* ]] || fail "MONGODB_URI is not the local database - nothing to roll back"
    echo "!! Anything written since cutover exists only in the local database and will NOT be on Atlas."
    read -r -p "Type ROLLBACK to point the app back at Atlas: " answer
    [ "$answer" = ROLLBACK ] || fail "Not confirmed"
    cp -p .env ".env.before-rollback-$(date -u +%Y%m%d-%H%M%S)"
    set_env_value MONGODB_URI "$ATLAS_URI"
    docker compose up -d --no-deps --no-build --force-recreate envision-lms >/dev/null
    log "App restarted on Atlas. The local database is untouched."
    ;;

  *)
    sed -n '2,13p' "$0"
    exit 1
    ;;
esac
