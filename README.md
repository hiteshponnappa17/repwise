# Repwise

Modern gym management platform built on **Next.js 16**, **Prisma** and **PostgreSQL**.

Repwise helps gym owners and reception staff manage members, memberships, attendance, payments, reports and Excel exports from one fast, mobile-friendly dashboard.

Designed to simplify everyday gym operations, Repwise provides a centralized platform for managing gym data, tracking business performance and maintaining reliable records.

## Features

- **Dashboard** — Data-driven member counts, revenue, pending payments, attendance, expiring memberships, new registrations, birthdays and quick actions, with today / week / month / custom date filters.
- **Members** — Registration, profiles, photographs, search and filters, membership / payment / attendance history, archival with financial safeguards.
- **Memberships** — Configurable plans, renewals, expiry tracking and status badges.
- **Attendance** — Manual check-in, QR check-in, daily and monthly reports.
- **Payments** — Full and partial payments, payment history, receipts, methods and outstanding balances updated inside database transactions.
- **Reports & Excel export** — Live workbook generated from PostgreSQL with member, membership, payment, balance and birthday data. No stale exports.
- **Backups** — Timestamped PostgreSQL backups, retention policy, status panel and documented restore procedure.
- **Security** — NextAuth sessions, bcrypt passwords, server-side RBAC, rate limits, security headers, audit logging and soft archival of financial records.
- **Settings** — Gym profile, currency (INR), plans, expiry warning period, staff accounts, backups and export.
- **Responsive UI** — Mobile-friendly interface designed for convenient access across desktop, tablet and mobile devices.
- **Data integrity** — Database transactions and safeguards to maintain consistent financial and membership records.

WhatsApp messaging and AI/MCP integrations are intentionally disabled/removed. The WhatsApp adapter code remains behind the `WHATSAPP_ENABLED` flag for future use.

## Technology Stack

| Technology | Purpose |
|---|---|
| Next.js 16 | Full-stack application framework |
| React 19 | User interface |
| TypeScript | Type-safe development |
| Prisma ORM 6 | Database access and management |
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

### 1. Clone the repository

```bash
git clone https://github.com/hiteshponnappa17/repwise.git
cd repwise
```

### 2. Install dependencies

```bash
npm ci
```

### 3. Configure environment variables

Copy the example environment file:

```bash
cp .env.example .env
```

Configure the following variables in `.env`:

- `DATABASE_URL`
- `DIRECT_DATABASE_URL`
- `NEXTAUTH_URL`
- `NEXTAUTH_SECRET`

Never commit actual environment secrets.

### 4. Generate Prisma Client

```bash
npx prisma generate
```

### 5. Initialize the database

For a new local development database:

```bash
npx prisma migrate dev
```

For an existing database with committed migrations:

```bash
npx prisma migrate deploy
```

### 6. Start the development server

```bash
npm run dev
```

Open:
demo of the full working website

https://rcojm017n1s2zy7u0dfbaaiu.sin.prisma.build/login

### Docker PostgreSQL

Docker users can start the local PostgreSQL instance with:

```bash
docker compose up -d postgres
```

## Environment Variables

Copy `.env.example` to `.env`.

### Required variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection used by the application |
| `DIRECT_DATABASE_URL` | Direct connection for Prisma migrations |
| `NEXTAUTH_URL` | Public application URL |
| `NEXTAUTH_SECRET` | Session signing secret |

Generate a secure authentication secret:

```bash
openssl rand -base64 32
```

### Backup variables

- `BACKUP_DIR` — Separate backup storage directory.
- `BACKUP_RETENTION_DAYS` — Backup retention period.
- `BACKUP_SCHEDULE_CRON` — Backup scheduling configuration.
- `PG_DUMP_BIN` — PostgreSQL dump executable.

### Export variable

- `EXPORT_DIR` — Optional export directory.

### Branding variable

- `NEXT_PUBLIC_APP_NAME` — Application name (default `Repwise`).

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

`docs/BACKUP_RESTORE.md`

## Prisma Compute Deployment

Repwise includes Prisma Composer configuration for deployment on Prisma Compute while retaining Prisma ORM 6 compatibility.

Deployment documentation:

`docs/PRISMA_COMPUTE_DEPLOY.md`

The deployment process covers:

- Prisma Composer configuration.
- Next.js standalone output.
- Production environment variables and secrets.
- Database connection configuration.
- Prisma migrations.
- Database backup and restoration.
- Local verification before deployment.

**Important:** Production must use a separately provisioned database. Never connect the production application to your local Docker PostgreSQL database.

Database migrations must be reviewed and applied explicitly using the production migration procedure documented in the deployment guide.

## Validation

Run the following commands before deployment:

### TypeScript

```bash
npm run typecheck
```

### ESLint

```bash
npm run lint
```

### Tests

```bash
npm test
```

### Production build

```bash
npm run build
```

## Documentation

| Document | Purpose |
|---|---|
| `docs/REPWISE.md` | What changed, removed, added, database and deployment |
| `docs/BACKUP_RESTORE.md` | Backup and restoration runbook |
| `docs/DEVELOPMENT.md` | Local setup and development conventions |
| `docs/SECURITY.md` | Security posture |
| `docs/PRISMA_COMPUTE_DEPLOY.md` | Prisma Compute deployment guide |
| `openapi/openapi.json` | HTTP API reference |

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
