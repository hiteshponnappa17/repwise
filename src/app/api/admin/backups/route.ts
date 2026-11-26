import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ApiErrors } from "@/lib/api-handler";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { createLogger } from "@/lib/logger";
import {
  getBackupStatus,
  runDatabaseBackup,
} from "@/lib/services/db-backup.service";
import { logAction } from "@/lib/audit-logger";
import { parseJsonBody } from "@/lib/security/parse-json-body";

const logger = createLogger("api-admin-backups");

/** Backup runs take no input; reject unexpected payloads instead of ignoring them. */
const runBackupSchema = z.object({}).strict().nullish();

/** GET /api/admin/backups — admin-only backup status and file list. */
export async function GET(request: NextRequest) {
  const rl = withRateLimit(request, "lenient");
  if (rl) return rl;

  const session = await auth();
  if (!session?.user?.id) return ApiErrors.unauthorized();
  if (session.user.role !== "ADMIN") {
    return ApiErrors.forbidden("Admin access required");
  }

  try {
    return NextResponse.json(getBackupStatus(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    logger.error("Failed to read backup status", error as Error);
    return ApiErrors.internal("Failed to read backup status");
  }
}

/** POST /api/admin/backups — run a manual backup now. */
export async function POST(request: NextRequest) {
  const rl = withRateLimit(request, "strict");
  if (rl) return rl;

  const session = await auth();
  if (!session?.user?.id) return ApiErrors.unauthorized();
  if (session.user.role !== "ADMIN") {
    return ApiErrors.forbidden("Admin access required");
  }

  const parsed = await parseJsonBody(request, runBackupSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const status = await runDatabaseBackup();
    await logAction(
      session.user.id,
      "backup_created",
      "DatabaseBackup",
      status.lastFile ?? "unknown",
      { lastSuccess: status.lastSuccess, sizeBytes: status.lastSizeBytes },
    );
    return NextResponse.json({ success: true, status });
  } catch (error) {
    // Log the detailed cause server-side only: pg_dump output can contain the database
    // host, role names and file paths, which must never reach the client.
    logger.error("Manual backup failed", error as Error);
    return ApiErrors.internal("Backup failed. Check server logs.");
  }
}
