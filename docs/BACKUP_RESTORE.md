# Database backup and restore

Repwise stores all operational data in PostgreSQL. The backup job uses `pg_dump`
custom-format archives (compressed), writes them atomically and records status for
the admin panel.

## Requirements

- `pg_dump` / `pg_restore` installed on the backup host (same major version or newer
  than the server is recommended).
- `BACKUP_DIR` on storage that is **separate from the production database disk**
  (network share, object-storage mount, or another machine). A backup on the same
  disk does not protect against disk failure.
- `DATABASE_URL` or `DIRECT_DATABASE_URL` set for the job.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `BACKUP_DIR` | `./data/backups` | Destination directory |
| `BACKUP_RETENTION_DAYS` | `14` | Files older than this are pruned |
| `BACKUP_SCHEDULE_CRON` | `0 2 * * *` | Reference schedule (host cron) |
| `PG_DUMP_BIN` | `pg_dump` | Path to pg_dump |
| `PG_RESTORE_BIN` | `pg_restore` | Path to pg_restore |
| `PG_DUMP_CONTAINER` | empty | Run pg_dump inside this Docker container |
| `PG_RESTORE_CONTAINER` | empty | Run pg_restore inside this Docker container |
| `RESTORE_DATABASE_URL` | falls back to `DIRECT_DATABASE_URL`, then `DATABASE_URL` | Explicit restore target — always set this for drill/staging restores |

### Running without PostgreSQL client tools (Docker)

If the backup host has no `pg_dump`/`pg_restore`, point the scripts at a
container that runs a matching PostgreSQL version. The container must be able to
reach the `DATABASE_URL` host (use `localhost` when the database container
publishes the port):

```bash
PG_DUMP_CONTAINER=repwise-pg BACKUP_DIR=/mnt/repwise-backups npm run db:backup
PG_RESTORE_CONTAINER=repwise-pg \
  RESTORE_DATABASE_URL=postgresql://repwise:repwise@localhost:5432/repwise_restore \
  npm run db:restore -- /mnt/repwise-backups/repwise-20260101-020000.dump
```

> **Set `RESTORE_DATABASE_URL` for drills.** It takes precedence over
> `DIRECT_DATABASE_URL`/`DATABASE_URL`, which the script otherwise reads from
> `.env`. Before this was explicit, a drill that passed `DATABASE_URL` on the
> command line still restored into the live database configured in `.env` and
> reported success. The script now prints the sanitised target
> (`host:port/database`) before restoring — check that line every time.

In container mode the archive is streamed over stdin/stdout, so no host mount is
required. This mode was verified against a local `postgres:16-alpine` container:
backup, restore into a scratch database and row-count comparison all succeeded.

The directory contains:

- `repwise-YYYYMMDD-HHMMSS.dump` — complete archives
- `*.partial` — in-progress files (never treated as valid)
- `status.json` — last run, last success, last error, file list
- `backup.log` — timestamped run log

## Automatic daily backups

### Linux/macOS (cron)

```cron
0 2 * * * cd /srv/repwise && /usr/bin/node scripts/db-backup.mjs >> /var/log/repwise-backup.log 2>&1
```

### systemd timer

```ini
# /etc/systemd/system/repwise-backup.service
[Unit]
Description=Repwise PostgreSQL backup
[Service]
WorkingDirectory=/srv/repwise
EnvironmentFile=/srv/repwise/.env
ExecStart=/usr/bin/node scripts/db-backup.mjs

# /etc/systemd/system/repwise-backup.timer
[Unit]
Description=Daily Repwise backup
[Timer]
OnCalendar=*-*-* 02:00:00
Persistent=true
[Install]
WantedBy=timers.target
```

### Windows Task Scheduler

Program: `node`
Arguments: `scripts\db-backup.mjs`
Start in: `C:\path\to\repwise`

## Manual backup

Admin UI: **Settings → Backups → Back up now**.

CLI:

```bash
npm run db:backup
```

The command exits non-zero on failure and records the error in `status.json`.
A failed backup never affects member registration or payment transactions.

## Point-in-time recovery

Where the hosting provider supports PostgreSQL WAL archiving (managed Postgres,
self-hosted with `archive_mode=on`), enable it at the database layer and follow the
provider's PITR procedure. Repwise's dump-based backups complement PITR; they do not
replace it.

## Restore procedure

1. **Stop writes**: put the application in maintenance mode or stop the app.
2. **Take a fresh backup** of the current database.
3. Restore into a staging database first:

```bash
createdb repwise_restore
DATABASE_URL=postgresql://localhost/repwise_restore \
  npm run db:restore -- /mnt/repwise-backups/repwise-20260101-020000.dump
```

4. Verify:

```bash
psql postgresql://localhost/repwise_restore -c "select count(*) from \"Member\";"
psql postgresql://localhost/repwise_restore -c "select count(*) from \"Payment\";"
```

5. Point a staging app instance at the restored database and sign in; check members,
   memberships, payments and the dashboard totals.
6. Restore production:

```bash
npm run db:restore -- /mnt/repwise-backups/repwise-20260101-020000.dump
npx prisma migrate deploy
```

7. Start the application and verify login, member search and a payment record.

## Testing restores

Do not assume a created backup is recoverable. At least monthly, restore the newest
archive into a scratch database and verify row counts for `Member`, `Membership`,
`Payment` and `Attendance`, then record the result. Rotate the test database after
verification.

## Security

- Backups contain personal and financial data. Restrict filesystem access to the
  service account and encrypt storage at rest.
- Backup files are never served by the application API. The admin panel shows file
  names, timestamps and sizes only.
- Database credentials stay in environment variables and are never logged or
  included in archives.
