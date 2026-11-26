'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createLogger } from "@/lib/logger";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { SelectNative } from "@/components/ui/select-native";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ListOrdered, IndianRupee, CircleCheck, CircleDollarSign, Loader2 } from "lucide-react";
import { TrainerLeaderboard } from "@/components/trainers/TrainerLeaderboard";
import { TrainerRoster } from "@/components/trainers/trainer-roster";
import { useActionQueue } from "@/hooks/use-action-queue";
import { formatCurrency } from "@/lib/utils";

const logger = createLogger("dashboard-trainers");

interface Commission {
  id: string;
  amount: number;
  commissionRate: number;
  baseAmount: number;
  month: number;
  year: number;
  isPaid: boolean;
  paidDate: string | null;
  trainer: {
    id: string;
    name: string;
    email: string;
  };
  member: {
    id: string;
    name: string;
    phone: string;
  };
}

interface CommissionSummary {
  totalCommissions: number;
  totalAmount: number;
  paidAmount: number;
  unpaidAmount: number;
}

export default function TrainersPage() {
  const router = useRouter();
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [summary, setSummary] = useState<CommissionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [filterPaid, setFilterPaid] = useState<string>('all');
  const [payingCommissionId, setPayingCommissionId] = useState<string | null>(null);
  const { enqueueAction, isQueued } = useActionQueue();

  useEffect(() => {
    fetchCommissions();
  }, [selectedMonth, selectedYear, filterPaid]);

  const fetchCommissions = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedMonth) params.append('month', selectedMonth.toString());
      if (selectedYear) params.append('year', selectedYear.toString());
      if (filterPaid !== 'all') params.append('isPaid', filterPaid);

      const response = await fetch(`/api/trainers/commissions?${params}`);
      if (!response.ok) throw new Error('Failed to fetch commissions');
      
      const data = await response.json();
      setCommissions(data.commissions);
      setSummary(data.summary);
    } catch (error) {
      logger.error('Error fetching commissions:', error as Error);
      alert('Failed to load commissions');
    } finally {
      setLoading(false);
    }
  };

  const markAsPaid = async (commissionId: string) => {
    enqueueAction(`mark-commission-paid:${commissionId}`, async () => {
      setPayingCommissionId(commissionId);
      try {
        const response = await fetch('/api/trainers/commissions', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ commissionId, isPaid: true }),
        });

        if (!response.ok) throw new Error('Failed to mark as paid');

        await fetchCommissions();
      } catch (error) {
        logger.error('Error marking commission as paid:', error as Error);
        alert('Failed to mark commission as paid');
      } finally {
        setPayingCommissionId((current) => (current === commissionId ? null : current));
      }
    });
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  return (
    <div className="page-stack">
      <DashboardPageHeader
        title="Trainers"
        description="The roster, commission earned on admissions, and what has been paid out."
      />

      <TrainerRoster />

      <TrainerLeaderboard />

      <section aria-label="Commission totals" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Commissions"
          value={String(summary?.totalCommissions ?? 0)}
          icon={ListOrdered}
          hint="Entries in this period"
        />
        <StatCard
          title="Total earned"
          value={formatCurrency(summary?.totalAmount ?? 0)}
          icon={IndianRupee}
          hint="Before payouts"
        />
        <StatCard
          title="Paid out"
          value={formatCurrency(summary?.paidAmount ?? 0)}
          icon={CircleCheck}
          variant="success"
          hint="Settled with trainers"
        />
        <StatCard
          title="Unpaid"
          value={formatCurrency(summary?.unpaidAmount ?? 0)}
          icon={CircleDollarSign}
          variant={(summary?.unpaidAmount ?? 0) > 0 ? "warning" : "default"}
          hint={(summary?.unpaidAmount ?? 0) > 0 ? "Awaiting payout" : "Nothing owed"}
        />
      </section>

      <Card className="py-4">
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="commission-month">Month</Label>
              <SelectNative
                id="commission-month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
              >
                <option value="">All months</option>
                {monthNames.map((month, index) => (
                  <option key={index} value={index + 1}>{month}</option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="commission-year">Year</Label>
              <SelectNative
                id="commission-year"
                value={selectedYear}
                onChange={(e) => setSelectedYear(parseInt(e.target.value))}
              >
                <option value="">All years</option>
                {[2024, 2025, 2026, 2027].map(year => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="commission-status">Payment status</Label>
              <SelectNative
                id="commission-status"
                value={filterPaid}
                onChange={(e) => setFilterPaid(e.target.value)}
              >
                <option value="all">All</option>
                <option value="true">Paid</option>
                <option value="false">Unpaid</option>
              </SelectNative>
            </div>
            <Button onClick={fetchCommissions} className="w-full">
              Apply filters
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Commissions Table */}
      <Card className="overflow-hidden py-0">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Trainer</TableHead>
              <TableHead>Member</TableHead>
              <TableHead>Period</TableHead>
              <TableHead className="text-right">Base</TableHead>
              <TableHead className="text-right">Rate</TableHead>
              <TableHead className="text-right">Commission</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  Loading commissions…
                </TableCell>
              </TableRow>
            ) : commissions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  No commissions for this period.
                </TableCell>
              </TableRow>
            ) : (
              commissions.map((commission) => (
                <TableRow key={commission.id}>
                  <TableCell>
                    <div className="text-[13px] font-medium">{commission.trainer.name}</div>
                    <div className="text-xs text-muted-foreground">{commission.trainer.email}</div>
                  </TableCell>
                  <TableCell>
                    <div className="text-[13px]">{commission.member.name}</div>
                    <div className="text-xs text-muted-foreground">{commission.member.phone}</div>
                  </TableCell>
                  <TableCell className="text-[13px] text-muted-foreground">
                    {monthNames[commission.month - 1]} {commission.year}
                  </TableCell>
                  <TableCell className="text-right text-[13px] tabular-nums">
                    {formatCurrency(commission.baseAmount)}
                  </TableCell>
                  <TableCell className="text-right text-[13px] tabular-nums">
                    {commission.commissionRate}%
                  </TableCell>
                  <TableCell className="text-right text-[13px] font-semibold tabular-nums">
                    {formatCurrency(commission.amount)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={commission.isPaid ? "success" : "warning"}>
                      {commission.isPaid ? "Paid" : "Unpaid"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {!commission.isPaid && (
                      <Button
                        onClick={() => markAsPaid(commission.id)}
                        disabled={isQueued(`mark-commission-paid:${commission.id}`)}
                        variant="outline"
                        size="sm"
                      >
                        {payingCommissionId === commission.id || isQueued(`mark-commission-paid:${commission.id}`) ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Loader2 className="size-3.5 animate-spin" aria-hidden />
                            Saving…
                          </span>
                        ) : (
                          "Mark paid"
                        )}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
