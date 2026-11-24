import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  buildMembersWorkbook,
  type ExportMemberRow,
} from "@/lib/export/members-workbook";

export type MemberExportFilters = {
  search?: string;
  status?: string;
  from?: string;
  to?: string;
  ids?: string[];
};

function startOfDay(date: Date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Builds the Excel export from PostgreSQL at request time so the workbook always
 * reflects the latest member, membership and payment records.
 *
 * Aggregates are grouped queries (no per-member N+1 queries).
 */
export async function buildMemberExport(
  gymId: string,
  filters: MemberExportFilters,
) {
  const search = filters.search?.trim() ?? "";
  const status = filters.status ?? "";
  const from = filters.from ?? "";
  const to = filters.to ?? "";
  const ids = (filters.ids ?? []).slice(0, 2000);

  const where: Prisma.MemberWhereInput = { gymId };
  if (status === "ARCHIVED") {
    where.deletedAt = { not: null };
  } else {
    where.deletedAt = null;
    if (status === "ACTIVE" || status === "EXPIRED") where.status = status;
  }
  if (ids.length > 0) where.id = { in: ids };
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { phone: { contains: search } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }
  if (from || to) {
    const range: Prisma.DateTimeFilter = {};
    if (from) range.gte = startOfDay(new Date(from));
    if (to) {
      const end = startOfDay(new Date(to));
      end.setHours(23, 59, 59, 999);
      range.lte = end;
    }
    where.joinDate = range;
  }

  const [gym, members] = await Promise.all([
    prisma.gym.findUnique({ where: { id: gymId }, select: { name: true } }),
    prisma.member.findMany({
      where,
      orderBy: { joinDate: "desc" },
      take: 5000,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        gender: true,
        dateOfBirth: true,
        address: true,
        emergencyContact: true,
        joinDate: true,
        status: true,
        nextRenewalDate: true,
        lastPaymentDate: true,
        Membership: {
          orderBy: { endDate: "desc" },
          take: 1,
          select: {
            startDate: true,
            endDate: true,
            lifecycleStatus: true,
            Plan: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  const memberIds = members.map((m) => m.id);

  const [paymentTotals, membershipTotals, attendanceCounts] = await Promise.all([
    prisma.payment.groupBy({
      by: ["memberId"],
      where: { gymId, memberId: { in: memberIds }, status: "COMPLETED" },
      _sum: { amount: true },
    }),
    prisma.membership.groupBy({
      by: ["memberId"],
      where: { gymId, memberId: { in: memberIds } },
      _sum: { amount: true },
    }),
    prisma.attendance.groupBy({
      by: ["memberId"],
      where: {
        gymId,
        memberId: { in: memberIds },
        checkIn: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      },
      _count: { _all: true },
    }),
  ]);

  const paidByMember = new Map(
    paymentTotals.map((row) => [row.memberId, Number(row._sum.amount ?? 0)]),
  );
  const feesByMember = new Map(
    membershipTotals.map((row) => [row.memberId, Number(row._sum.amount ?? 0)]),
  );
  const visitsByMember = new Map(
    attendanceCounts.map((row) => [row.memberId, row._count._all]),
  );

  const memberRows: ExportMemberRow[] = members.map((member) => {
    const latest = member.Membership[0];
    const totalFees = feesByMember.get(member.id) ?? 0;
    const amountPaid = paidByMember.get(member.id) ?? 0;
    return {
      memberId: member.id,
      name: member.name,
      phone: member.phone,
      email: member.email ?? "",
      gender: member.gender ?? "",
      dateOfBirth: member.dateOfBirth,
      address: member.address ?? "",
      emergencyContact: member.emergencyContact ?? "",
      joinDate: member.joinDate,
      membershipStatus: latest?.lifecycleStatus ?? member.status,
      planName: latest?.Plan?.name ?? "",
      startDate: latest?.startDate ?? null,
      expiryDate: latest?.endDate ?? member.nextRenewalDate ?? null,
      totalFees,
      amountPaid,
      balance: Math.max(0, totalFees - amountPaid),
      lastPaymentDate: member.lastPaymentDate,
      visitsLast30Days: visitsByMember.get(member.id) ?? 0,
      notes: "",
    };
  });

  const [memberships, payments] = await Promise.all([
    prisma.membership.findMany({
      where: { gymId, memberId: { in: memberIds } },
      orderBy: { startDate: "desc" },
      take: 20000,
      select: {
        memberId: true,
        startDate: true,
        endDate: true,
        amount: true,
        Plan: { select: { name: true } },
        Member: { select: { name: true } },
      },
    }),
    prisma.payment.findMany({
      where: { gymId, memberId: { in: memberIds } },
      orderBy: { receivedAt: "desc" },
      take: 20000,
      select: {
        receivedAt: true,
        paymentDate: true,
        memberId: true,
        amount: true,
        method: true,
        status: true,
        reference: true,
        notes: true,
        Member: { select: { name: true } },
      },
    }),
  ]);

  const workbook = buildMembersWorkbook({
    gymName: gym?.name ?? "Gym",
    generatedAt: new Date(),
    members: memberRows,
    memberships: memberships.map((m) => ({
      memberId: m.memberId,
      memberName: m.Member.name,
      planName: m.Plan.name,
      startDate: m.startDate,
      endDate: m.endDate,
      amount: Number(m.amount),
    })),
    payments: payments.map((p) => ({
      date: p.paymentDate ?? p.receivedAt,
      memberId: p.memberId,
      memberName: p.Member.name,
      amount: Number(p.amount),
      method: p.method,
      status: p.status,
      reference: p.reference ?? "",
      notes: p.notes ?? "",
    })),
    filters: {
      search,
      status,
      from,
      to,
      selected: ids.length ? String(ids.length) : "",
    },
  });

  return {
    workbook,
    memberCount: memberRows.length,
    filters: { search, status, from, to, ids: ids.length },
  };
}
