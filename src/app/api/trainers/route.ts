import { NextResponse } from "next/server";
import { z } from "zod";
import { createApiHandler, ApiErrors } from "@/lib/api-handler";
import { createLogger } from "@/lib/logger";
import { resolveAccountIdForRequest } from "@/lib/account-user-scope";
import { getGymContext, GymContextError } from "@/domains/tenancy";
import {
  createTrainerForAccount,
  listTrainersForAccount,
  TrainerConflictError,
} from "@/domains/trainers/roster";

const logger = createLogger("api-trainers-roster");

const createTrainerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100, "Name too long"),
  contactNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, "Contact number must be 10 digits"),
  commissionRate: z.coerce.number().min(0).max(100),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .optional()
    .or(z.literal("")),
  isActive: z.boolean().optional(),
});

async function resolveGymId(request: Parameters<typeof getGymContext>[0]) {
  try {
    const { gymId } = await getGymContext(request);
    return gymId;
  } catch (error) {
    if (error instanceof GymContextError) return null;
    throw error;
  }
}

export const GET = createApiHandler(
  async (request, { session }) => {
    const accountId = await resolveAccountIdForRequest(session.user.id, request);
    if (!accountId) {
      return ApiErrors.badRequest("No account context available.");
    }

    const gymId = await resolveGymId(request);
    const trainers = await listTrainersForAccount(accountId, gymId);

    return NextResponse.json({ trainers });
  },
  { rateLimit: "lenient", adminOnly: true },
);

export const POST = createApiHandler(
  async (request, { session, body }) => {
    const parsed = createTrainerSchema.safeParse(body);
    if (!parsed.success) {
      return ApiErrors.validationError("Validation failed", parsed.error.issues);
    }

    const accountId = await resolveAccountIdForRequest(session.user.id, request);
    if (!accountId) {
      return ApiErrors.badRequest("No account context available.");
    }

    try {
      const result = await createTrainerForAccount(accountId, {
        name: parsed.data.name,
        contactNumber: parsed.data.contactNumber,
        commissionRate: parsed.data.commissionRate,
        password: parsed.data.password,
        isActive: parsed.data.isActive,
      });
      logger.info("Trainer created", { trainerId: result.trainer.id });
      return NextResponse.json(result, { status: 201 });
    } catch (error) {
      if (error instanceof TrainerConflictError) {
        return ApiErrors.validationError(error.message);
      }
      throw error;
    }
  },
  { rateLimit: "strict", adminOnly: true },
);
