/**
 * GYM PLAN PROVISIONING
 *
 * Plan.id is globally unique in the database, but plans belong to a gym.
 * Two gyms therefore cannot both own a plan called "monthly". These helpers
 * make sure a gym always has its own plans and that an inferred/legacy plan id
 * ("monthly", "quarterly", ...) resolves to a row owned by the current gym
 * instead of colliding with another gym's plan.
 */

import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import type { Plan, Prisma } from "@prisma/client";

type DbClient = Prisma.TransactionClient | typeof prisma;

export const DEFAULT_GYM_PLANS = [
  {
    baseId: "monthly",
    name: "Monthly",
    durationDays: 30,
    price: 1000,
    description: "Standard monthly membership",
  },
  {
    baseId: "quarterly",
    name: "Quarterly",
    durationDays: 90,
    price: 2700,
    description: null,
  },
  {
    baseId: "half-yearly",
    name: "Half-Yearly",
    durationDays: 180,
    price: 5000,
    description: null,
  },
  {
    baseId: "yearly",
    name: "Yearly",
    durationDays: 365,
    price: 9000,
    description: null,
  },
] as const;

export interface EnsureGymPlanInput {
  gymId: string;
  planId: string;
  amount: number;
  name?: string;
  durationDays?: number;
  description?: string | null;
}

/**
 * Return the plan `planId` for `gymId`, creating it when the gym does not have it.
 * If the canonical id is already taken by another gym, a gym-scoped id is used.
 */
export async function ensureGymPlan(
  db: DbClient,
  input: EnsureGymPlanInput
): Promise<Plan> {
  const existing = await db.plan.findFirst({
    where: { id: input.planId, gymId: input.gymId },
  });
  if (existing) return existing;

  const template = DEFAULT_GYM_PLANS.find((p) => p.baseId === input.planId);
  const isMonthlyFallback = input.planId === "monthly";
  const name =
    input.name ?? template?.name ?? (isMonthlyFallback ? "Monthly" : input.planId);
  const durationDays = input.durationDays ?? template?.durationDays ?? 30;
  const description =
    input.description ??
    template?.description ??
    (isMonthlyFallback
      ? "Standard monthly membership"
      : `Auto-created plan: ${input.planId}`);

  // A gym-owned plan may already exist under a gym-scoped id (from an earlier
  // fallback), so look for every candidate id before creating anything.
  const candidateIds = [
    input.planId,
    `${input.gymId}-${input.planId}`,
    `${input.gymId}-${input.planId}-${randomUUID().slice(0, 8)}`,
  ];

  for (const id of candidateIds) {
    const owned = await db.plan.findFirst({ where: { id, gymId: input.gymId } });
    if (owned) return owned;
  }

  let targetId = candidateIds[candidateIds.length - 1];
  for (const id of candidateIds) {
    const taken = await db.plan.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!taken) {
      targetId = id;
      break;
    }
  }

  // createMany + skipDuplicates keeps a concurrent create from aborting the
  // surrounding transaction (a failed create would poison it).
  await db.plan.createMany({
    data: [
      {
        id: targetId,
        gymId: input.gymId,
        name,
        durationDays,
        price: input.amount,
        description,
        isActive: true,
      },
    ],
    skipDuplicates: true,
  });

  const plan = await db.plan.findFirst({
    where: { id: targetId, gymId: input.gymId },
  });
  if (!plan) {
    throw new Error(`Could not provision plan "${input.planId}" for gym ${input.gymId}`);
  }
  return plan;
}

/**
 * Seed the standard plan catalog for a gym that has no plans yet.
 */
export async function ensureDefaultGymPlans(
  db: DbClient,
  gymId: string
): Promise<void> {
  const count = await db.plan.count({ where: { gymId } });
  if (count > 0) return;

  for (const template of DEFAULT_GYM_PLANS) {
    await ensureGymPlan(db, {
      gymId,
      planId: template.baseId,
      amount: template.price,
      name: template.name,
      durationDays: template.durationDays,
      description: template.description,
    });
  }
}
