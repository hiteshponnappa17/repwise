import { NextResponse } from "next/server";
import { z } from "zod";
import { createApiHandler, ApiErrors } from "@/lib/api-handler";
import { createLogger } from "@/lib/logger";
import { resolveAccountIdForRequest } from "@/lib/account-user-scope";
import {
  TrainerConflictError,
  removeTrainerFromRoster,
  updateTrainerForAccount,
} from "@/domains/trainers/roster";

const logger = createLogger("api-trainers-roster");

const updateTrainerSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  contactNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, "Contact number must be 10 digits")
    .optional(),
  commissionRate: z.coerce.number().min(0).max(100).optional(),
  isActive: z.boolean().optional(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .optional()
    .or(z.literal("")),
});

export const PUT = createApiHandler(
  async (request, { session, params, body }) => {
    const parsed = updateTrainerSchema.safeParse(body);
    if (!parsed.success) {
      return ApiErrors.validationError("Validation failed", parsed.error.issues);
    }

    const accountId = await resolveAccountIdForRequest(session.user.id, request);
    if (!accountId) {
      return ApiErrors.badRequest("No account context available.");
    }

    try {
      const trainer = await updateTrainerForAccount(accountId, params.id, parsed.data);
      if (!trainer) return ApiErrors.notFound("Trainer");
      logger.info("Trainer updated", { trainerId: trainer.id });
      return NextResponse.json({ trainer });
    } catch (error) {
      if (error instanceof TrainerConflictError) {
        return ApiErrors.validationError(error.message);
      }
      throw error;
    }
  },
  { rateLimit: "strict", adminOnly: true },
);

export const DELETE = createApiHandler(
  async (request, { session, params }) => {
    const accountId = await resolveAccountIdForRequest(session.user.id, request);
    if (!accountId) {
      return ApiErrors.badRequest("No account context available.");
    }

    const removed = await removeTrainerFromRoster(accountId, params.id);
    if (!removed) return ApiErrors.notFound("Trainer");

    logger.info("Trainer removed from roster", { trainerId: params.id });
    return NextResponse.json({ message: "Trainer removed" });
  },
  { rateLimit: "strict", adminOnly: true },
);
