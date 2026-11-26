import Link from "next/link";
import { ExpenseCategory, type Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getDashboardContext } from "@/lib/dashboard-context";
import { todayIST } from "@/lib/date-only";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { ExpenseForm } from "@/components/dashboard/expenses/expense-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Receipt } from "lucide-react";

export const dynamic = "force-dynamic";

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  RENT: "Rent",
  UTILITIES: "Utilities",
  ELECTRICITY: "Electricity",
  WATER: "Water",
  TRAINER_SALARY: "Trainer salaries",
  EQUIPMENT: "Equipment",
  MAINTENANCE: "Equipment maintenance",
  CLEANING: "Cleaning",
  REPAIRS: "Repairs",
  MARKETING: "Marketing",
  SUPPLIES: "Supplies",
  INSURANCE: "Insurance",
  PROFESSIONAL_SERVICES: "Professional services",
  SOFTWARE_SUBSCRIPTION: "Software subscription",
  TRAVEL: "Travel",
  FOOD_BEVERAGES: "Food & beverages",
  OTHER: "Other",
};

/** Categories offered for new entries, in the order a gym owner thinks of them. */
const ENTRY_CATEGORIES: ExpenseCategory[] = [
  ExpenseCategory.RENT,
  ExpenseCategory.ELECTRICITY,
  ExpenseCategory.WATER,
  ExpenseCategory.TRAINER_SALARY,
  ExpenseCategory.MAINTENANCE,
  ExpenseCategory.CLEANING,
  ExpenseCategory.REPAIRS,
  ExpenseCategory.OTHER,
];

function monthBounds(month: string | undefined) {
  const today = todayIST();
  const [year, monthNumber] = month?.match(/^\d{4}-\d{2}$/)
    ? month.split("-").map(Number)
    : [today.getUTCFullYear(), today.getUTCMonth() + 1];
  const start = new Date(Date.UTC(year, monthNumber - 1, 1));
  const end = new Date(Date.UTC(year, monthNumber, 1));
  return { start, end, key: `${year}-${String(monthNumber).padStart(2, "0")}` };
}

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; category?: string }>;
}) {
  const context = await getDashboardContext();
  if (!context) return null;

  const params = await searchParams;
  const gymId = context.gymId;
  if (!gymId) {
    return (
      <div className="space-y-6">
        <DashboardPageHeader title="Expenses" description="No gym selected." />
      </div>
    );
  }

  const { start, end, key } = monthBounds(params.month);
  const categoryFilter =
    params.category && params.category in ExpenseCategory
      ? (params.category as ExpenseCategory)
      : undefined;

  const where: Prisma.ExpenseWhereInput = {
    gymId,
    paymentDate: { gte: start, lt: end },
    ...(categoryFilter ? { category: categoryFilter } : {}),
  };

  const [expenses, totals, byCategory] = await Promise.all([
    prisma.expense.findMany({
      where,
      orderBy: { paymentDate: "desc" },
      take: 200,
      select: {
        id: true,
        description: true,
        category: true,
        amount: true,
        paymentDate: true,
        method: true,
        notes: true,
      },
    }),
    prisma.expense.aggregate({ where, _sum: { amount: true }, _count: { id: true } }),
    prisma.expense.groupBy({
      by: ["category"],
      where: { gymId, paymentDate: { gte: start, lt: end } },
      _sum: { amount: true },
      orderBy: { _sum: { amount: "desc" } },
    }),
  ]);

  const total = Number(totals._sum.amount ?? 0);

  return (
    <div className="page-stack">
      <DashboardPageHeader
        title="Expenses"
        description="Rent, utilities, salaries and repairs — one ledger for the month."
        actions={
          <ExpenseForm
            categories={ENTRY_CATEGORIES.map((category) => ({
              value: category,
              label: CATEGORY_LABELS[category],
            }))}
          />
        }
      />

      <section aria-label="Expense summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard title="Expenses this month" value={formatCurrency(total)} icon={Receipt} />
        <StatCard title="Entries" value={String(totals._count.id)} icon={Receipt} />
        <StatCard
          title="Largest category"
          value={
            byCategory[0]
              ? `${CATEGORY_LABELS[byCategory[0].category]} · ${formatCurrency(
                  Number(byCategory[0]._sum.amount ?? 0),
                )}`
              : "—"
          }
          icon={Receipt}
        />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Category breakdown</CardTitle>
          <CardDescription>Where the month went.</CardDescription>
        </CardHeader>
        <CardContent>
          {byCategory.length === 0 ? (
            <p className="text-sm text-muted-foreground">No expenses this month.</p>
          ) : (
            <ul className="space-y-3">
              {byCategory.map((row) => {
                const amount = Number(row._sum.amount ?? 0);
                const share = total > 0 ? Math.round((amount / total) * 100) : 0;
                return (
                  <li key={row.category} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-[13px]">
                      <span className="truncate">{CATEGORY_LABELS[row.category]}</span>
                      <span className="shrink-0 font-medium tabular-nums">
                        {formatCurrency(amount)}{" "}
                        <span className="text-xs font-normal text-muted-foreground">({share}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-chart-1"
                        style={{ width: `${share}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden py-0">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0 py-5">
          <div>
            <CardTitle>
              {new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-IN", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
            </CardTitle>
            <CardDescription>{expenses.length} entries shown.</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/expenses"
              className={cn(
                "rounded-md border border-border px-2.5 py-1 text-xs transition-colors hover:bg-accent",
                !categoryFilter && "border-primary/40 bg-primary/10 text-primary",
              )}
            >
              All categories
            </Link>
            {ENTRY_CATEGORIES.map((category) => (
              <Link
                key={category}
                href={`/dashboard/expenses?month=${key}&category=${category}`}
                className={cn(
                  "rounded-md border border-border px-2.5 py-1 text-xs transition-colors hover:bg-accent",
                  categoryFilter === category &&
                    "border-primary/40 bg-primary/10 text-primary",
                )}
              >
                {CATEGORY_LABELS[category]}
              </Link>
            ))}
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {expenses.length === 0 ? (
            <p className="border-t border-border px-5 py-8 text-[13px] text-muted-foreground">
              No expenses recorded this month.
            </p>
          ) : (
            <div className="overflow-x-auto border-t border-border">
            <table className="w-full min-w-[36rem] text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-5 py-2.5 font-medium">Date</th>
                  <th className="px-3 py-2.5 font-medium">Description</th>
                  <th className="px-3 py-2.5 font-medium">Category</th>
                  <th className="px-3 py-2.5 font-medium">Paid by</th>
                  <th className="px-5 py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {expenses.map((expense) => (
                  <tr key={expense.id} className="transition-colors hover:bg-muted/40">
                    <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                      {formatDate(expense.paymentDate)}
                    </td>
                    <td className="px-3 py-3">
                      <span className="block max-w-[22rem] truncate">{expense.description}</span>
                      {expense.notes ? (
                        <span className="block max-w-[22rem] truncate text-xs text-muted-foreground">
                          {expense.notes}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-3">
                      <Badge variant="secondary">{CATEGORY_LABELS[expense.category]}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">
                      {expense.method.replace("_", " ").toLowerCase()}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-medium tabular-nums">
                      {formatCurrency(Number(expense.amount))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
