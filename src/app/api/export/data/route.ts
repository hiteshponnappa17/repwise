import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { ApiErrors } from "@/lib/api-handler";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { createLogger } from "@/lib/logger";
import { getGymContext, GymContextError } from "@/domains/tenancy";
import { logAction } from "@/lib/audit-logger";
import {
  buildBusinessWorkbook,
  isBusinessDataset,
} from "@/lib/export/business-workbook";

const logger = createLogger("api-export-data");

/**
 * GET /api/export/data?dataset=payments|expenses|renewals|leads|trainers&from&to
 * Administrator only. Builds the workbook from PostgreSQL at request time.
 */
export async function GET(request: NextRequest) {
  const rl = withRateLimit(request, "moderate");
  if (rl) return rl;

  try {
    const session = await auth();
    if (!session?.user?.id) return ApiErrors.unauthorized();
    if (session.user.role !== "ADMIN") {
      return ApiErrors.forbidden("Administrator access required for exports");
    }

    const { searchParams } = request.nextUrl;
    const dataset = searchParams.get("dataset") ?? "";
    if (!isBusinessDataset(dataset)) {
      return ApiErrors.badRequest("Unknown dataset", { allowed: "payments,expenses,renewals,leads,trainers" });
    }

    const { gymId } = await getGymContext(request);
    const from = searchParams.get("from") ?? "";
    const to = searchParams.get("to") ?? "";

    const { workbook, rowCount } = await buildBusinessWorkbook({
      gymId,
      dataset,
      from,
      to,
      generatedAt: new Date(),
    });

    await logAction(session.user.id, "export_generated", "BusinessExport", `${dataset}.xlsx`, {
      gymId,
      dataset,
      rowCount,
      from,
      to,
    });

    const fileName = `repwise-${dataset}-${new Date().toISOString().slice(0, 10)}.xlsx`;
    return new NextResponse(new Uint8Array(workbook), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    if (error instanceof GymContextError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    logger.error("Business export failed", error as Error);
    return ApiErrors.internal("Failed to generate export");
  }
}
