# @repwise/cli

One-command local setup for Repwise.

## Usage

```bash
# Clone + configure + migrate + seed (into ./repwise)
npx @repwise/cli

# Same, explicit
npx @repwise/cli init

# Custom directory
npx @repwise/cli init my-gym

# Already cloned the repo
npx @repwise/cli init --here

# Check prerequisites
npx @repwise/cli doctor
```

## What it does

1. Verifies Node.js ≥ 24
2. Clones the repo (unless `--here` or already in repo); override with `REPWISE_GIT_URL`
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
