# Prisma Compute deployment (Prisma Composer)

How this app is declared for [Prisma Compute](https://www.prisma.io/docs/compute) with
[Prisma Composer](https://www.prisma.io/docs/composer), what is already configured, and the
steps that still need a human (an account, a database, an approval).

Nothing here has been deployed. The production database has not been touched.

## What is configured

| File | Purpose |
| --- | --- |
| `module.ts` | The Composer app: one `web` service plus a `rawPostgres()` database named `database`, wired as `deps.db`. |
| `src/service.ts` | The Next.js service declaration: `nextjs({ module, appDir: ".." })`, `deps: { db: rawPostgres() }`. |
| `prisma.composer.config.ts` | The Prisma CLI's `composer` section: entry `./module.ts`, extensions `prismaCloud({ region })` + `nextjsBuild()`, state `prismaState()`, wrapped in `definePrismaConfig`. Not named `prisma.config.ts` — see below. |
| `next.config.ts` | `output: "standalone"` (required by Compute) plus tracing excludes for `sharp` / `@next/swc` / `@img`. |
| `src/lib/prisma-env.ts` | `getRuntimeDatabaseUrl()` now falls back to the Composer-injected `COMPOSER_*_DB_URL` when `DATABASE_URL` is absent. |

Why `rawPostgres()` and not `postgres()`: the app keeps its **Prisma ORM 6** client and its
`prisma/schema.prisma`. `postgres(contract)` would replace both with Composer's Prisma ORM 8
data contracts and take over migrations. `rawPostgres()` only supplies a connection string, so
Prisma 6 compatibility, the existing schema, all queries and every migration stay exactly as
they are. The trade-off: the deploy does **not** apply migrations to this database (see
[Migrations](#migrations)).

## Commands

```bash
npm run build              # next build -> .next/standalone (strips bundled .env files)
npm run composer:dev       # npx prisma@latest dev --config prisma.composer.config.ts
npm run composer:deploy    # npx prisma@latest deploy --config prisma.composer.config.ts
```

The config lives at `prisma.composer.config.ts`, not the documented `prisma.config.ts`,
because Prisma 6's own CLI (still the one behind `npm run db:*`, `postinstall` and `prisma
generate`) cannot parse a Prisma 8 config file: pointing it at `prisma.config.ts` fails with
`Failed to parse syntax of config file`, which broke `prisma generate` until the file was
renamed. `--config` points the Prisma 8 CLI at it explicitly.

Two dev dependencies exist purely for the deploy engine and must stay pinned to the Composer
release: `@effect/platform-node@4.1.4` and `effect@4.1.4`. With a newer `effect` hoisted
(4.1.6), `prisma deploy` dies with `Alchemy could not deploy the app. Unable to get redacted
value` after creating resources — a cross-version `Redacted` mismatch, not a config error.

The Composer CLI is Prisma 8, which is newer than the app's Prisma 6. It is invoked through
`npx prisma@latest` on purpose: installing Prisma 8 in `devDependencies` would replace the
`prisma` binary that `postinstall` runs `prisma generate` with, and Prisma 8 no longer
generates the `prisma-client-js` client this app uses.

`prisma.config.ts` therefore wraps its default export in `definePrismaConfig` imported from
`@prisma/cli-engine` (pinned to `0.10.4`, the version `@prisma/composer` already resolves).
The Prisma 8 CLI refuses any config without that wrapper's version marker
(`CLI.CONFIG_MISSING_MARKER`), while Prisma 6's own `defineConfig` is unusable here: it
rebuilds the object from a fixed key list and silently drops `composer`. `definePrismaConfig`
is a generic pass-through, so the same file satisfies both CLIs. Keep the `@prisma/cli-engine`
pin in step with `@prisma/composer` when either is upgraded.

## Local verification: known blocker (Windows)

Composer's local `dev` command **does not support Windows yet** (Composer limitations page:
"Windows is not supported yet for local development (`dev`)"). On this Windows machine
`npm run composer:dev` reaches the config, accepts it, and then stops with exactly:

```
✘ [DEV.PLATFORM_UNSUPPORTED] local dev is not supported on Windows yet.
  docs: https://www.prisma.io/docs/cli/error-reference/DEV.PLATFORM_UNSUPPORTED
```

That is the platform limit, not a configuration error — the config is parsed and validated
before this point. What *was* verified locally without the platform:

- `assemble()` from `@prisma/composer/nextjs/control`, the exact function the deploy uses,
  produced `.prisma-composer/artifacts/repwise.web` (`bundle/server.js`, `main.mjs`, 136 MB)
  from the app's own `src/service.ts` build descriptor, with `.next/static` and `public` copied.
- That packaged `bundle/server.js` booted in production mode on port 3010 with **only**
  `COMPOSER_WEB_DB_URL` set (no `DATABASE_URL`, no `DIRECT_DATABASE_URL`): `/login` 200,
  `/manifest.webmanifest` 200, `/dashboard` 307 to the login redirect (middleware intact).
- The full app ran against the local Docker database through `next dev` and passed the signed-in
  module checks (see the results table at the end of this file).

To exercise the Composer path end to end, run on macOS/Linux or WSL:

```bash
npm ci
npm run build
npm run composer:dev
# then, from a second shell, open the URL `dev` printed and sign in
```

## Environment variables and secrets

Two decisions keep this app's configuration as it is:

1. **The database is not an environment variable.** Composer provisions it and injects
   `COMPOSER_<...>_DB_URL`; `getRuntimeDatabaseUrl()` prefers it. No production connection
   string is stored in the repo or in a project variable.
2. **Everything else stays in `process.env`**, unchanged, because 40+ modules already read it
   (NextAuth, RBAC, tenant scoping, Razorpay, WhatsApp, Supabase, Inngest). Compute injects a
   project's environment variables into its deployments, so no code rewrite is needed and no
   security control is weakened.

Production values are stored in Prisma Compute, never in this repo. They are write-only after
upload (no read-back, not even from the Console), so keep the source of truth in your own
secret manager.

```bash
# 1. Fill .env.production from .env.production.example (never commit it).
# 2. Upload names + values in one shot, scoped to production.
npx prisma project env add --file .env.production --role production
# 3. Confirm the names landed (values are never returned).
npx prisma project env list --role production
```

`.` `.env.production` must be git-ignored. `.env.example` is not affected: local development
keeps working exactly as before.

### Required for the app to boot in production

`assertProductionEnv()` (`src/lib/security/env.ts`) refuses to start when these are wrong:

| Variable | Notes |
| --- | --- |
| `NEXTAUTH_URL` | Must be `https://…`. Use the URL Compute prints for the service. If the service is later given a custom domain, update this and redeploy. |
| `NEXTAUTH_SECRET` | ≥16 chars, random (`openssl rand -base64 32`). Rotating it signs every session out. |
| `CRON_SECRET` | Required by `/api/cron/*` routes. |
| Database | Not a variable **unless** you choose to point the service at your own Postgres; then set `DATABASE_URL` and it takes precedence over the Composer database. |

`ALLOW_DEMO_ACCOUNT_AUTO_LINK` must not be `"true"` in production.

### Optional integrations

`QR_SECRET`, `GOOGLE_CLIENT_ID`/`SECRET`, `GITHUB_CLIENT_ID`/`SECRET`, `RAZORPAY_*`,
`META_WABA_*` / `WHATSAPP_*`, `RESEND_API_KEY` / `EMAIL_FROM`, `SUPABASE_*`, `INNGEST_*`,
`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `PROTECTED_ADMIN_PHONE_MAP`, `MEMBER_PROTECTION_ENABLED`.
Unset optional values simply disable their feature, exactly as they do locally.

`NEXT_PUBLIC_*` values are inlined into the browser bundle at **build** time, not deploy time.

## Migrations

Composer applies migrations only for a `postgres()` (Prisma ORM contract) database. This app
uses `rawPostgres()` and Prisma 6 migrations in `prisma/migrations`, so you apply them.

Run this once against the new Prisma Postgres database, **after** the first deploy has created
it (or earlier against a database you created with `npx create-db@latest`):

```bash
# The connection string comes from the Prisma Console for that database.
# Never commit it; pass it inline or through your shell's secret store.
export DATABASE_URL="postgresql://…"       # Prisma Postgres URL
export DIRECT_DATABASE_URL="$DATABASE_URL" # schema.prisma declares this datasource field
npx prisma migrate deploy --schema prisma/schema.prisma
npx prisma migrate status --schema prisma/schema.prisma   # expect "Database schema is up to date"
```

`DIRECT_DATABASE_URL` is only needed while generating/migrating; the deployed app uses the
Composer-injected URL.

### Moving existing data to Prisma Postgres (safe procedure)

Prisma Postgres is a managed database: it has no superuser, so a full `pg_dump`-with-ownership
restore is not appropriate. Use schema-from-migrations + data-only restore.

1. **Back up the source first** (read-only, safe):
   ```bash
   pg_dump "$LOCAL_DATABASE_URL" --format=custom --file=repwise-before-move.dump
   # or, without local psql tooling:
   MSYS_NO_PATHCONV=1 docker exec repwise-pg pg_dump -U repwise -d repwise -Fc > repwise-before-move.dump
   ```
2. **Apply the schema** to the target with `prisma migrate deploy` (above).
3. **Copy data only**, in foreign-key order, with ownership and privileges excluded:
   ```bash
   pg_dump "$LOCAL_DATABASE_URL" --data-only --disable-triggers --no-owner --no-acl \
     --format=plain --file=repwise-data.sql
   psql "$PRISMA_POSTGRES_URL" -v ON_ERROR_STOP=1 -f repwise-data.sql
   ```
   `--disable-triggers` needs superuser on some servers; if it is refused, restore table groups
   in FK order instead (`Gym`, `User`, `Plan`, `Member`, `Membership`, `Payment`, `Bill`, …) and
   check the constraints afterwards.
4. **Verify before switching traffic**:
   ```bash
   psql "$PRISMA_POSTGRES_URL" -c 'select count(*) from "Member";'
   psql "$PRISMA_POSTGRES_URL" -c 'select count(*) from "Payment";'
   npx prisma migrate status --schema prisma/schema.prisma
   ```
   Compare the counts with the source, then sign in on a preview deployment and open Members,
   Payments, Renewals and an export.
5. **Keep the source untouched** until the preview has been checked. Rolling back is simply
   pointing the app back at the old database; no data is deleted by any step above.

For a rehearsable dry run, repeat steps 2–4 against a throwaway database created with
`npx create-db@latest` and delete it afterwards.

### Backups on Compute

`npm run db:backup` shells out to `pg_dump`, which does not exist on Compute, and writes to
`BACKUP_DIR` — an ephemeral filesystem. Both the in-app backup panel and the cron route are
therefore **not usable on Compute as configured**. Use the Prisma Postgres backup/restore
offered in the Console, or add a Composer `bucket()` plus a scheduled job later. This is a
follow-up, not something to switch on blind.

## Runtime differences to plan for

- **Scale to zero / dropped connections.** Compute closes idle connections. Prisma opens a pool;
  set `connection_limit=1` in the injected URL query if you see `ECONNRESET` on cold starts.
  Prisma's own engine reconnects, but a small pool is safer.
- **No Chromium.** `src/lib/whatsapp.ts` imports `playwright-core`, which needs a browser binary
  that Compute does not ship. WhatsApp automation is disabled by default (`WHATSAPP_ENABLED`
  unset ⇒ those routes return 404). Keep it disabled on Compute.
- **Cron.** `/api/cron/*` routes are triggered by an external scheduler (Vercel Cron today).
  On Compute, wire Composer's `cron` building block or an external scheduler that sends
  `CRON_SECRET`. Until then, scheduled summaries/mark-overdue jobs do not run.
- **Filesystem.** `EXPORT_DIR` and generated PDFs are written to a temporary filesystem. Exports
  stream to the client and are fine; anything that expects files to persist needs `bucket()`.
- **Middleware** stays `src/middleware.ts`. Next 16 warns that the convention is now `proxy.ts`;
  renaming is unrelated to this port and was left alone.
- **Public URL.** The service gets a `prisma.build` hostname today. A custom domain needs
  `publicUrl()` in `module.ts` (and an `expose: { http: rawHttpContract }` on the service), plus
  the DNS records Prisma asks for. Not added yet.

## Authentication, RBAC, tenant isolation

Unchanged. The port adds no bypass: `src/middleware.ts` still verifies the Auth.js JWT on every
protected request, `src/lib/auth.ts` still refreshes `isActive` from the database, and every
query still scopes by `gymId`/`accountId`. The only database change is *which* connection string
the Prisma client is built with (`COMPOSER_*_DB_URL` instead of `DATABASE_URL`).

NextAuth needs `NEXTAUTH_URL` to match the deployed origin exactly, or OAuth callbacks and
secure-cookie handling break. Set it after the first deploy prints the URL.

## Deployment record (2026-11-26)

Deployed to production with the owner's approval, from a git checkout-less directory (the CLI
noted it could not record the deploy against a commit).

| | |
| --- | --- |
| Project | `repwise` (`proj_qd6vppkpspsgv6lm8374nxf3`), region `ap-southeast-1`, branch `main` |
| Service | `repwise.web` (`cps_rcojm017n1s2zy7u0dfbaaiu`) |
| Live URL | https://rcojm017n1s2zy7u0dfbaaiu.sin.prisma.build |
| Database | Prisma Postgres `db_dxjc5yo48xs4d8n1a4txe56u` (`repwise-repwise-database-…`), status `ready` |
| Migrations | all applied with `prisma migrate deploy` using a dedicated `schema-migrator` connection |
| Project env | `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `CRON_SECRET`, `QR_SECRET` (values never leaves the platform) plus the `COMPOSER_*` variables the deploy manages |

What the first deploy needed beyond the config:

1. `prismaCloud({ region })` — a first deploy without a region fails outright.
2. `binaryTargets = ["native", "debian-openssl-3.0.x"]` in `prisma/schema.prisma`; a client
generated only for Windows cannot load in the Linux service (`Prisma Client was generated for
"windows", but the actual deployment required "debian-openssl-3.0.x"`).
3. The standalone bundle must not contain `.env`: `next build` copies it in, Prisma loads it at
boot, and the service dialled `localhost:5432` because a developer `.env` overrode the injected
`COMPOSER_*_DB_URL`. `scripts/deploy/strip-standalone-env.mjs` now runs as part of
`npm run build`, and `getRuntimeDatabaseUrl()` prefers the Composer URL over `DATABASE_URL`.
4. A new version is only created when the build output changes; adding env vars alone converges
to "no change" and leaves the old version live. Rebuild (`npm run build`) before redeploying
when only configuration changed.

Live checks after the deploy: `/` 307 → `/login`, `/login` 200, `/signup` 200, signup 201,
credentials login 302 with a session, `/dashboard`, `/dashboard/members`, `/dashboard/payments`,
`/dashboard/renewals`, `/dashboard/export` 200, `/api/members`, `/api/payments`, `/api/renewals`,
`/api/dashboard/sidebar-counts` 200, `/api/export/members` returns the xlsx. The temporary
verification account was deleted afterwards (0 users remain), so the first real sign-up through
`/signup` creates the owner account.

Still open: a custom domain (`service domain add`), a scheduler for `/api/cron/*` (the
`CRON_SECRET` is set but nothing calls those routes yet), and no data has been copied from the
local Docker database.

## Deploy checklist (after approval)

1. `npx prisma auth login` (Prisma Data Platform account).
2. `npm run build` — must end with `.next/standalone/server.js` present.
3. `npm run composer:deploy` — creates the project, the Postgres database and the service.
4. Read the printed URL, then upload production env vars with `NEXTAUTH_URL` set to it.
5. Run `prisma migrate deploy` against the new database (see [Migrations](#migrations)).
6. Redeploy so the app boots against the migrated database.
7. Sign in, then check Members, Payments, Renewals, an export and a database write.

## Verification results (run before any deploy)

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | exit 0 |
| ESLint | `npm run lint` | exit 0, 0 errors, 7 pre-existing warnings |
| Jest | `npm run test:ci` | 25 suites / 215 tests passed |
| Production build | `npm run build` | exit 0, compiled in 12.6 s, `.next/standalone/server.js` present |
| Composer packaging | `assemble()` on `src/service.ts`'s build descriptor | `.prisma-composer/artifacts/repwise.web` with `bundle/server.js` + `main.mjs`, static and public copied |
| Standalone boot | packaged `bundle/server.js`, only `COMPOSER_WEB_DB_URL` | `/login` 200, `/manifest.webmanifest` 200, `/dashboard` 307 to login |
| Signed-in modules | `next dev` + fixture account | 13/13: login 302, `/dashboard`, members, payments, renewals, export page, trainers, settings, `/api/members`, `/api/payments`, `/api/renewals`, `/api/dashboard/sidebar-counts`, `/api/expenses`, `/api/export/members` (xlsx) |
| Prisma 6 client | read-only counts with `datasources` override | OK: 7 members, 7 payments, 0 bills |
| `prisma dev` | `npx prisma@latest dev` | blocked: `DEV.PLATFORM_UNSUPPORTED` (Windows) |

Not verified, and why: no Prisma Postgres database exists yet (deploying and creating one is
approval-gated), so nothing has run against Prisma Postgres itself, and the Composer `dev`
loop could not run on Windows. `DIRECT_DATABASE_URL` is only read by `prisma migrate`
(`directUrl` in `prisma/schema.prisma`); the runtime client always gets an explicit
`datasources.db.url`.
