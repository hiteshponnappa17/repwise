import Link from "next/link";
import {
  Users,
  UserCheck,
  UserX,
  CalendarClock,
  UserPlus,
  IndianRupee,
  AlertCircle,
  Receipt,
  ArrowRight,
} from "lucide-react";
import { PaymentStatus, BillStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getDashboardContext } from "@/lib/dashboard-context";
import { todayIST } from "@/lib/date-only";
import { formatCurrency, formatDate } from "@/lib/utils";
import { countActiveMembers } from "@/lib/queries/member-status";
import { excludeTestUsers } from "@/lib/test-users";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  ChartLegend,
  RevenueExpenseChart,
  type CashflowPoint,
} from "@/components/dashboard/revenue-expense-chart";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Business dashboard: members, revenue, expenses and the work due this month. */
export const dynamic = "force-dynamic";

const IST_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function monthStartOf(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

function monthStartOffset(date: Date, offset: number) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1));
}

function greetingFor(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function daysUntil(from: Date, to: Date) {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

function ListRow({
  href,
  title,
  meta,
  trailing,
}: {
  href: string;
  title: string;
  meta: string;
  trailing: React.ReactNode;
}) {
  return (
    <li className="border-b border-border/70 last:border-0">
      <Link
        href={href}
        className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-muted/50"
      >
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-medium text-foreground">
            {title}
          </span>
          <span className="block truncate text-xs text-muted-foreground">{meta}</span>
        </span>
        <span className="shrink-0 text-right">{trailing}</span>
      </Link>
    </li>
  );
}

function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
      {children}
    </p>
  );
}

export default async function DashboardPage() {
  const context = await getDashboardContext();
  if (!context) return null;
  const gymId = context.gymId;

  const today = todayIST();
  const tomorrow = addDays(today, 1);
  const sevenDaysFromNow = addDays(today, 7);
  const monthStart = monthStartOf(today);

  const gymName = context.gyms.find((gym) => gym.id === gymId)?.name ?? "";

  // Greeting and the human date both read in the gym's own timezone.
  const now = new Date();
  const istHour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hour12: false,
    }).format(now)
  );
  const dateLabel = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(now);
  const firstName = context.userName.split(" ").filter(Boolean)[0] ?? "there";

  if (!gymId) {
    return (
      <div className="page-stack">
        <div>
          <p className="text-[13px] text-muted-foreground">{dateLabel}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em] md:text-[28px]">
            {greetingFor(istHour)}, {firstName}
          </h1>
        </div>
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-sm font-medium">No gym selected</p>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Your account has no gym yet. Create one in Settings to start tracking members.
            </p>
            <Button asChild className="mt-4" size="sm">
              <Link href="/dashboard/settings">Open settings</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const memberScope = { gymId, deletedAt: null, ...excludeTestUsers };

  // Six months of cashflow: 12 narrow aggregates on indexed date columns.
  const seriesStarts = Array.from({ length: 6 }, (_, index) =>
    monthStartOffset(monthStart, index - 5)
  );
  const nextMonthStart = monthStartOffset(monthStart, 1);

  const [
    totalMembers,
    activeMembers,
    expiringSoon,
    newThisMonth,
    revenueThisMonth,
    outstanding,
    expensesThisMonth,
    recentMembers,
    recentPayments,
    upcomingExpirations,
    recentRenewals,
    revenueSeries,
    expenseSeries,
  ] = await Promise.all([
    prisma.member.count({ where: memberScope }),
    countActiveMembers(prisma, memberScope),
    prisma.membership.count({
      where: {
        gymId,
        endDate: { gte: today, lte: sevenDaysFromNow },
        Member: memberScope,
      },
    }),
    prisma.member.count({
      where: { ...memberScope, joinDate: { gte: monthStart, lt: tomorrow } },
    }),
    prisma.payment.aggregate({
      where: {
        gymId,
        status: PaymentStatus.COMPLETED,
        receivedAt: { gte: monthStart, lt: tomorrow },
      },
      _sum: { amount: true },
    }),
    prisma.bill.aggregate({
      where: { gymId, deletedAt: null, dueAmount: { gt: 0 }, status: BillStatus.ISSUED },
      _sum: { dueAmount: true },
      _count: { id: true },
    }),
    prisma.expense.aggregate({
      where: { gymId, paymentDate: { gte: monthStart, lt: tomorrow } },
      _sum: { amount: true },
    }),
    prisma.member.findMany({
      where: memberScope,
      orderBy: { joinDate: "desc" },
      take: 5,
      select: { id: true, name: true, phone: true, joinDate: true },
    }),
    prisma.payment.findMany({
      where: { gymId, status: PaymentStatus.COMPLETED },
      orderBy: { receivedAt: "desc" },
      take: 5,
      select: {
        id: true,
        amount: true,
        method: true,
        receivedAt: true,
        Member: { select: { id: true, name: true } },
      },
    }),
    prisma.membership.findMany({
      where: { gymId, endDate: { gte: today }, Member: memberScope },
      orderBy: { endDate: "asc" },
      take: 5,
      select: {
        id: true,
        endDate: true,
        Member: { select: { id: true, name: true, phone: true } },
        Plan: { select: { name: true } },
      },
    }),
    prisma.membership.findMany({
      where: { gymId, previousMembershipId: { not: null } },
      orderBy: { startDate: "desc" },
      take: 5,
      select: {
        id: true,
        startDate: true,
        amount: true,
        Member: { select: { id: true, name: true } },
        Plan: { select: { name: true } },
      },
    }),
    Promise.all(
      seriesStarts.map((start, index) =>
        prisma.payment.aggregate({
          where: {
            gymId,
            status: PaymentStatus.COMPLETED,
            receivedAt: { gte: start, lt: seriesStarts[index + 1] ?? nextMonthStart },
          },
          _sum: { amount: true },
        })
      )
    ),
    Promise.all(
      seriesStarts.map((start, index) =>
        prisma.expense.aggregate({
          where: {
            gymId,
            paymentDate: { gte: start, lt: seriesStarts[index + 1] ?? nextMonthStart },
          },
          _sum: { amount: true },
        })
      )
    ),
  ]);

  // A member is either active (has a membership ending after today) or expired
  // (no membership, or every membership already ended), so the expired count is
  // the complement of the active count. This avoids a second correlated scan.
  const expiredMembers = Math.max(totalMembers - activeMembers, 0);

  const revenue = Number(revenueThisMonth._sum.amount ?? 0);
  const expenses = Number(expensesThisMonth._sum.amount ?? 0);
  const outstandingAmount = Number(outstanding._sum.dueAmount ?? 0);
  const outstandingBills = outstanding._count.id;

  const cashflow: CashflowPoint[] = seriesStarts.map((start, index) => ({
    month: IST_MONTHS[start.getUTCMonth()],
    revenue: Number(revenueSeries[index]._sum.amount ?? 0),
    expenses: Number(expenseSeries[index]._sum.amount ?? 0),
  }));
  const hasCashflow = cashflow.some((point) => point.revenue > 0 || point.expenses > 0);

  return (
    <div className="page-stack">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[13px] text-muted-foreground">{dateLabel}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-foreground md:text-[28px]">
            {greetingFor(istHour)}, {firstName}
          </h1>
          <p className="mt-1 truncate text-[13px] text-muted-foreground">
            {gymName ? `${gymName} · ` : ""}
            {activeMembers} active {activeMembers === 1 ? "member" : "members"}
            {expiringSoon > 0 ? ` · ${expiringSoon} expiring this week` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/dashboard/payments">
              <IndianRupee className="size-4" aria-hidden />
              Record payment
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/dashboard/members/new">
              <UserPlus className="size-4" aria-hidden />
              Add member
            </Link>
          </Button>
        </div>
      </header>

      <section
        aria-label="Key numbers"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        <StatCard
          title="Total members"
          value={String(totalMembers)}
          icon={Users}
          hint={`${newThisMonth} joined this month`}
        />
        <StatCard
          title="Active members"
          value={String(activeMembers)}
          icon={UserCheck}
          variant="success"
          hint={`${expiredMembers} expired`}
        />
        <StatCard
          title="Expiring in 7 days"
          value={String(expiringSoon)}
          icon={CalendarClock}
          variant={expiringSoon > 0 ? "warning" : "default"}
          hint={expiringSoon > 0 ? "Worth a renewal call" : "Nothing due this week"}
        />
        <StatCard
          title="Revenue this month"
          value={formatCurrency(revenue)}
          icon={IndianRupee}
          hint={`${formatCurrency(expenses)} spent this month`}
        />
        <StatCard
          title="Outstanding"
          value={formatCurrency(outstandingAmount)}
          icon={AlertCircle}
          variant={outstandingBills > 0 ? "warning" : "default"}
          hint={
            outstandingBills > 0
              ? `${outstandingBills} unpaid ${outstandingBills === 1 ? "bill" : "bills"}`
              : "All bills settled"
          }
        />
        <StatCard
          title="Expenses this month"
          value={formatCurrency(expenses)}
          icon={Receipt}
          hint={revenue - expenses >= 0 ? "Running at a surplus" : "Spending above revenue"}
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Revenue and expenses</CardTitle>
              <CardDescription>Payments received against expenses, by month.</CardDescription>
            </div>
            <div className="flex items-center gap-3">
              <ChartLegend />
              <Button asChild variant="ghost" size="sm">
                <Link href="/dashboard/analytics">
                  Analytics
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {hasCashflow ? (
              <RevenueExpenseChart data={cashflow} />
            ) : (
              <EmptyNote>
                No payments or expenses in the last six months yet. The chart fills in as
                the desk records money.
              </EmptyNote>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Upcoming renewals</CardTitle>
              <CardDescription>Memberships ending soonest.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/renewals">All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {upcomingExpirations.length === 0 ? (
              <EmptyNote>Nothing expiring.</EmptyNote>
            ) : (
              <ul>
                {upcomingExpirations.map((membership) => {
                  const days = daysUntil(today, membership.endDate);
                  return (
                    <ListRow
                      key={membership.id}
                      href={`/dashboard/members/${membership.Member.id}`}
                      title={membership.Member.name}
                      meta={membership.Plan.name}
                      trailing={
                        <Badge variant={days <= 7 ? "warning" : "secondary"}>
                          {days <= 0 ? "Today" : `${days}d left`}
                        </Badge>
                      }
                    />
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Recent registrations</CardTitle>
              <CardDescription>Newest members at the desk.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/members">All members</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentMembers.length === 0 ? (
              <EmptyNote>No members yet. Add the first one to get started.</EmptyNote>
            ) : (
              <ul>
                {recentMembers.map((member) => (
                  <ListRow
                    key={member.id}
                    href={`/dashboard/members/${member.id}`}
                    title={member.name}
                    meta={member.phone}
                    trailing={
                      <span className="text-xs text-muted-foreground">
                        {formatDate(member.joinDate)}
                      </span>
                    }
                  />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Recent payments</CardTitle>
              <CardDescription>Money taken at the desk.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/payments">All payments</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentPayments.length === 0 ? (
              <EmptyNote>No payments recorded yet.</EmptyNote>
            ) : (
              <ul>
                {recentPayments.map((payment) => (
                  <ListRow
                    key={payment.id}
                    href={`/dashboard/members/${payment.Member.id}`}
                    title={payment.Member.name}
                    meta={`${payment.method.replace("_", " ").toLowerCase()} · ${formatDate(payment.receivedAt)}`}
                    trailing={
                      <span className="figure text-[13px] font-semibold">
                        {formatCurrency(Number(payment.amount))}
                      </span>
                    }
                  />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Recent renewals</CardTitle>
              <CardDescription>Memberships continued from a previous term.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/renewals">Renewals</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentRenewals.length === 0 ? (
              <EmptyNote>No renewals yet.</EmptyNote>
            ) : (
              <ul>
                {recentRenewals.map((membership) => (
                  <ListRow
                    key={membership.id}
                    href={`/dashboard/members/${membership.Member.id}`}
                    title={membership.Member.name}
                    meta={`${membership.Plan.name} · ${formatDate(membership.startDate)}`}
                    trailing={
                      <span className="figure text-[13px] font-semibold">
                        {formatCurrency(Number(membership.amount))}
                      </span>
                    }
                  />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className={cn("bg-card")}>
          <CardHeader>
            <CardTitle>What needs attention</CardTitle>
            <CardDescription>The three numbers that decide the week.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Link
              href="/dashboard/renewals"
              className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-3 transition-colors hover:bg-muted/50"
            >
              <span className="flex items-center gap-2.5 text-[13px] font-medium">
                <CalendarClock className="size-4 text-warning" aria-hidden />
                Expiring in 7 days
              </span>
              <span className="figure text-sm font-semibold tabular-nums">{expiringSoon}</span>
            </Link>
            <Link
              href="/dashboard/payments"
              className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-3 transition-colors hover:bg-muted/50"
            >
              <span className="flex items-center gap-2.5 text-[13px] font-medium">
                <AlertCircle className="size-4 text-warning" aria-hidden />
                Outstanding bills
              </span>
              <span className="figure text-sm font-semibold tabular-nums">
                {outstandingBills}
              </span>
            </Link>
            <Link
              href="/dashboard/members?status=EXPIRED"
              className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-3 transition-colors hover:bg-muted/50"
            >
              <span className="flex items-center gap-2.5 text-[13px] font-medium">
                <UserX className="size-4 text-muted-foreground" aria-hidden />
                Expired members
              </span>
              <span className="figure text-sm font-semibold tabular-nums">
                {expiredMembers}
              </span>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
