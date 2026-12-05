#!/usr/bin/env bash
# Nightly backup of the self-hosted MongoDB (envision-mongo).
#
#   bash scripts/mongo-backup.sh          # run once by hand
#
# Cron (03:00 IST = 21:30 UTC, the VPS runs on UTC):
#   30 21 * * * /bin/bash /opt/envision-lms/scripts/mongo-backup.sh >> /var/log/envision-mongo-backup.log 2>&1
#
# What it does:
#   1. mongodump of the LMS database, gzipped, into $BACKUP_DIR
#      (outside the repo checkout, so git and the Docker build never see it).
#   2. Checks the archive is a complete gzip file before keeping it.
#   3. Deletes local copies older than BACKUP_KEEP_DAYS (default 14).
#   4. If BACKUP_RCLONE_REMOTE is set in .env (e.g. "gdrive:envision-mongo-backups"),
#      copies the archive off the server with rclone and prunes remote copies
#      older than BACKUP_REMOTE_KEEP_DAYS (default 30).
#   5. Writes the time of the last good backup to $BACKUP_DIR/LAST_SUCCESS.
#
# A copy that stays on this VPS does not survive the VPS dying. Set up the
# off-site copy (docs/SELF-HOSTED-MONGO.md, "Off-site backups").
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

env_value() {
  # A missing key is normal (optional settings); don't let pipefail end the script.
  { grep -E "^$1=" .env 2>/dev/null || true; } | tail -1 | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//'
}

BACKUP_DIR="${BACKUP_DIR:-/var/backups/envision-mongo}"
DB_NAME="$(env_value MONGODB_DB)"; DB_NAME="${DB_NAME:-envision_chess}"
KEEP_DAYS="$(env_value BACKUP_KEEP_DAYS)"; KEEP_DAYS="${KEEP_DAYS:-14}"
REMOTE="$(env_value BACKUP_RCLONE_REMOTE)"
REMOTE_KEEP_DAYS="$(env_value BACKUP_REMOTE_KEEP_DAYS)"; REMOTE_KEEP_DAYS="${REMOTE_KEEP_DAYS:-30}"

STAMP="$(date -u +%Y%m%d-%H%M%S)"
FILE="${BACKUP_DIR}/${DB_NAME}-${STAMP}.archive.gz"

echo "==> $(date -u +%FT%TZ) backup of ${DB_NAME} starting"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

docker inspect -f '{{.State.Running}}' envision-mongo 2>/dev/null | grep -qx true \
  || { echo "!! envision-mongo is not running" >&2; exit 1; }

# The root password is read inside the container from its own environment, so
# it never appears on this host's command line.
docker exec envision-mongo sh -c \
  'mongodump --quiet -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --db "$1" --archive --gzip' \
  sh "$DB_NAME" > "${FILE}.part"

gzip -t "${FILE}.part" || { echo "!! archive failed the gzip check, keeping nothing" >&2; rm -f "${FILE}.part"; exit 1; }
mv "${FILE}.part" "$FILE"
chmod 600 "$FILE"
echo "    saved $FILE ($(du -h "$FILE" | cut -f1))"

find "$BACKUP_DIR" -maxdepth 1 -name "${DB_NAME}-*.archive.gz" -mtime +"$KEEP_DAYS" -print -delete | sed 's/^/    pruned /'
find "$BACKUP_DIR" -maxdepth 1 -name '*.part' -mmin +240 -delete

if [ -n "$REMOTE" ]; then
  command -v rclone >/dev/null 2>&1 || { echo "!! BACKUP_RCLONE_REMOTE is set but rclone is not installed" >&2; exit 1; }
  rclone copy "$FILE" "$REMOTE" --quiet
  rclone delete "$REMOTE" --min-age "${REMOTE_KEEP_DAYS}d" --include "${DB_NAME}-*.archive.gz" --quiet || true
  echo "    copied off-site to $REMOTE"
else
  echo "    WARNING: BACKUP_RCLONE_REMOTE is not set - this backup exists only on this VPS"
fi

date -u +%FT%TZ > "${BACKUP_DIR}/LAST_SUCCESS"
echo "==> backup done"
