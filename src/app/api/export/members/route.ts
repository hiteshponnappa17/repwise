import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { ApiErrors } from "@/lib/api-handler";
import { requirePermission, PermissionError } from "@/lib/permissions";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { createLogger } from "@/lib/logger";
import { getGymContext, GymContextError } from "@/domains/tenancy";
import { buildMemberExport } from "@/domains/members/export/member-export";
import { logAction } from "@/lib/audit-logger";

const logger = createLogger("api-export-members");

/**
 * GET /api/export/members
 * Streams an up-to-date Excel workbook built directly from PostgreSQL.
 * Query: search, status (ACTIVE|EXPIRED|ARCHIVED), from, to, ids (comma-separated).
 */
export async function GET(request: NextRequest) {
  const rl = withRateLimit(request, "moderate");
  if (rl) return rl;

  try {
    const session = await auth();
    if (!session?.user?.id) return ApiErrors.unauthorized();
    requirePermission(session, "canViewMembers");

    const { gymId } = await getGymContext(request);
    const { searchParams } = request.nextUrl;

    const { workbook, memberCount, filters } = await buildMemberExport(gymId, {
      search: searchParams.get("search") ?? "",
      status: searchParams.get("status") ?? "",
      from: searchParams.get("from") ?? "",
      to: searchParams.get("to") ?? "",
      ids: (searchParams.get("ids") ?? "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    });

    await logAction(
      session.user.id,
      "export_generated",
      "MemberExport",
      "members.xlsx",
      { gymId, memberCount, filters },
    );

    const fileName = `repwise-members-${new Date().toISOString().slice(0, 10)}.xlsx`;
    return new NextResponse(new Uint8Array(workbook), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    if (error instanceof PermissionError) {
      return ApiErrors.permissionDenied("canViewMembers");
    }
    if (error instanceof GymContextError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    logger.error("Member export failed", error as Error);
    return ApiErrors.internal("Failed to generate export");
  }
}
