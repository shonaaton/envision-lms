# Self-hosted MongoDB on the VPS

The LMS database moved off **MongoDB Atlas Free** to a MongoDB container on the
same VPS as the app (`envision-mongo`, defined in `docker-compose.yml`).

**Why:** Atlas Free caps the database at 100 operations per second and throttles
data transfer. One live class already goes over the cap, and the throttling made
/classrooms take 10 to 90 seconds. On the VPS there is no cap, a query takes
under a millisecond instead of a trip to Atlas, and it costs nothing extra.

**What we now own:** backups, and the database going down if the VPS does. See
"Off-site backups", which must be set up.

| Piece | Where |
|---|---|
| Database container | `envision-mongo` (image `mongo:8.0`), internal Docker network only, no public port |
| Data | Docker volume `envision-lms_mongo_data` |
| Replica-set key | Docker volume `envision-lms_mongo_config` (generated on first boot) |
| Passwords | `.env`: `MONGO_ROOT_PASSWORD` (admin), `MONGO_APP_PASSWORD` (app user `lms`, read/write on `envision_chess` only) |
| App connection | `.env` `MONGODB_URI="mongodb://lms:<MONGO_APP_PASSWORD>@envision-mongo:27017/envision_chess?replicaSet=rs0&authSource=envision_chess"` |
| Old Atlas URI | `.env` `MONGODB_URI_ATLAS`, kept for rollback |
| Backups | `/var/backups/envision-mongo/` (+ off-site via rclone), `scripts/mongo-backup.sh` |
| Migration | `scripts/mongo-migrate-from-atlas.sh rehearse / cutover / rollback` |

It runs as a **single-node replica set** (`rs0`) because `src/lib/fees.ts` uses a
transaction, and MongoDB only allows transactions on a replica set. Its memory
cache is capped at 1 GB and the container at 2 GB.

---

## Moving from Atlas (one time)

Run every step on the VPS, as root, from `/opt/envision-lms`.

### 1. Get the code and add swap (no downtime)

```bash
cd /opt/envision-lms
git pull
bash scripts/setup-swap.sh
```

### 2. Start the database (no downtime)

```bash
bash scripts/deploy.sh
```

On its first run, `deploy.sh` generates `MONGO_ROOT_PASSWORD` and
`MONGO_APP_PASSWORD` in `.env`. It then builds and starts everything, including
the empty `envision-mongo`. The app keeps using Atlas, because `MONGODB_URI` has
not changed.

Check the database container:

```bash
docker ps --filter name=envision-mongo      # STATUS should say (healthy) within a minute
docker logs envision-mongo 2>&1 | grep -i "created user lms"
```

### 3. Rehearse the copy (no downtime)

```bash
bash scripts/mongo-migrate-from-atlas.sh rehearse
```

This copies Atlas into a separate local database, `envision_chess_rehearsal`,
and compares the document count of every collection. Small differences in busy
collections are normal, because the app is still writing to Atlas while the
copy runs. **Note the dump and restore times:** they tell you how long the real
cutover will be down. Atlas Free throttles reads, so the dump may be slow.

When you're happy with it:

```bash
bash scripts/mongo-migrate-from-atlas.sh drop-rehearsal
```

### 4. Cutover (DOWNTIME, roughly the rehearsal's dump + restore time)

Pick a time with no live classes and no tournament. The 5-minute demo-reminder
cron will fail during the window, which is harmless: it runs again after.

```bash
bash scripts/mongo-migrate-from-atlas.sh cutover
```

The script:
1. backs up `.env` to `.env.before-mongo-<time>`
2. stops `envision-lms` (the site goes down)
3. dumps Atlas to `/var/backups/envision-mongo/atlas-…archive.gz` (this file
   is also your snapshot of the last Atlas state)
4. restores it locally and compares every collection's count with Atlas
5. rewrites `MONGODB_URI` to the local database and keeps the old value as
   `MONGODB_URI_ATLAS`
6. starts the app and checks that it answers and logs no database errors

If anything fails before step 5, the app is started again **on Atlas**
automatically, and nothing has changed.

### 5. Check the site

Sign in as admin and open: Dashboard, /classrooms, Fees → Invoices, a student
profile. Then open a live class (or a test classroom) and confirm it is quick.

### 6. Turn on the nightly backup

```bash
bash scripts/mongo-backup.sh                       # one run by hand: must end "backup done"
( crontab -l; echo '30 21 * * * /bin/bash /opt/envision-lms/scripts/mongo-backup.sh >> /var/log/envision-mongo-backup.log 2>&1' ) | crontab -
```

21:30 UTC is 03:00 IST.

### 7. After one good week

- Keep the Atlas cluster untouched for a week, as a fallback. Then pause it or
  delete it in the Atlas website.
- Anything else that connects to Atlas directly must be pointed at the new
  database first. Nothing in this repo's cron or n8n workflows does as of
  2026-12-06, but check any outside tool you have added since.

---

## Rollback

```bash
bash scripts/mongo-migrate-from-atlas.sh rollback
```

This points the app back at Atlas. **Anything written after cutover exists only
in the local database.** That is fine within minutes of cutover, but costly days
later. The local database is not touched, so it can still be copied back.

---

## Off-site backups (must be set up)

A backup that lives only on this VPS is lost if the VPS is. `mongo-backup.sh`
copies each backup off the server with **rclone** once `BACKUP_RCLONE_REMOTE` is
set in `.env`.

Google Drive example. Signing in to Google needs a browser, which the VPS does
not have, so the sign-in happens on your PC:

1. On the VPS: `curl https://rclone.org/install.sh | bash`
2. On your PC: install rclone from rclone.org and run `rclone authorize "drive"`.
   Sign in with the Google account that should hold the backups. Copy the token
   it prints.
3. On the VPS: run `rclone config`, choose new remote, name it `gdrive`, type
   `drive`, scope `drive.file`, answer **No** to "auto config", and paste the
   token.
4. Add to `.env`:
   ```env
   BACKUP_RCLONE_REMOTE="gdrive:envision-mongo-backups"
   ```
5. Run `bash scripts/mongo-backup.sh` and check that the file appears in Drive.

Other settings, all optional: `BACKUP_KEEP_DAYS` (local copies kept, default
14) and `BACKUP_REMOTE_KEEP_DAYS` (off-site, default 30). Any rclone remote
works, for example Backblaze B2 or S3.

**Check that backups are running:** `cat /var/backups/envision-mongo/LAST_SUCCESS`
should show today's or yesterday's date. Errors are in
`/var/log/envision-mongo-backup.log`.

## Restoring a backup

```bash
# A whole backup over the live database (stop the app first).
docker stop envision-lms
docker exec -i envision-mongo sh -c 'mongorestore -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --archive --gzip --drop' \
  < /var/backups/envision-mongo/envision_chess-YYYYMMDD-HHMMSS.archive.gz
docker start envision-lms
```

To look at old data without touching live data, restore into another database
name by adding `--nsFrom 'envision_chess.*' --nsTo 'envision_chess_restore.*'`.

## Everyday commands

```bash
docker exec -it envision-mongo sh -c 'mongosh -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin envision_chess'
docker stats envision-mongo --no-stream     # memory / CPU
docker logs --tail 100 envision-mongo
```

**Never** run `docker compose down -v` or `docker volume rm envision-lms_mongo_data`:
both delete the database.
