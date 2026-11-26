import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { createLogger } from "@/lib/logger";

const execFileAsync = promisify(execFile);
const logger = createLogger("db-backup");

export type BackupFile = {
  name: string;
  sizeBytes: number;
  createdAt: string;
};

export type BackupStatus = {
  enabled: boolean;
  backupDir: string;
  retentionDays: number;
  lastRun: string | null;
  lastSuccess: string | null;
  lastError: string | null;
  lastFile: string | null;
  lastSizeBytes: number | null;
  backups: BackupFile[];
};

function backupDir(): string {
  return path.resolve(process.env.BACKUP_DIR || "./data/backups");
}

function statusPath(): string {
  return path.join(backupDir(), "status.json");
}

function listFiles(): BackupFile[] {
  const dir = backupDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => /^repwise-\d{8}-\d{6}\.dump$/.test(name))
    .map((name) => {
      const stat = fs.statSync(path.join(dir, name));
      return {
        name,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getBackupStatus(): BackupStatus {
  const dir = backupDir();
  let stored: Partial<BackupStatus> = {};
  try {
    stored = JSON.parse(fs.readFileSync(statusPath(), "utf8")) as Partial<BackupStatus>;
  } catch {
    stored = {};
  }

  return {
    enabled: Boolean(process.env.DATABASE_URL),
    backupDir: dir,
    retentionDays: Number(process.env.BACKUP_RETENTION_DAYS || 14),
    lastRun: stored.lastRun ?? null,
    lastSuccess: stored.lastSuccess ?? null,
    lastError: stored.lastError ?? null,
    lastFile: stored.lastFile ?? null,
    lastSizeBytes: stored.lastSizeBytes ?? null,
    backups: listFiles(),
  };
}

/**
 * Runs the shared backup script so manual and scheduled backups behave
 * identically (retention, atomic rename, status + log files).
 */
export async function runDatabaseBackup(): Promise<BackupStatus> {
  const script = path.resolve(process.cwd(), "scripts/db-backup.mjs");
  if (!fs.existsSync(script)) {
    throw new Error("Backup script is missing at scripts/db-backup.mjs");
  }

  try {
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      [script],
      { env: process.env, timeout: 5 * 60 * 1000, maxBuffer: 10 * 1024 * 1024 },
    );
    if (stdout.trim()) logger.info(stdout.trim().slice(-2000));
    if (stderr.trim()) logger.warn(stderr.trim().slice(-2000));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error("Manual backup failed", new Error(message));
    throw new Error(
      "Backup failed. Check BACKUP_DIR is writable and pg_dump is installed.",
    );
  }

  return getBackupStatus();
}
