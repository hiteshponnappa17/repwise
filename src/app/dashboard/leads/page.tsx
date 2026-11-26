"use client";

import { useState } from "react";
import useSWR from "swr";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { SelectNative } from "@/components/ui/select-native";
import { Loader2, Plus, CalendarCheck, UserCheck, Target } from "lucide-react";
import Link from "next/link";

const fetcher = (url: string) => fetch(url).then((r) => {
  if (!r.ok) throw new Error("Failed");
  return r.json();
});

type LeadRow = {
  id: string;
  name: string;
  phone: string;
  source: string;
  status: string;
  notes: string | null;
  followUpAt: string | null;
  convertedMemberId: string | null;
  createdAt: string;
};

type BadgeVariant = "default" | "info" | "warning" | "success" | "secondary" | "destructive";

const STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  NEW: { label: "New", variant: "info" },
  CONTACTED: { label: "Contacted", variant: "warning" },
  TRIAL_SCHEDULED: { label: "Trial booked", variant: "default" },
  TRIAL_DONE: { label: "Trial done", variant: "info" },
  CONVERTED: { label: "Converted", variant: "success" },
  LOST: { label: "Lost", variant: "secondary" },
};

function sourceLabel(source: string) {
  return source
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default function LeadsPage() {
  const { data, isLoading, mutate } = useSWR<{ leads: LeadRow[] }>(
    "/api/leads",
    fetcher,
  );
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState("WEBSITE");
  const [saving, setSaving] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);

  const createLead = async () => {
    if (!name.trim() || phone.length < 10) return;
    setSaving(true);
    try {
      await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, source }),
      });
      setName("");
      setPhone("");
      await mutate();
    } finally {
      setSaving(false);
    }
  };

  const patchLead = async (
    id: string,
    body: Record<string, unknown>,
  ) => {
    setActingId(id);
    try {
      await fetch(`/api/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      await mutate();
    } finally {
      setActingId(null);
    }
  };

  const bookTrial = async (id: string) => {
    setActingId(id);
    try {
      await fetch(`/api/leads/${id}/book-trial`, { method: "POST" });
      await mutate();
    } finally {
      setActingId(null);
    }
  };

  const leads = data?.leads ?? [];
  const open = leads.filter((l) => !["CONVERTED", "LOST"].includes(l.status));

  return (
    <div className="page-stack">
      <DashboardPageHeader
        title="Leads"
        description="Enquiries captured at the desk, followed up and converted into members."
        meta={
          <span className="text-[13px] text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">{open.length}</span> open
            {leads.length > 0 && (
              <>
                {" · "}
                <span className="font-medium text-foreground tabular-nums">{leads.length}</span> total
              </>
            )}
          </span>
        }
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Add a lead</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="lead-name">Name</Label>
              <Input
                id="lead-name"
                placeholder="Full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lead-phone">Phone</Label>
              <Input
                id="lead-phone"
                placeholder="10-digit number"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lead-source">Source</Label>
              <SelectNative
                id="lead-source"
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                <option value="WEBSITE">Website</option>
                <option value="WHATSAPP">WhatsApp</option>
                <option value="WALK_IN">Walk-in</option>
                <option value="REFERRAL">Referral</option>
                <option value="INSTAGRAM">Instagram</option>
                <option value="PHONE_CALL">Phone</option>
                <option value="OTHER">Other</option>
              </SelectNative>
            </div>
            <Button
              onClick={createLead}
              disabled={saving || !name.trim() || phone.length < 10}
              className="w-full"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Plus className="size-4" aria-hidden />
              )}
              Add lead
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Website forms can post to <code className="font-mono text-[11px]">/api/leads/inbound</code>{" "}
            with gymId, name and phone.
          </p>
        </CardContent>
      </Card>

      <Card className="py-0">
        <CardHeader className="flex-row items-center justify-between py-5">
          <CardTitle>Pipeline</CardTitle>
          {isLoading && (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              Loading
            </span>
          )}
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {!isLoading && leads.length === 0 ? (
            <div className="px-5 pb-10 pt-2 text-center">
              <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-muted">
                <Target className="size-5 text-muted-foreground" aria-hidden />
              </span>
              <p className="mt-3 text-[15px] font-semibold">No leads yet</p>
              <p className="mx-auto mt-1 max-w-sm text-[13px] text-muted-foreground">
                Add the first enquiry above, then move it through a trial to a membership.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {leads.map((lead) => {
                const status = STATUS[lead.status] ?? {
                  label: lead.status,
                  variant: "secondary" as BadgeVariant,
                };
                return (
                  <li
                    key={lead.id}
                    className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-medium">{lead.name}</span>
                        <Badge variant={status.variant}>{status.label}</Badge>
                        <span className="text-xs text-muted-foreground">
                          {sourceLabel(lead.source)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{lead.phone}</p>
                      {lead.followUpAt && (
                        <p className="mt-1 text-xs text-warning">
                          Follow up {new Date(lead.followUpAt).toLocaleString()}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 sm:shrink-0">
                      {lead.status === "NEW" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={actingId === lead.id}
                          onClick={() => patchLead(lead.id, { status: "CONTACTED" })}
                        >
                          Mark contacted
                        </Button>
                      )}
                      {!["TRIAL_SCHEDULED", "CONVERTED"].includes(lead.status) && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={actingId === lead.id}
                          onClick={() => bookTrial(lead.id)}
                        >
                          {actingId === lead.id ? (
                            <Loader2 className="size-3.5 animate-spin" aria-hidden />
                          ) : (
                            <>
                              <CalendarCheck className="size-3.5" aria-hidden />
                              Book trial
                            </>
                          )}
                        </Button>
                      )}
                      {!["CONVERTED", "LOST"].includes(lead.status) && !lead.convertedMemberId && (
                        <Button asChild size="sm">
                          <Link
                            href={`/dashboard/members/new?leadId=${lead.id}&name=${encodeURIComponent(lead.name)}&phone=${encodeURIComponent(lead.phone)}`}
                          >
                            <UserCheck className="size-3.5" aria-hidden />
                            Convert
                          </Link>
                        </Button>
                      )}
                      {lead.convertedMemberId && (
                        <Button asChild size="sm" variant="ghost">
                          <Link href={`/dashboard/members/${lead.convertedMemberId}`}>
                            <UserCheck className="size-3.5" aria-hidden />
                            Member
                          </Link>
                        </Button>
                      )}
                      {!["CONVERTED", "LOST"].includes(lead.status) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-muted-foreground"
                          disabled={actingId === lead.id}
                          onClick={() =>
                            patchLead(lead.id, {
                              status: "LOST",
                              lostReason: "Not interested",
                            })
                          }
                        >
                          Lost
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
