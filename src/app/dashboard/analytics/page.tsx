import { PaymentStatus, BillStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getDashboardContext } from "@/lib/dashboard-context";
import { todayIST } from "@/lib/date-only";
import { formatCurrency } from "@/lib/utils";
import { excludeTestUsers } from "@/lib/test-users";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp, Receipt, Users, RefreshCw, AlertCircle, Wallet } from "lucide-react";

export const dynamic = "force-dynamic";

const MONTHS = 6;

/** Exclusive upper bound of a month bucket, in UTC. */
function monthEnd(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
}

function monthLabel(date: Date) {
  return date.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
}

export default async function AnalyticsPage() {
  const context = await getDashboardContext();
  if (!context) return null;
  const gymId = context.gymId;
  if (!gymId) {
    return (
      <div className="space-y-6">
        <DashboardPageHeader title="Analytics" description="No gym selected." />
      </div>
    );
  }

  const today = todayIST();
  const windowStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - (MONTHS - 1), 1));
  const monthStarts = Array.from({ length: MONTHS }, (_, index) => {
    return new Date(Date.UTC(windowStart.getUTCFullYear(), windowStart.getUTCMonth() + index, 1));
  });
  const thisMonthStart = monthStarts[monthStarts.length - 1];
  const thirtyDaysAgo = new Date(today);
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 30);

  // Aggregate per month in SQL. Loading every payment/expense/member row in the window and
  // bucketing it in Node made this page scale with data volume (519ms at 50k payments).
  // Aggregating in the database keeps it flat and uses the (gymId, status, receivedAt) and
  // (gymId, paymentDate) indexes; each bucket is [monthStart, nextMonthStart) in UTC, which is
  // the same range the previous monthKey() comparison produced.
  const [monthlyRevenue, monthlyExpenses, monthlyJoins, membershipsByPlan, renewalsLast30, outstanding, salariesThisMonth] =
    await Promise.all([
      Promise.all(
        monthStarts.map((start) =>
          prisma.payment.aggregate({
            where: {
              gymId,
              status: PaymentStatus.COMPLETED,
              receivedAt: { gte: start, lt: monthEnd(start) },
            },
            _sum: { amount: true },
          }),
        ),
      ),
      Promise.all(
        monthStarts.map((start) =>
          prisma.expense.aggregate({
            where: { gymId, paymentDate: { gte: start, lt: monthEnd(start) } },
            _sum: { amount: true },
          }),
        ),
      ),
      Promise.all(
        monthStarts.map((start) =>
          prisma.member.count({
            where: {
              gymId,
              deletedAt: null,
              joinDate: { gte: start, lt: monthEnd(start) },
              ...excludeTestUsers,
            },
          }),
        ),
      ),
      prisma.membership.groupBy({
        by: ["planId"],
        where: { gymId, endDate: { gt: today } },
        _count: { id: true },
      }),
      prisma.membership.count({
        where: { gymId, previousMembershipId: { not: null }, startDate: { gte: thirtyDaysAgo } },
      }),
      prisma.bill.aggregate({
        where: { gymId, deletedAt: null, dueAmount: { gt: 0 }, status: BillStatus.ISSUED },
        _sum: { dueAmount: true },
        _count: { id: true },
      }),
      prisma.salary.aggregate({
        where: { gymId, paymentDate: { gte: thisMonthStart } },
        _sum: { amount: true },
      }),
    ]);

  const planIds = membershipsByPlan.map((row) => row.planId);
  const plans = await prisma.plan.findMany({
    where: { id: { in: planIds } },
    select: { id: true, name: true },
  });

  const monthRows = monthStarts.map((start, index) => {
    const revenue = Number(monthlyRevenue[index]?._sum.amount ?? 0);
    const spend = Number(monthlyExpenses[index]?._sum.amount ?? 0);
    const joined = monthlyJoins[index] ?? 0;
    return {
      key: `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}`,
      label: monthLabel(start),
      revenue,
      expenses: spend,
      profit: revenue - spend,
      joined,
    };
  });

  const maxValue = Math.max(...monthRows.map((row) => Math.max(row.revenue, row.expenses)), 1);
  const thisMonth = monthRows[monthRows.length - 1];
  const totalMembers = membershipsByPlan.reduce((sum, row) => sum + row._count.id, 0);

  return (
    <div className="page-stack">
      <DashboardPageHeader
        title="Analytics"
        description="Revenue, expenses and membership performance for the last six months."
      />

      <section aria-label="Financial summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard title="Revenue this month" value={formatCurrency(thisMonth.revenue)} icon={TrendingUp} variant="success" />
        <StatCard title="Expenses this month" value={formatCurrency(thisMonth.expenses)} icon={Receipt} />
        <StatCard
          title="Profit this month"
          value={formatCurrency(thisMonth.profit)}
          icon={Wallet}
          variant={thisMonth.profit >= 0 ? "success" : "danger"}
        />
        <StatCard title="New members this month" value={String(thisMonth.joined)} icon={Users} />
        <StatCard title="Renewals in last 30 days" value={String(renewalsLast30)} icon={RefreshCw} />
        <StatCard
          title="Outstanding payments"
          value={formatCurrency(Number(outstanding._sum.dueAmount ?? 0))}
          icon={AlertCircle}
          variant={outstanding._count.id > 0 ? "warning" : "default"}
        />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Revenue vs expenses</CardTitle>
          <CardDescription>Last {MONTHS} months, completed payments only.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-chart-1" /> Revenue
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-chart-2" /> Expenses
            </span>
          </div>
          <div className="flex items-end gap-2 overflow-x-auto pb-1">
            {monthRows.map((row) => (
              <div key={row.key} className="flex min-w-16 flex-1 flex-col items-center gap-2">
                <div className="flex h-40 w-full items-end justify-center gap-1.5">
                  <div
                    className="w-2.5 rounded-sm bg-chart-1 transition-[height] duration-300"
                    style={{ height: `${Math.max(2, (row.revenue / maxValue) * 100)}%` }}
                    title={`Revenue ${formatCurrency(row.revenue)}`}
                  />
                  <div
                    className="w-2.5 rounded-sm bg-chart-2 transition-[height] duration-300"
                    style={{ height: `${Math.max(2, (row.expenses / maxValue) * 100)}%` }}
                    title={`Expenses ${formatCurrency(row.expenses)}`}
                  />
                </div>
                <span className="text-xs font-medium">{row.label}</span>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {formatCurrency(row.profit)}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="overflow-hidden py-0">
          <CardHeader className="py-5">
            <CardTitle>Month by month</CardTitle>
            <CardDescription>Revenue, spend, profit and registrations.</CardDescription>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <div className="overflow-x-auto border-t border-border">
              <table className="w-full min-w-[26rem] text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Month</th>
                    <th className="px-3 py-2.5 text-right font-medium">Revenue</th>
                    <th className="px-3 py-2.5 text-right font-medium">Expenses</th>
                    <th className="px-3 py-2.5 text-right font-medium">Profit</th>
                    <th className="px-5 py-2.5 text-right font-medium">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {monthRows.map((row) => (
                    <tr key={row.key} className="transition-colors hover:bg-muted/40">
                      <td className="px-5 py-3">{row.label}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(row.revenue)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(row.expenses)}</td>
                      <td className="px-3 py-3 text-right font-medium tabular-nums">{formatCurrency(row.profit)}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{row.joined}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Membership distribution</CardTitle>
              <CardDescription>Active memberships by plan.</CardDescription>
            </CardHeader>
            <CardContent>
              {membershipsByPlan.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
                  No active memberships yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {membershipsByPlan
                    .map((row) => ({
                      name: plans.find((plan) => plan.id === row.planId)?.name ?? row.planId,
                      count: row._count.id,
                    }))
                    .sort((a, b) => b.count - a.count)
                    .map((row) => {
                      const share = totalMembers > 0 ? Math.round((row.count / totalMembers) * 100) : 0;
                      return (
                        <li key={row.name} className="space-y-1">
                          <div className="flex items-center justify-between text-sm">
                            <span className="truncate">{row.name}</span>
                            <span className="text-muted-foreground">
                              {row.count} ({share}%)
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                            <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                          </div>
                        </li>
                      );
                    })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Trainer salary cost</CardTitle>
              <CardDescription>Salaries paid this month.</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="figure text-2xl font-semibold">
                {formatCurrency(Number(salariesThisMonth._sum.amount ?? 0))}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Recorded in the salary ledger; commissions are tracked on Trainers.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
