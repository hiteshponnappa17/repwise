# Repwise

Modern gym management platform built on **Next.js 16**, **Prisma** and **PostgreSQL**.

Repwise helps gym owners and reception staff manage members, memberships, attendance, payments, reports and Excel exports from one fast, mobile-friendly dashboard.

Designed to simplify everyday gym operations, Repwise provides a centralized platform for managing gym data, tracking business performance and maintaining reliable records.

## Features

- **Dashboard** — data-driven member counts, revenue, pending payments, attendance, expiring memberships, new registrations, birthdays and quick actions, with today / week / month / custom date filters.
- **Members** — registration, profiles, photographs, search and filters, membership / payment / attendance history, archival with financial safeguards.
- **Memberships** — configurable plans, renewals, expiry tracking and status badges.
- **Attendance** — manual check-in, QR check-in, daily and monthly reports.
- **Payments** — full and partial payments, payment history, receipts, methods and outstanding balances updated inside database transactions.
- **Reports & Excel export** — live workbook generated from PostgreSQL with member, membership, payment, balance and birthday data. No stale exports.
- **Backups** — timestamped PostgreSQL backups, retention policy, status panel and documented restore procedure.
- **Security** — NextAuth sessions, bcrypt passwords, server-side RBAC, rate limits, security headers, audit logging and soft archival of financial records.
- **Settings** — gym profile, currency (INR), plans, expiry warning period, staff accounts, backups and export.
- **Responsive UI** — mobile-friendly interface designed for convenient access across desktop, tablet and mobile devices.
- **Data integrity** — database transactions and safeguards to maintain consistent financial and membership records.

WhatsApp messaging and AI/MCP integrations are intentionally disabled/removed. The WhatsApp adapter code remains behind the `WHATSAPP_ENABLED` flag for future use.

## Technology Stack

| Technology | Purpose |
| --- | --- |
| Next.js 16 | Full-stack application framework |
| React | User interface |
| TypeScript | Type-safe development |
| Prisma ORM | Database access and management |
| PostgreSQL | Relational database |
| NextAuth | Authentication and sessions |
| bcrypt | Password hashing |
| Excel generation | Reports and data exports |
| Node.js | Runtime environment |

## Requirements

- Node.js **≥ 24**
- PostgreSQL 14+
- npm **≥ 10**
- `pg_dump` and `pg_restore` on the host for backups (PostgreSQL client tools)

## Quick Start

Clone the repository:

```bash
git clone https://github.com/hiteshponnappa17/repwise.git
cd repwise
```

Install dependencies and configure the environment:

```bash
cp .env.example .env
```

Set `DATABASE_URL`, `DIRECT_DATABASE_URL`, `NEXTAUTH_URL` and `NEXTAUTH_SECRET` in `.env`.

Install dependencies and initialize the database:

```bash
npm ci
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Docker users can start a local PostgreSQL instance with:

```bash
docker compose up -d postgres
```

## Environment Variables

Copy `.env.example` → `.env`.

Required:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection used by the app |
| `DIRECT_DATABASE_URL` | Direct connection for Prisma migrations |
| `NEXTAUTH_URL` | Public app URL |
| `NEXTAUTH_SECRET` | Session signing secret (`openssl rand -base64 32`) |

Backups:

- `BACKUP_DIR` — separate backup storage directory.
- `BACKUP_RETENTION_DAYS` — backup retention period.
- `BACKUP_SCHEDULE_CRON` — backup scheduling configuration.
- `PG_DUMP_BIN` — PostgreSQL dump executable.

Export:

- `EXPORT_DIR` — optional export directory.

Branding:

- `NEXT_PUBLIC_APP_NAME` — application name (default `Repwise`).

Never commit `.env` or production credentials.

## Excel Export

Open **Dashboard → Export data**.

Choose search, status and registration range, then download all matching members or only the selected members.

The workbook contains:

- Summary
- Members
- Memberships
- Payments

The workbook is generated from the database on each request, so it always reflects the latest records.

Dates are formatted as `DD-MM-YYYY`.

## Backups

Run database backups manually:

```bash
npm run db:backup
```

Restore a database backup:

```bash
npm run db:restore -- ./data/backups/repwise-20260101-020000.dump
```

Admins can also run a backup from **Settings → Backups** and review the last success, failure and file list.

Schedule the backup script on the host, for example:

```cron
0 2 * * * cd /srv/repwise && /usr/bin/node scripts/db-backup.mjs
```

Full instructions, retention and restore verification:

[docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md).

## Validation

Run the following commands before deployment:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Documentation

| Document | Purpose |
| --- | --- |
| [docs/REWISE.md](docs/REWISE.md) | What changed, removed, added, database and deployment |
| [docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md) | Backup and restoration runbook |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Local setup and development conventions |
| [docs/SECURITY.md](docs/SECURITY.md) | Security posture |
| [openapi/openapi.json](openapi/openapi.json) | HTTP API reference |

## Project Goals

Repwise aims to make gym management simpler, more organized and more reliable by providing:

- Centralized member and membership management.
- Accurate payment and attendance tracking.
- Easy access to business reports.
- Reliable database backups and recovery.
- Secure staff access and role-based permissions.
- A responsive interface for everyday gym operations.

## License

[Apache License 2.0](LICENSE)
