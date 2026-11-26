"use client";

import { useState } from "react";
import { FileText, Search, Filter, Eye, Download, MessageSquare, Send, Loader2, Bell } from "lucide-react";
import Link from "next/link";
import { formatDate, formatCurrency } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNative } from "@/components/ui/select-native";
import {
  WHATSAPP_BUSINESS_LABEL,
  WHATSAPP_SETUP_HINT,
} from "@/lib/messaging/whatsapp-copy";
import { useActionQueue } from "@/hooks/use-action-queue";
import {
  type BillListItem,
  useBillsList,
  usePaymentsNotSent,
  useRenewalReminderCandidates,
} from "@/hooks/use-bills-list";

interface Bill extends BillListItem {}

function billMember(bill: Bill) {
  return bill.member ?? bill.Member;
}

function billGeneratedBy(bill: Bill) {
  return bill.generatedBy ?? bill.User;
}

interface PaymentNotSent {
  id: string;
  amount: string;
  method: string;
  receivedAt: string;
  packageDuration: string | null;
  Member: { id: string; name: string; phone: string; externalId: string | null };
  User: { name: string };
}

interface RenewalCandidate {
  id: string;
  name: string;
  phone: string;
  nextRenewalDate: string | null;
}

export default function BillsPage() {
  const [activeTab, setActiveTab] = useState("bills");
  const { bills, billsLoading: loading, mutateBills } = useBillsList();
  const [searchTerm, setSearchTerm] = useState("");
  const [filterProgram, setFilterProgram] = useState<string>("ALL");

  const { paymentsNotSent, paymentsLoading, mutatePaymentsNotSent } = usePaymentsNotSent(
    activeTab === "not-sent",
  );

  const [reminderLookback, setReminderLookback] = useState("30");
  const [reminderFromDate, setReminderFromDate] = useState("");
  const { dueIn7Days, dueIn3Days, remindersLoading, mutateReminderCandidates } =
    useRenewalReminderCandidates(activeTab === "reminders", reminderLookback, reminderFromDate);

  const [sendingBillId, setSendingBillId] = useState<string | null>(null);
  const [sendingReminders, setSendingReminders] = useState(false);
  const { enqueueAction, isQueued } = useActionQueue();

  const sendBill = async (paymentId: string) => {
    enqueueAction(`send-bill:${paymentId}`, async () => {
      setSendingBillId(paymentId);
      try {
        const res = await fetch(`/api/payments/${paymentId}/send-bill`, { method: "POST" });
        const data = await res.json();
        if (res.ok && data.success) {
          await mutatePaymentsNotSent();
        } else {
          alert(data.error || data.message || "Failed to send bill");
        }
      } catch (e) {
        alert("Failed to send bill");
      } finally {
        setSendingBillId((current) => (current === paymentId ? null : current));
      }
    });
  };

  const sendBulkReminders = async (memberIds: string[]) => {
    if (memberIds.length === 0) return;
    if (!confirm(`Send renewal reminders to ${memberIds.length} member(s)?`)) return;
    enqueueAction("send-bulk-renewal-reminders", async () => {
      setSendingReminders(true);
      try {
        const res = await fetch("/api/renewals/send-bulk-reminders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ memberIds }),
        });
        const data = await res.json();
        if (res.ok) {
          alert(`Sent: ${data.sent}, Failed: ${data.failed}`);
          await mutateReminderCandidates();
        } else {
          alert(data.error || "Failed to send reminders");
        }
      } finally {
        setSendingReminders(false);
      }
    });
  };

  const filteredBills = bills.filter((bill) => {
    const m = billMember(bill);
    if (!m) return false;
    const matchesSearch =
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.phone.includes(searchTerm) ||
      bill.billNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (m.externalId && m.externalId.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesProgram = filterProgram === "ALL" || bill.programType === filterProgram;

    return matchesSearch && matchesProgram;
  });

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      ISSUED: "bg-info/10 text-info border-info/25",
      PARTIALLY_PAID: "bg-warning/10 text-warning border-warning/30",
      PAID: "bg-success/10 text-success border-success/25",
      OVERDUE: "bg-destructive/10 text-destructive border-destructive/25",
      CANCELLED: "bg-muted text-muted-foreground border-border",
    };
    return styles[status] || styles.ISSUED;
  };

  const getProgramBadge = (program: string) => {
    const styles = {
      MAINTENANCE: "bg-info/10 text-info border-info/25",
      BODYBUILDING: "bg-primary/10 text-primary border-primary/25",
      WEIGHT_LOSS: "bg-success/10 text-success border-success/25",
    };
    return styles[program as keyof typeof styles] || styles.MAINTENANCE;
  };

  return (
    <div className="page-stack">
      <DashboardPageHeader
        title="Bills & receipts"
        description="Generate bills, download receipts and send them to members."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/dashboard/bills/whatsapp">
                <MessageSquare className="size-4" aria-hidden />
                {WHATSAPP_BUSINESS_LABEL} messages
              </Link>
            </Button>
            <Button asChild>
              <Link href="/dashboard/bills/generate">
                <FileText className="size-4" aria-hidden />
                Generate bill
              </Link>
            </Button>
          </>
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full max-w-md grid-cols-3">
          <TabsTrigger value="bills">Bills</TabsTrigger>
          <TabsTrigger value="not-sent">Bills Not Sent</TabsTrigger>
          <TabsTrigger value="reminders">Renewal Reminders</TabsTrigger>
        </TabsList>

        <TabsContent value="bills" className="space-y-6">
      {/* Filters */}
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              placeholder="Search name, phone, member ID or bill number"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Search bills"
              className="pl-9"
            />
          </div>
          <div className="relative">
            <Filter className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <SelectNative
              value={filterProgram}
              onChange={(e) => setFilterProgram(e.target.value)}
              className="pl-9"
            >
              <option value="ALL">All Programs</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="BODYBUILDING">Bodybuilding</option>
              <option value="WEIGHT_LOSS">Weight Loss</option>
            </SelectNative>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Total bills", value: bills.length },
          { label: "Maintenance", value: bills.filter((b) => b.programType === "MAINTENANCE").length },
          { label: "Bodybuilding", value: bills.filter((b) => b.programType === "BODYBUILDING").length },
          { label: "Weight loss", value: bills.filter((b) => b.programType === "WEIGHT_LOSS").length },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card p-4">
            <p className="text-[13px] text-muted-foreground">{stat.label}</p>
            <p className="figure mt-1 text-[22px] font-semibold">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Bills Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {loading ? (
          <div className="p-12 text-center text-[13px] text-muted-foreground">Loading bills…</div>
        ) : filteredBills.length === 0 ? (
          <div className="p-12 text-center text-[13px] text-muted-foreground">
            {searchTerm || filterProgram !== "ALL" ? "No bills match your filters" : "No bills generated yet"}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border">
              <thead className="bg-muted/40">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                    Bill Number
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                    Member
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                    Program
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                    Month
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                    Amount
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                    Paid
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                    Due
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                    Validity
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                    Generated
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70 bg-card">
                {filteredBills.map((bill) => {
                  const m = billMember(bill);
                  const gen = billGeneratedBy(bill);
                  return (
                  <tr key={bill.id} className="transition-colors hover:bg-muted/40">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono text-xs font-medium text-foreground">
                        {bill.billNumber}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="text-sm font-semibold text-foreground">{m?.name}</div>
                      <div className="text-xs text-muted-foreground font-medium">{m?.phone}</div>
                      {m?.externalId && (
                        <div className="text-xs text-muted-foreground font-mono">{m.externalId}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold border ${getProgramBadge(
                          bill.programType
                        )}`}
                      >
                        {bill.programType.replace("_", " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="text-sm font-semibold text-foreground">{bill.month}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {bill.hideAmount ? (
                        <span className="text-sm text-muted-foreground italic">Hidden</span>
                      ) : (
                        <div className="figure text-[13px] font-semibold">
                          {formatCurrency(Number(bill.amount))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold border ${getStatusBadge(bill.status)}`}>
                        {bill.status?.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[13px] font-medium tabular-nums text-success">
                      {formatCurrency(Number(bill.paidAmount ?? 0))}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[13px] font-medium tabular-nums text-warning">
                      {formatCurrency(Number(bill.dueAmount ?? 0))}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="text-xs text-muted-foreground">
                        {formatDate(bill.validFrom)} - {formatDate(bill.validTo)}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="text-xs text-muted-foreground">{formatDate(bill.createdAt)}</div>
                      <div className="text-xs text-muted-foreground">{gen?.name}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm">
                      <div className="flex items-center gap-2">
                        <Button asChild variant="ghost" size="icon-sm" title="View bill">
                          <Link href={`/dashboard/bills/${bill.id}`}>
                            <Eye className="size-4" aria-hidden />
                            <span className="sr-only">View bill</span>
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => window.open(`/api/bills/${bill.id}/pdf`, "_blank")}
                          title="Download PDF"
                        >
                          <Download className="size-4" aria-hidden />
                          <span className="sr-only">Download PDF</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => window.open(`/dashboard/bills/${bill.id}/print`, "_blank")}
                          title="Print bill"
                        >
                          <FileText className="size-4" aria-hidden />
                          <span className="sr-only">Print bill</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </TabsContent>

        <TabsContent value="not-sent" className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="border-b border-border px-5 py-4">
              <h3 className="text-[15px] font-semibold tracking-tight">Payments without bill sent</h3>
              <p className="text-xs text-muted-foreground mt-0.5">All payments after Disha Karmakar (or cutoff). Enable {WHATSAPP_BUSINESS_LABEL} API in Settings → Notifications to send receipts.</p>
            </div>
            {paymentsLoading ? (
              <div className="p-12 text-center"><Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" /></div>
            ) : paymentsNotSent.length === 0 ? (
              <div className="p-12 text-center text-muted-foreground">No payments pending bill send</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-border">
                  <thead className="bg-muted/40">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">Date</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">Member</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">Amount</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">Type</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {paymentsNotSent.map((p) => (
                      <tr key={p.id} className="hover:bg-muted/50">
                        <td className="px-4 py-3 text-sm">{formatDate(p.receivedAt)}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold">{p.Member.name}</div>
                          <div className="text-xs text-muted-foreground">{p.Member.phone}</div>
                        </td>
                        <td className="px-4 py-3 font-semibold text-green-600">{formatCurrency(Number(p.amount))}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-800">
                            {p.packageDuration || "—"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <Button
                            type="button"
                            onClick={() => sendBill(p.id)}
                            disabled={isQueued(`send-bill:${p.id}`)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50"
                          >
                            {sendingBillId === p.id || isQueued(`send-bill:${p.id}`) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                            Send bill
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="reminders" className="space-y-4">
          <div className="bg-card rounded-2xl shadow-lg p-4 border border-border">
            <h3 className="font-semibold mb-3">Renewal reminder candidates</h3>
            <div className="flex flex-wrap gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Lookback (days)</label>
                <SelectNative
                  value={reminderLookback}
                  onChange={(e) => { setReminderLookback(e.target.value); setReminderFromDate(""); }}
                  className="px-3 py-2 border rounded-lg text-sm"
                >
                  <option value="30">30 days</option>
                  <option value="45">45 days</option>
                  <option value="60">60 days</option>
                  <option value="90">90 days</option>
                </SelectNative>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Or from date (custom)</label>
                <Input
                  type="date"
                  value={reminderFromDate}
                  onChange={(e) => { setReminderFromDate(e.target.value); setReminderLookback("30"); }}
                  className="px-3 py-2 border rounded-lg text-sm"
                />
              </div>
              <Button
                type="button"
                onClick={() => mutateReminderCandidates()}
                disabled={remindersLoading}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                {remindersLoading ? "Loading..." : "Refresh"}
              </Button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="bg-card rounded-2xl shadow-lg border border-border overflow-hidden">
              <div className="px-4 py-3 bg-amber-100 dark:bg-amber-900/30 border-b flex items-center justify-between">
                <h4 className="font-semibold">Due in 7 days ({dueIn7Days.length})</h4>
                <Button
                  type="button"
                  onClick={() => sendBulkReminders(dueIn7Days.map((m) => m.id))}
                  disabled={dueIn7Days.length === 0 || sendingReminders || isQueued("send-bulk-renewal-reminders")}
                  className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-medium hover:bg-amber-700 disabled:opacity-50"
                >
                  Send all
                </Button>
              </div>
              <div className="max-h-64 overflow-y-auto">
                {dueIn7Days.length === 0 ? (
                  <div className="p-4 text-sm text-muted-foreground">None</div>
                ) : (
                  <ul className="divide-y divide-border">
                    {dueIn7Days.map((m) => (
                      <li key={m.id} className="px-4 py-2 flex justify-between items-center">
                        <div>
                          <span className="font-medium">{m.name}</span>
                          <span className="text-xs text-muted-foreground block">{m.phone}</span>
                        </div>
                        <span className="text-xs">{m.nextRenewalDate ? formatDate(m.nextRenewalDate) : "—"}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="bg-card rounded-2xl shadow-lg border border-border overflow-hidden">
              <div className="px-4 py-3 bg-red-100 dark:bg-red-900/30 border-b flex items-center justify-between">
                <h4 className="font-semibold">Due in 3 days ({dueIn3Days.length})</h4>
                <Button
                  type="button"
                  onClick={() => sendBulkReminders(dueIn3Days.map((m) => m.id))}
                  disabled={dueIn3Days.length === 0 || sendingReminders || isQueued("send-bulk-renewal-reminders")}
                  className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-medium hover:bg-red-700 disabled:opacity-50"
                >
                  Send all
                </Button>
              </div>
              <div className="max-h-64 overflow-y-auto">
                {dueIn3Days.length === 0 ? (
                  <div className="p-4 text-sm text-muted-foreground">None</div>
                ) : (
                  <ul className="divide-y divide-border">
                    {dueIn3Days.map((m) => (
                      <li key={m.id} className="px-4 py-2 flex justify-between items-center">
                        <div>
                          <span className="font-medium">{m.name}</span>
                          <span className="text-xs text-muted-foreground block">{m.phone}</span>
                        </div>
                        <span className="text-xs">{m.nextRenewalDate ? formatDate(m.nextRenewalDate) : "—"}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            {WHATSAPP_SETUP_HINT}
          </p>
        </TabsContent>
      </Tabs>
    </div>
  );
}
