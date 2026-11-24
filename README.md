# Rewise

Modern gym management platform built on **Next.js 16**, **Prisma** and **PostgreSQL**.

Rewise helps gym owners and reception staff manage members, memberships, attendance,
payments, reports and Excel exports from one fast, mobile-friendly dashboard.

## Features

- **Dashboard** — data-driven member counts, revenue, pending payments, attendance,
  expiring memberships, new registrations, birthdays and quick actions, with
  today / week / month / custom date filters.
- **Members** — registration, profiles, photographs, search and filters,
  membership / payment / attendance history, archival with financial safeguards.
- **Memberships** — configurable plans, renewals, expiry tracking and status badges.
- **Attendance** — manual check-in, QR check-in, daily and monthly reports.
- **Payments** — full and partial payments, payment history, receipts, methods and
  outstanding balances updated inside database transactions.
- **Reports & Excel export** — live workbook generated from PostgreSQL with member,
  membership, payment, balance and birthday data. No stale exports.
- **Backups** — timestamped PostgreSQL backups, retention policy, status panel and
  documented restore procedure.
- **Security** — NextAuth sessions, bcrypt passwords, server-side RBAC, rate limits,
  security headers, audit logging and soft archival of financial records.
- **Settings** — gym profile, currency (INR), plans, expiry warning period, staff
  accounts, backups and export.

WhatsApp messaging and AI/MCP integrations are intentionally disabled/removed. The
WhatsApp adapter code remains behind the `WHATSAPP_ENABLED` flag for future use.

## Requirements

- Node.js **≥ 24**
- PostgreSQL 14+
- npm **≥ 10**
- `pg_dump` and `pg_restore` on the host for backups (PostgreSQL client tools)

## Quick start

```bash
cp .env.example .env
# set DATABASE_URL, DIRECT_DATABASE_URL, NEXTAUTH_URL and NEXTAUTH_SECRET
npm ci
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Docker users can start a local PostgreSQL with `docker compose up -d postgres`.

## Environment variables

Copy `.env.example` → `.env`. Required:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection used by the app |
| `DIRECT_DATABASE_URL` | Direct connection for Prisma migrations |
| `NEXTAUTH_URL` | Public app URL |
| `NEXTAUTH_SECRET` | Session signing secret (`openssl rand -base64 32`) |

Backups: `BACKUP_DIR` (separate storage), `BACKUP_RETENTION_DAYS`,
`BACKUP_SCHEDULE_CRON`, `PG_DUMP_BIN`. Export: `EXPORT_DIR` (optional).
Branding: `NEXT_PUBLIC_APP_NAME` (default `Rewise`).

Never commit `.env` or production credentials.

## Excel export

Open **Dashboard → Export data**. Choose search, status, registration range, then
download all matching members or only the selected members. The workbook contains
Summary, Members, Memberships and Payments worksheets and is generated from the
database on each request, so it always reflects the latest records. Dates are
formatted as `DD-MM-YYYY`.

## Backups

```bash
npm run db:backup
npm run db:restore -- ./data/backups/rewise-20260101-020000.dump
```

Admins can also run a backup from **Settings → Backups** and review the last
success, failure and file list. Schedule the script on the host, for example:

```cron
0 2 * * * cd /srv/rewise && /usr/bin/node scripts/db-backup.mjs
```

Full instructions, retention and restore verification: [docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md).

## Validation

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Documentation

| Doc | Purpose |
| --- | --- |
| [docs/REWISE.md](docs/REWISE.md) | What changed, removed, added, database, deploy |
| [docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md) | Backup and restoration runbook |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Local setup and conventions |
| [docs/SECURITY.md](docs/SECURITY.md) | Security posture |
| [openapi/openapi.json](openapi/openapi.json) | HTTP API reference |

## License

[Apache License 2.0](LICENSE)
