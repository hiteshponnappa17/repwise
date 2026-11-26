import { z } from "zod";
import { ApiErrors, MAX_BODY_SIZE } from "@/lib/api-response";
import type { NextRequest } from "next/server";
import type { NextResponse } from "next/server";

export type ParseJsonResult<T> =
  | { ok: true; data: T }
  | { ok: false; response: NextResponse };

export async function parseJsonBody<T extends z.ZodType>(
  request: NextRequest,
  schema: T
): Promise<ParseJsonResult<z.infer<T>>> {
  // Enforce the same 1 MB body cap as parseBodyWithLimit so unauthenticated or
  // low-privilege callers cannot force the server to buffer a huge JSON payload.
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number.parseInt(contentLength, 10) > MAX_BODY_SIZE) {
    return {
      ok: false,
      response: ApiErrors.badRequest("Request body too large", {
        maxSize: MAX_BODY_SIZE,
      }),
    };
  }

  const json = await request.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      response: ApiErrors.validationError("Validation failed", parsed.error.issues),
    };
  }
  return { ok: true, data: parsed.data };
}
