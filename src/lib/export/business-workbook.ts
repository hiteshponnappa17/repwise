import * as XLSX from "xlsx";
import { PaymentStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { APP_NAME } from "@/lib/site-config";
import { formatExportDate, safeSpreadsheetCell } from "./members-workbook";

export const BUSINESS_DATASETS = [
  "payments",
  "expenses",
  "renewals",
  "leads",
  "trainers",
] as const;

export type BusinessDataset = (typeof BUSINESS_DATASETS)[number];

export function isBusinessDataset(value: string): value is BusinessDataset {
  return (BUSINESS_DATASETS as readonly string[]).includes(value);
}

type Cell = string | number;

function sheet(rows: Cell[][]) {
  // Every export goes through the same formula-injection choke point as the member
  // workbook: names, descriptions and notes are user controlled.
  const safeRows = rows.map((row) => row.map(safeSpreadsheetCell));
  const ws = XLSX.utils.aoa_to_sheet(safeRows);
  const widths: number[] = [];
  for (const row of safeRows) {
    row.forEach((cell, index) => {
      widths[index] = Math.max(widths[index] ?? 10, Math.min(45, String(cell ?? "").length + 2));
    });
  }
  ws["!cols"] = widths.map((wch) => ({ wch }));
  return ws;
}

function startOfDay(value: string): Date | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

function endOfDay(value: string): Date | null {
  const date = startOfDay(value);
  if (!date) return null;
  date.setUTCHours(23, 59, 59, 999);
  return date;
}

function dateRange(from: string, to: string) {
  const start = startOfDay(from);
  const end = endOfDay(to);
  if (!start && !end) return undefined;
  return { ...(start ? { gte: start } : {}), ...(end ? { lte: end } : {}) };
}

export async function buildBusinessWorkbook(input: {
  gymId: string;
  dataset: BusinessDataset;
  from: string;
  to: string;
  generatedAt: Date;
}): Promise<{ workbook: Buffer; rowCount: number }> {
  const { gymId, dataset, from, to, generatedAt } = input;
  const range = dateRange(from, to);
  const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { name: true } });

  let headers: string[] = [];
  let rows: Cell[][] = [];

  if (dataset === "payments") {
    const payments = await prisma.payment.findMany({
      where: {
        gymId,
        status: PaymentStatus.COMPLETED,
        ...(range ? { receivedAt: range } : {}),
      },
      orderBy: { receivedAt: "desc" },
      take: 5000,
      select: {
        receivedAt: true,
        amount: true,
        method: true,
        reference: true,
        notes: true,
        Member: { select: { id: true, name: true, phone: true } },
      },
    });
    headers = ["Date", "Member ID", "Member", "Phone", "Amount (INR)", "Method", "Reference", "Notes"];
    rows = payments.map((payment) => [
      formatExportDate(payment.receivedAt),
      payment.Member.id,
      payment.Member.name,
      payment.Member.phone,
      Number(payment.amount),
      payment.method,
      payment.reference ?? "",
      payment.notes ?? "",
    ]);
  } else if (dataset === "expenses") {
    const expenses = await prisma.expense.findMany({
      where: { gymId, ...(range ? { paymentDate: range } : {}) },
      orderBy: { paymentDate: "desc" },
      take: 5000,
      select: {
        paymentDate: true,
        description: true,
        category: true,
        amount: true,
        method: true,
        vendor: true,
        notes: true,
      },
    });
    headers = ["Date", "Description", "Category", "Amount (INR)", "Paid by", "Vendor", "Notes"];
    rows = expenses.map((expense) => [
      formatExportDate(expense.paymentDate),
      expense.description,
      expense.category,
      Number(expense.amount),
      expense.method,
      expense.vendor ?? "",
      expense.notes ?? "",
    ]);
  } else if (dataset === "renewals") {
    const memberships = await prisma.membership.findMany({
      where: {
        gymId,
        previousMembershipId: { not: null },
        ...(range ? { startDate: range } : {}),
      },
      orderBy: { startDate: "desc" },
      take: 5000,
      select: {
        startDate: true,
        endDate: true,
        amount: true,
        Member: { select: { id: true, name: true, phone: true } },
        Plan: { select: { name: true } },
        PreviousMembership: { select: { endDate: true, Plan: { select: { name: true } } } },
      },
    });
    headers = [
      "Renewed on",
      "Member ID",
      "Member",
      "Phone",
      "Previous plan",
      "Previous expiry",
      "New plan",
      "New expiry",
      "Amount (INR)",
    ];
    rows = memberships.map((membership) => [
      formatExportDate(membership.startDate),
      membership.Member.id,
      membership.Member.name,
      membership.Member.phone,
      membership.PreviousMembership?.Plan.name ?? "",
      formatExportDate(membership.PreviousMembership?.endDate ?? null),
      membership.Plan.name,
      formatExportDate(membership.endDate),
      Number(membership.amount),
    ]);
  } else if (dataset === "leads") {
    const leads = await prisma.lead.findMany({
      where: { gymId, deletedAt: null, ...(range ? { createdAt: range } : {}) },
      orderBy: { createdAt: "desc" },
      take: 5000,
      select: {
        name: true,
        phone: true,
        email: true,
        source: true,
        status: true,
        followUpAt: true,
        notes: true,
        createdAt: true,
      },
    });
    headers = [
      "Enquiry date",
      "Name",
      "Phone",
      "Email",
      "Source",
      "Status",
      "Follow-up",
      "Notes",
    ];
    rows = leads.map((lead) => [
      formatExportDate(lead.createdAt),
      lead.name,
      lead.phone,
      lead.email ?? "",
      lead.source,
      lead.status,
      formatExportDate(lead.followUpAt),
      lead.notes ?? "",
    ]);
  } else {
    const [clients, commissions, salaries] = await Promise.all([
      prisma.trainerClient.groupBy({ by: ["trainerId"], where: { gymId, isActive: true }, _count: { id: true } }),
      prisma.trainerCommission.groupBy({
        by: ["trainerId", "isPaid"],
        where: { gymId },
        _sum: { amount: true },
      }),
      prisma.salary.groupBy({ by: ["employeeId"], where: { gymId }, _sum: { amount: true } }),
    ]);

    const trainerIds = Array.from(
      new Set([
        ...clients.map((row) => row.trainerId),
        ...commissions.map((row) => row.trainerId),
        ...salaries.map((row) => row.employeeId),
      ]),
    );

    const users = await prisma.user.findMany({
      where: { id: { in: trainerIds } },
      select: { id: true, name: true, contactNumber: true, email: true, isActive: true },
    });

    headers = [
      "Trainer",
      "Phone",
      "Email",
      "Active clients",
      "Commission earned (INR)",
      "Commission paid (INR)",
      "Commission pending (INR)",
      "Salary paid (INR)",
      "Status",
    ];
    rows = users.map((user) => {
      const activeClients = clients.find((row) => row.trainerId === user.id)?._count.id ?? 0;
      const paid = Number(
        commissions.find((row) => row.trainerId === user.id && row.isPaid)?._sum.amount ?? 0,
      );
      const pending = Number(
        commissions.find((row) => row.trainerId === user.id && !row.isPaid)?._sum.amount ?? 0,
      );
      const salaryPaid = Number(
        salaries.find((row) => row.employeeId === user.id)?._sum.amount ?? 0,
      );
      return [
        user.name,
        user.contactNumber,
        user.email ?? "",
        activeClients,
        paid + pending,
        paid,
        pending,
        salaryPaid,
        user.isActive ? "ACTIVE" : "INACTIVE",
      ];
    });
  }

  const summary: Cell[][] = [
    ["Gym", gym?.name ?? ""],
    ["Generated by", APP_NAME],
    ["Generated on", formatExportDate(generatedAt)],
    ["Dataset", dataset],
    ["Date from", from || "All"],
    ["Date to", to || "All"],
    ["Rows", rows.length],
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet(summary), "Summary");
  XLSX.utils.book_append_sheet(workbook, sheet([headers, ...rows]), dataset);

  return {
    workbook: XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer,
    rowCount: rows.length,
  };
}
