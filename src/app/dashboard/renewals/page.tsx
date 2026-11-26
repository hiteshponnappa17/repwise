import Link from "next/link";
import { CalendarClock, Phone } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { getDashboardContext } from "@/lib/dashboard-context";
import { todayIST } from "@/lib/date-only";
import { formatCurrency, formatDate } from "@/lib/utils";
import { excludeTestUsers } from "@/lib/test-users";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const BUCKETS = [
  { id: "7", label: "Within 7 days", caption: "Call these first" },
  { id: "15", label: "Within 15 days", caption: "Next in line" },
  { id: "30", label: "Within 30 days", caption: "This month" },
  { id: "expired", label: "Expired", caption: "Already lapsed" },
  { id: "renewed", label: "Renewed", caption: "Last 30 days" },
] as const;

type BucketId = (typeof BUCKETS)[number]["id"];

type RenewalRow = {
  id: string;
  memberId: string;
  startDate: Date;
  endDate: Date;
  amount: unknown;
  Member: { id: string; name: string; phone: string };
  Plan: { name: string };
  PreviousMembership?: { endDate: Date; Plan: { name: string } } | null;
};

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function daysBetween(from: Date, to: Date) {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export default async function RenewalsPage({
  searchParams,
}: {
  searchParams: Promise<{ bucket?: string }>;
}) {
  const context = await getDashboardContext();
  if (!context) return null;

  const params = await searchParams;
  const bucket: BucketId = BUCKETS.some((candidate) => candidate.id === params.bucket)
    ? (params.bucket as BucketId)
    : "7";

  const gymId = context.gymId;
  if (!gymId) {
    return (
      <div className="space-y-6">
        <DashboardPageHeader title="Renewals" description="No gym selected." />
      </div>
    );
  }

  const today = todayIST();
  const in30 = addDays(today, 30);
  const thirtyDaysAgo = addDays(today, -30);
  const memberScope = { deletedAt: null, ...excludeTestUsers };

  const [upcoming, renewed] = await Promise.all([
    prisma.membership.findMany({
      where: { gymId, endDate: { gte: today, lte: in30 }, Member: memberScope },
      orderBy: { endDate: "asc" },
      take: 600,
      select: {
        id: true,
        memberId: true,
        startDate: true,
        endDate: true,
        amount: true,
        Member: { select: { id: true, name: true, phone: true } },
        Plan: { select: { name: true } },
      },
    }),
    prisma.membership.findMany({
      where: {
        gymId,
        previousMembershipId: { not: null },
        startDate: { gte: thirtyDaysAgo },
        Member: memberScope,
      },
      orderBy: { startDate: "desc" },
      take: 100,
      select: {
        id: true,
        memberId: true,
        startDate: true,
        endDate: true,
        amount: true,
        Member: { select: { id: true, name: true, phone: true } },
        Plan: { select: { name: true } },
        PreviousMembership: { select: { endDate: true, Plan: { select: { name: true } } } },
      },
    }),
  ]);

  // One row per member: their latest membership ending inside the window.
  const latestByMember = new Map<string, (typeof upcoming)[number]>();
  for (const membership of upcoming) {
    const existing = latestByMember.get(membership.memberId);
    if (!existing || membership.endDate > existing.endDate) {
      latestByMember.set(membership.memberId, membership);
    }
  }
  const renewals = Array.from(latestByMember.values()).sort(
    (a, b) => a.endDate.getTime() - b.endDate.getTime(),
  );

  const expired = await prisma.membership.findMany({
    where: {
      gymId,
      endDate: { lt: today },
      Member: {
        ...memberScope,
        Membership: { none: { endDate: { gt: today } } },
      },
    },
    orderBy: { endDate: "desc" },
    take: 100,
    select: {
      id: true,
      memberId: true,
      startDate: true,
      endDate: true,
      amount: true,
      Member: { select: { id: true, name: true, phone: true } },
      Plan: { select: { name: true } },
    },
  });

  const inSeven = renewals.filter((row) => daysBetween(today, row.endDate) <= 7);
  const inFifteen = renewals.filter((row) => {
    const days = daysBetween(today, row.endDate);
    return days > 7 && days <= 15;
  });
  const inThirty = renewals.filter((row) => daysBetween(today, row.endDate) > 15);

  const rows: RenewalRow[] =
    bucket === "expired"
      ? expired
      : bucket === "renewed"
        ? renewed
        : bucket === "7"
          ? inSeven
          : bucket === "15"
            ? inFifteen
            : inThirty;

  const memberIds = Array.from(new Set(rows.map((row) => row.memberId)));
  const payments =
    memberIds.length === 0
      ? []
      : await prisma.payment.findMany({
          where: { gymId, memberId: { in: memberIds } },
          select: { memberId: true, amount: true, receivedAt: true },
        });

  function paidFor(row: RenewalRow) {
    return payments
      .filter(
        (payment) =>
          payment.memberId === row.memberId &&
          payment.receivedAt >= row.startDate &&
          payment.receivedAt <= row.endDate,
      )
      .reduce((sum, payment) => sum + Number(payment.amount), 0);
  }

  const totalDue = renewals.reduce((sum, row) => sum + Number(row.amount), 0);

  return (
    <div className="page-stack">
      <DashboardPageHeader
        title="Renewals"
        description="Every membership that needs a conversation, in one place."
        meta={
          <span className="text-[13px] text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">
              {formatCurrency(totalDue)}
            </span>{" "}
            of memberships ending in the next 30 days
          </span>
        }
      />

      <section aria-label="Renewal buckets" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Expiring in 7 days" value={String(inSeven.length)} icon={CalendarClock} variant={inSeven.length > 0 ? "warning" : "default"} />
        <StatCard title="Expiring in 15 days" value={String(inFifteen.length)} icon={CalendarClock} />
        <StatCard title="Expiring in 30 days" value={String(inThirty.length)} icon={CalendarClock} />
        <StatCard title="Expired" value={String(expired.length)} icon={CalendarClock} variant={expired.length > 0 ? "danger" : "default"} />
      </section>

      <div className="flex flex-wrap gap-2">
        {BUCKETS.map((entry) => {
          const count =
            entry.id === "7"
              ? inSeven.length
              : entry.id === "15"
                ? inFifteen.length
                : entry.id === "30"
                  ? inThirty.length
                  : entry.id === "expired"
                    ? expired.length
                    : renewed.length;
          return (
            <Link
              key={entry.id}
              href={`/dashboard/renewals?bucket=${entry.id}`}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
                bucket === entry.id &&
                  "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary",
              )}
            >
              {entry.label}
              <span className="tabular-nums text-xs opacity-70">{count}</span>
            </Link>
          );
        })}
      </div>

      <Card className="overflow-hidden py-0">
        <CardHeader className="py-5">
          <CardTitle>
            {BUCKETS.find((entry) => entry.id === bucket)?.label}
          </CardTitle>
          <CardDescription>
            {BUCKETS.find((entry) => entry.id === bucket)?.caption}
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {rows.length === 0 ? (
            <p className="px-5 pb-8 text-[13px] text-muted-foreground">Nothing in this bucket.</p>
          ) : (
            <div className="overflow-x-auto border-t border-border">
            <table className="w-full min-w-[44rem] text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-5 py-2.5 font-medium">Member</th>
                  <th className="px-3 py-2.5 font-medium">Plan</th>
                  <th className="px-3 py-2.5 font-medium">Expiry</th>
                  <th className="px-3 py-2.5 font-medium">Previous</th>
                  <th className="px-3 py-2.5 text-right font-medium">Amount</th>
                  <th className="px-3 py-2.5 text-right font-medium">Paid</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {rows.map((row) => {
                  const paid = paidFor(row);
                  const amount = Number(row.amount);
                  const settled = paid + 0.01 >= amount;
                  const previous = row.PreviousMembership?.Plan.name ?? "—";
                  const days = daysBetween(today, row.endDate);
                  return (
                    <tr key={row.id} className="transition-colors hover:bg-muted/40">
                      <td className="px-5 py-3">
                        <Link
                          href={`/dashboard/members/${row.Member.id}`}
                          className="block font-medium hover:underline"
                        >
                          {row.Member.name}
                        </Link>
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Phone className="h-3 w-3" aria-hidden />
                          {row.Member.phone}
                        </span>
                      </td>
                      <td className="px-3 py-3">{row.Plan.name}</td>
                      <td className="whitespace-nowrap px-3 py-3">
                        {formatDate(row.endDate)}
                        <span className={cn("ml-1.5 text-xs", days <= 7 ? "text-warning" : "text-muted-foreground")}>
                          {days < 0 ? `${Math.abs(days)}d ago` : `in ${days}d`}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">{previous}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                        {formatCurrency(amount)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                        {formatCurrency(paid)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant={settled ? "success" : "warning"}>
                          {settled ? "Paid" : "Balance"}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/dashboard/members/${row.Member.id}/renew`}>
                            Renew
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
