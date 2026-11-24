import { prisma } from "@/lib/prisma";
import { mapChunked } from "@/lib/async-batch";
import {
  calibrateGymReadiness,
  loadGymReadinessCalibration,
} from "./calibration";
import { buildMemberOpportunityInput } from "./member-input";
import { refreshMemberReadiness } from "./refresh-member";
import { scoreOpportunity } from "./scoring";

export { buildMemberOpportunityInput } from "./member-input";

export async function generateOpportunityForMember(gymId: string, memberId: string) {
  const calibration = await loadGymReadinessCalibration(gymId);
  const result = await refreshMemberReadiness(gymId, memberId, calibration);
  return result?.opportunity ?? null;
}

export type GenerateOpportunitiesOptions = {
  /** Kept for backwards compatibility; scoring is rules-based only. */
  allowLlm?: boolean;
};

/**
 * Recompute member risk/opportunity rows using deterministic rules and
 * historical calibration. No external AI service is called.
 */
export async function generateOpportunitiesForGym(
  gymId: string,
  _options?: GenerateOpportunitiesOptions,
) {
  const calibration = await calibrateGymReadiness(gymId);

  const members = await prisma.member.findMany({
    where: {
      gymId,
      status: { in: ["ACTIVE", "EXPIRED"] },
    },
    select: { id: true },
  });

  type Pending = {
    id: string;
    input: NonNullable<Awaited<ReturnType<typeof buildMemberOpportunityInput>>>;
    scored: ReturnType<typeof scoreOpportunity>;
  };

  const built = await mapChunked(members, 10, async ({ id }) => {
    const input = await buildMemberOpportunityInput(gymId, id);
    if (!input) return null;
    return { id, input, scored: scoreOpportunity(input, calibration) };
  });
  const pending: Pending[] = built.filter((p): p is Pending => p !== null);

  pending.sort((a, b) => b.scored.readinessScore - a.scored.readinessScore);

  let opportunities = 0;
  let churnRows = 0;

  for (const row of pending) {
    const result = await refreshMemberReadiness(gymId, row.id, calibration, {
      input: row.input,
      scored: row.scored,
    });
    if (result) churnRows++;
    if (result?.opportunity) opportunities++;
  }

  return {
    gymId,
    processed: members.length,
    opportunities,
    churnRows,
    llmAssessed: 0,
    llmFailed: 0,
    llmEnabled: false,
    inferenceProvider: null,
    inferenceModel: null,
    inferenceHint: null,
    isDevMock: false,
    calibration: {
      sampleSize: calibration.sampleSize,
      recoveryRate: calibration.recoveryRate,
      modelVersion: calibration.modelVersion,
    },
    cohortBrief: null,
  };
}

export async function generateOpportunitiesForAllGyms(
  options?: GenerateOpportunitiesOptions,
) {
  const gyms = await prisma.gym.findMany({ select: { id: true } });
  const results = [];
  for (const gym of gyms) {
    results.push(await generateOpportunitiesForGym(gym.id, options));
  }
  return results;
}
