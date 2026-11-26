#!/usr/bin/env node
/**
 * Restore a Repwise PostgreSQL backup.
 *
 * Usage:
 *   npm run db:restore -- ./data/backups/repwise-20260101-020000.dump
 *
 * Requires pg_restore on PATH. This OVERWRITES objects in the target database;
 * take a fresh backup first. Restore into a staging database to verify a dump.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadEnvFile } from "./lib/load-env.mjs";

loadEnvFile();

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run db:restore -- <path-to-.dump>");
  process.exit(1);
}
const dumpPath = path.resolve(file);
if (!fs.existsSync(dumpPath)) {
  console.error(`Backup not found: ${dumpPath}`);
  process.exit(1);
}

/**
 * Target precedence: RESTORE_DATABASE_URL (explicit, used for drills) wins over the project
 * URLs. Without this, `.env`'s DIRECT_DATABASE_URL silently redirected drill restores into the
 * live database — the drill reported success while restoring the wrong target.
 */
const databaseUrl =
  process.env.RESTORE_DATABASE_URL ||
  process.env.DIRECT_DATABASE_URL ||
  process.env.DATABASE_URL ||
  "";
if (!databaseUrl) {
  console.error("DATABASE_URL is not configured");
  process.exit(1);
}

/** Host/database only — never print credentials. */
function describeTarget(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname}:${parsed.port || "5432"}${parsed.pathname}`;
  } catch {
    return "(unparseable DATABASE_URL)";
  }
}

console.log(`Restoring into ${describeTarget(databaseUrl)}.`);
console.log("This replaces objects in the target database. Ctrl+C to cancel.");
console.log("Restoring:", dumpPath);

const pgRestore = process.env.PG_RESTORE_BIN || "pg_restore";
const container = process.env.PG_RESTORE_CONTAINER || "";
const restoreArgs = [
  `--dbname=${databaseUrl}`,
  "--clean",
  "--if-exists",
  "--no-owner",
  "--no-acl",
  "--single-transaction",
];

let result;
if (container) {
  // Mount-free path: stream the dump into the container's pg_restore.
  const dump = fs.readFileSync(dumpPath);
  result = spawnSync(
    "docker",
    ["exec", "-i", container, pgRestore, ...restoreArgs],
    { input: dump, maxBuffer: 50 * 1024 * 1024 },
  );
} else {
  result = spawnSync(
    pgRestore,
    [...restoreArgs, dumpPath],
    { stdio: "inherit" },
  );
}

if (result.error) {
  console.error("pg_restore could not run:", result.error.message);
  process.exit(1);
}
if (result.status !== 0 && result.stderr) {
  console.error(result.stderr.toString().trim());
}
process.exit(result.status ?? 1);
