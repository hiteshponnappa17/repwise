import { hash } from "bcryptjs";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { generateSecurePassword } from "@/lib/password-generator";
import {
  listUserIdsForAccount,
  userBelongsToAccount,
} from "@/lib/account-user-scope";

export type TrainerRow = {
  id: string;
  name: string;
  contactNumber: string;
  commissionRate: number | null;
  isActive: boolean;
  createdAt: Date;
  activeClients: number;
};

function toRate(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

export async function listTrainersForAccount(
  accountId: string,
  gymId: string | null,
): Promise<TrainerRow[]> {
  const userIds = await listUserIdsForAccount(accountId);
  if (userIds.length === 0) return [];

  const trainers = await prisma.user.findMany({
    where: { id: { in: userIds }, isTrainer: true },
    select: {
      id: true,
      name: true,
      contactNumber: true,
      commissionRate: true,
      isActive: true,
      createdAt: true,
    },
    orderBy: { name: "asc" },
  });

  const clientCounts = gymId
    ? await prisma.trainerClient.groupBy({
        by: ["trainerId"],
        where: { gymId, isActive: true },
        _count: { id: true },
      })
    : [];
  const countByTrainer = new Map(
    clientCounts.map((row) => [row.trainerId, row._count.id]),
  );

  return trainers.map((trainer) => ({
    ...trainer,
    commissionRate: toRate(trainer.commissionRate),
    activeClients: countByTrainer.get(trainer.id) ?? 0,
  }));
}

export class TrainerConflictError extends Error {}

export async function createTrainerForAccount(
  accountId: string,
  input: {
    name: string;
    contactNumber: string;
    commissionRate: number;
    password?: string;
    isActive?: boolean;
  },
): Promise<{ trainer: TrainerRow; temporaryPassword: string | null }> {
  const existing = await prisma.user.findUnique({
    where: { contactNumber: input.contactNumber },
    select: { id: true },
  });
  if (existing) {
    throw new TrainerConflictError(
      "A user with this contact number already exists",
    );
  }

  const suppliedPassword = input.password?.trim();
  const temporaryPassword = suppliedPassword ? null : generateSecurePassword();
  const passwordHash = await hash(suppliedPassword || temporaryPassword!, 12);

  const trainer = await prisma.user.create({
    data: {
      name: input.name,
      contactNumber: input.contactNumber,
      passwordHash,
      mustChangePassword: true,
      role: Role.SUB_ADMIN,
      isActive: input.isActive ?? true,
      isTrainer: true,
      commissionRate: input.commissionRate,
      accountId,
      AccountMembership: {
        create: { accountId, role: "STAFF", isActive: true },
      },
    },
    select: {
      id: true,
      name: true,
      contactNumber: true,
      commissionRate: true,
      isActive: true,
      createdAt: true,
    },
  });

  return {
    trainer: {
      ...trainer,
      commissionRate: toRate(trainer.commissionRate),
      activeClients: 0,
    },
    temporaryPassword,
  };
}

export async function updateTrainerForAccount(
  accountId: string,
  trainerId: string,
  input: {
    name?: string;
    contactNumber?: string;
    commissionRate?: number;
    isActive?: boolean;
    password?: string;
  },
): Promise<TrainerRow | null> {
  const existing = await prisma.user.findFirst({
    where: { id: trainerId, isTrainer: true },
    select: { id: true, contactNumber: true },
  });
  if (!existing) return null;
  if (!(await userBelongsToAccount(trainerId, accountId))) return null;

  if (input.contactNumber && input.contactNumber !== existing.contactNumber) {
    const taken = await prisma.user.findUnique({
      where: { contactNumber: input.contactNumber },
      select: { id: true },
    });
    if (taken) {
      throw new TrainerConflictError("Contact number already in use");
    }
  }

  const data: Record<string, unknown> = {};
  if (input.name) data.name = input.name;
  if (input.contactNumber) data.contactNumber = input.contactNumber;
  if (typeof input.commissionRate === "number") {
    data.commissionRate = input.commissionRate;
  }
  if (typeof input.isActive === "boolean") data.isActive = input.isActive;
  if (input.password?.trim()) {
    data.passwordHash = await hash(input.password.trim(), 12);
    // A new password must revoke sessions minted before it.
    data.lastPasswordChange = new Date();
    data.mustChangePassword = true;
  }

  const trainer = await prisma.user.update({
    where: { id: trainerId },
    data,
    select: {
      id: true,
      name: true,
      contactNumber: true,
      commissionRate: true,
      isActive: true,
      createdAt: true,
    },
  });

  return {
    ...trainer,
    commissionRate: toRate(trainer.commissionRate),
    activeClients: 0,
  };
}

export async function removeTrainerFromRoster(
  accountId: string,
  trainerId: string,
): Promise<boolean> {
  const existing = await prisma.user.findFirst({
    where: { id: trainerId, isTrainer: true },
    select: { id: true },
  });
  if (!existing) return false;
  if (!(await userBelongsToAccount(trainerId, accountId))) return false;

  // Keep the staff account and its commission history; just drop the trainer flag.
  await prisma.user.update({
    where: { id: trainerId },
    data: { isTrainer: false },
  });
  return true;
}
