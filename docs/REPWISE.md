# Repwise — transformation notes

This document describes how the existing gym management codebase was adapted into
**Repwise**, keeping the original architecture (Next.js App Router + Prisma + PostgreSQL)
and design language.

## 1. What was changed

- All product branding is now **Repwise**: metadata/title, PWA manifest, sidebar,
  login and auth screens, member portal, legal pages, email subject/from, receipts,
  notification copy, README and documentation.
- Branding is centralised in `src/lib/site-config.ts` and can be overridden with
  `NEXT_PUBLIC_APP_NAME`.
- Excel export headers, PDF/receipt headings and WhatsApp message templates no
  longer reference the old product or gym name.
- The dashboard now includes period filters (today / week / month / custom), real
  revenue, pending payments, attendance, new registrations and expired counts,
  birthdays, a welcome message and quick actions.
- Session cookie names and service worker cache were renamed to Repwise.
- Pre-existing TypeScript errors in payments and trainer commissions were fixed.

## 2. Features removed

- AI chat assistant, AI API routes, AI settings UI and agent workspace.
- LLM readiness inference and cohort briefs. Opportunity scoring remains
  deterministic and rules-based, with no external AI calls.
- MCP server, MCP API routes and agent client management UI/routes.
- AI SDK and Model Context Protocol dependencies.
- WhatsApp messaging was removed from the primary workflow: navigation, status
  button and reminder/campaign pages are hidden. The adapter code remains behind
  `WHATSAPP_ENABLED` so it can be enabled later.

No authentication, database, payment, attendance, membership or reporting
functionality was removed.

## 3. Features added

- **Export Data** section (`/dashboard/export`) with search, status, registration
  range, all-vs-selected export, Summary/Members/Memberships/Payments worksheets,
  `DD-MM-YYYY` dates and audit logging.
- **PostgreSQL backup service** (`scripts/db-backup.mjs`, `scripts/db-restore.mjs`)
  with timestamped dumps, atomic file replacement, retention, log and status files.
- **Admin Backups panel** in Settings with last success/failure and manual run.
- **Audit actions** for `export_generated` and `backup_created`.
- Dashboard period filter, quick actions, birthday reminders, attendance and
  registration progress cards.
- Unit tests for export date formatting and workbook contents.

## 4. Database changes

The existing Prisma models and relations were preserved. No destructive schema
changes were made. Repwise relies on the existing indexes and constraints for
member search, membership expiry, attendance and payment queries.

### Roles

The existing schema has no separate role table; roles are:

| App role | Stored as | Permissions |
| --- | --- | --- |
| Admin | `User.role = ADMIN` | Full access, settings, backups, exports, all reports |
| Staff | `User.role = SUB_ADMIN` | Day-to-day members, memberships, attendance, payments, exports |
| Trainer | `User.isTrainer = true` | Trainer views (assigned members, schedules); no admin settings or backups |
| Member | portal user (`/member`) | Own profile, membership and payments only |

Role checks are enforced server-side in route handlers and services, not only in
the UI.

The audit log is the existing `AuditLog` table; new action names are emitted by
the export and backup endpoints. Financial records continue to use the existing
payment and membership tables and are never rewritten by exports.

For an existing installation, apply migrations as usual:

```bash
npx prisma migrate deploy
npx prisma generate
```

## 5. Environment variables

See `.env.example`. New/changed:

| Variable | Default | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_NAME` | `Repwise` | Product name |
| `NEXT_PUBLIC_MARKETING_SITE_URL` | empty | Hides marketing links when empty |
| `WHATSAPP_ENABLED` | `false` | Re-enables WhatsApp routes/UI |
| `BACKUP_DIR` | `./data/backups` | Must be separate storage in production |
| `BACKUP_RETENTION_DAYS` | `14` | Backup retention |
| `BACKUP_SCHEDULE_CRON` | `0 2 * * *` | Documentation for host scheduler |
| `PG_DUMP_BIN` | `pg_dump` | PostgreSQL client binary |
| `PG_RESTORE_BIN` | `pg_restore` | PostgreSQL restore binary |
| `PG_DUMP_CONTAINER` | empty | Run pg_dump via `docker exec` (no local client tools) |
| `PG_RESTORE_CONTAINER` | empty | Run pg_restore via `docker exec` |
| `EXPORT_DIR` | `./data/exports` | Optional export snapshot folder |

AI-related variables were removed from the template and are no longer read.

## 6. Run locally

```bash
cp .env.example .env
npm ci
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Open <http://localhost:3000>. Create the first admin using the existing seed or
user provisioning flow (`npm run db:seed` in development).

The bundled installer CLI was renamed too: `packages/cli` is now `@repwise/cli`
(`npm run repwise:init`, `npx @repwise/cli doctor`), using the `repwise` database and
`repwise-pg` container created by `docker-compose.yml`.

## 7. Create backups

```bash
BACKUP_DIR=/mnt/repwise-backups npm run db:backup
```

Or use **Settings → Backups → Back up now** as an admin. See
[BACKUP_RESTORE.md](BACKUP_RESTORE.md).

## 8. Restore backups

Container mode (`PG_DUMP_CONTAINER` / `PG_RESTORE_CONTAINER`) was verified end to end
against a local `postgres:16-alpine` instance: the dump restored into a scratch
database with identical row counts for the core tables.

Restore into staging first:

```bash
createdb repwise_restore
DATABASE_URL=postgresql://localhost/repwise_restore npm run db:restore -- ./backups/repwise-YYYYMMDD-HHMMSS.dump
```

Verify row counts and sign in, then restore production during a maintenance window.
Never overwrite production without a fresh backup.

## 9. Export Excel data

1. Sign in as admin or staff with member access.
2. Open **Export data** in the sidebar.
3. Optionally filter by search, status and registration dates.
4. Click **Download all matching** or select rows and **Download selected**.

Each request queries PostgreSQL directly, so the workbook always represents the
current data. Exports are audited and protected by role checks.

## 10. Deploy

Any Node 24 host with PostgreSQL works:

```bash
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build
npm start
```

On Vercel use `npm run vercel-build`. Configure `DATABASE_URL`,
`DIRECT_DATABASE_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `CRON_SECRET` and
`NEXT_PUBLIC_APP_NAME=Repwise`.

Important for backups: serverless platforms do not ship `pg_dump`. Run the backup
script on a host with the PostgreSQL client tools and mount `BACKUP_DIR` on
separate storage; expose status to admins through the Settings panel.

## Performance notes

- Server-side pagination and filtering remain in place for members, payments and
  attendance.
- Export aggregates payments, membership totals and attendance with grouped
  queries rather than per-member queries.
- Dashboard metrics use cached aggregate queries (60 s revalidation) scoped by gym.
- Audit logging is best-effort and never rolls back member or payment operations.
