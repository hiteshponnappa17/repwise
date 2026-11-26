#!/usr/bin/env node
/**
 * Repwise PostgreSQL backup.
 *
 * Creates a timestamped, compressed custom-format dump with pg_dump, writes an
 * atomic status file, prunes old backups and logs every run.
 *
 * Usage:
 *   npm run db:backup
 *   BACKUP_DIR=/mnt/backups BACKUP_RETENTION_DAYS=30 npm run db:backup
 *
 * Schedule daily with cron, systemd timers, or Windows Task Scheduler:
 *   0 2 * * *  cd /path/to/repwise && /usr/bin/env node scripts/db-backup.mjs
 *
 * IMPORTANT: BACKUP_DIR must NOT point at the same disk as the production
 * database. Mount external/network storage for real deployments.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadEnvFile } from "./lib/load-env.mjs";

loadEnvFile();

const backupDir = path.resolve(process.env.BACKUP_DIR || "./data/backups");
const retentionDays = Math.max(
  1,
  parseInt(process.env.BACKUP_RETENTION_DAYS || "14", 10) || 14,
);
const databaseUrl =
  process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL || "";
const pgDump = process.env.PG_DUMP_BIN || "pg_dump";
// Run pg_dump inside a Docker container (e.g. PG_DUMP_CONTAINER=postgres).
const pgDumpContainer = process.env.PG_DUMP_CONTAINER || "";

const statusPath = path.join(backupDir, "status.json");
const logPath = path.join(backupDir, "backup.log");

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`;
  console.log(line);
  try {
    fs.appendFileSync(logPath, `${line}\n`, "utf8");
  } catch {
    // Logging must never prevent the backup itself.
  }
}

function readStatus() {
  try {
    return JSON.parse(fs.readFileSync(statusPath, "utf8"));
  } catch {
    return { lastRun: null, lastSuccess: null, lastError: null, backups: [] };
  }
}

function writeStatus(status) {
  const tmp = `${statusPath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(status, null, 2), "utf8");
  fs.renameSync(tmp, statusPath);
}

function listBackups() {
  if (!fs.existsSync(backupDir)) return [];
  return fs
    .readdirSync(backupDir)
    .filter((name) => /^repwise-\d{8}-\d{6}\.dump$/.test(name))
    .map((name) => {
      const stat = fs.statSync(path.join(backupDir, name));
      return {
        name,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function prune(backups) {
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  let removed = 0;
  for (const backup of backups) {
    if (new Date(backup.createdAt).getTime() >= cutoff) continue;
    try {
      fs.unlinkSync(path.join(backupDir, backup.name));
      removed++;
      log(`pruned ${backup.name}`);
    } catch (error) {
      log(`failed to prune ${backup.name}: ${error.message}`);
    }
  }
  return removed;
}

function main() {
  const status = readStatus();
  status.lastRun = new Date().toISOString();

  if (!databaseUrl) {
    status.lastError = "DATABASE_URL is not configured";
    writeStatus(status);
    log(status.lastError);
    process.exitCode = 1;
    return;
  }

  fs.mkdirSync(backupDir, { recursive: true });

  const iso = new Date().toISOString();
  const stamp = `${iso.slice(0, 10).replace(/-/g, "")}-${iso
    .slice(11, 19)
    .replace(/:/g, "")}`;
  const fileName = `repwise-${stamp}.dump`;
  const target = path.join(backupDir, fileName);
  const temp = `${target}.partial`;

  const command = pgDumpContainer ? "docker" : pgDump;
  const args = pgDumpContainer
    ? [
        "exec",
        "-i",
        pgDumpContainer,
        pgDump,
        databaseUrl,
        "--format=custom",
        "--no-owner",
        "--no-acl",
      ]
    : [
        databaseUrl,
        "--format=custom",
        "--no-owner",
        "--no-acl",
        `--file=${temp}`,
      ];

  const result = pgDumpContainer
    ? spawnSync(command, args, { maxBuffer: 50 * 1024 * 1024 })
    : spawnSync(command, args, {
        encoding: "utf8",
        maxBuffer: 10 * 1024 * 1024,
      });

  if (result.error) {
    status.lastError = `pg_dump could not run: ${result.error.message}`;
    writeStatus(status);
    log(status.lastError);
    try {
      fs.unlinkSync(temp);
    } catch {}
    process.exitCode = 1;
    return;
  }

  if (result.status !== 0) {
    const stderr = result.stderr
      ? result.stderr.toString()
      : "pg_dump failed";
    status.lastError = stderr.trim().slice(0, 2000);
    writeStatus(status);
    log(`backup failed: ${status.lastError}`);
    try {
      fs.unlinkSync(temp);
    } catch {}
    process.exitCode = 1;
    return;
  }

  if (pgDumpContainer) {
    if (!result.stdout || result.stdout.length === 0) {
      status.lastError = "pg_dump produced an empty archive";
      writeStatus(status);
      log(status.lastError);
      process.exitCode = 1;
      return;
    }
    fs.writeFileSync(temp, result.stdout);
  }

  // Atomic publish: only a complete dump gets the final name.
  fs.renameSync(temp, target);
  const stat = fs.statSync(target);
  log(`backup complete: ${fileName} (${stat.size} bytes)`);

  const backups = listBackups();
  const removed = prune(backups);
  const remaining = listBackups();

  status.lastSuccess = new Date().toISOString();
  status.lastError = null;
  status.retentionDays = retentionDays;
  status.backupDir = backupDir;
  status.backups = remaining;
  status.lastFile = fileName;
  status.lastSizeBytes = stat.size;
  status.pruned = removed;
  writeStatus(status);
}

main();
