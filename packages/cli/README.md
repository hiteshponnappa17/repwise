# @rewise/cli

One-command local setup for Rewise.

## Usage

```bash
# Clone + configure + migrate + seed (into ./rewise)
npx @rewise/cli

# Same, explicit
npx @rewise/cli init

# Custom directory
npx @rewise/cli init my-gym

# Already cloned the repo
npx @rewise/cli init --here

# Check prerequisites
npx @rewise/cli doctor
```

## What it does

1. Verifies Node.js ≥ 24
2. Clones the repo (unless `--here` or already in repo); override with `REWISE_GIT_URL`
3. Writes `.env` with generated secrets and local Postgres URL
4. `docker compose up -d postgres`
5. `npm ci`
6. `npx prisma migrate deploy`
7. `npm run db:seed`

Then run `npm run dev` and open http://localhost:3000.

## Publish

```bash
cd packages/cli
npm publish --access public
```
