"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { Download, FileSpreadsheet, Loader2, RefreshCw, Search } from "lucide-react";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { CheckboxInput } from "@/components/ui/checkbox-input";
import { SelectNative } from "@/components/ui/select-native";
import { formatDate } from "@/lib/utils";
import { swrFetcher } from "@/lib/swr/fetcher";
import { BusinessExportPanel } from "@/components/dashboard/export/business-export-panel";

type MemberRow = {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  status: string;
  joinDate: string;
};

export default function ExportDataPage() {
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [appliedSearch, status, from, to]);

  const params = new URLSearchParams();
  if (appliedSearch) params.append("search", appliedSearch);
  if (status) params.append("status", status);
  params.append("page", String(page));
  params.append("limit", "25");

  const { data, isLoading, mutate } = useSWR<any>(
    `/api/members?${params.toString()}&includeStats=false`,
    swrFetcher,
    { revalidateOnFocus: false, keepPreviousData: true },
  );

  const members: MemberRow[] = useMemo(
    () =>
      Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data?.members)
          ? data.members
          : [],
    [data],
  );
  const pagination = data?.pagination ?? { page, pages: 1, total: 0 };

  const pageIds = useMemo(() => members.map((m) => m.id), [members]);
  const allOnPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  const toggleAllOnPage = () => {
    setSelected((current) => {
      const next = new Set(current);
      if (allOnPageSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleOne = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const buildUrl = (ids?: string[]) => {
    const query = new URLSearchParams();
    if (appliedSearch) query.append("search", appliedSearch);
    if (status) query.append("status", status);
    if (from) query.append("from", from);
    if (to) query.append("to", to);
    if (ids && ids.length > 0) query.append("ids", ids.join(","));
    return `/api/export/members?${query.toString()}`;
  };

  const download = async (ids?: string[]) => {
    setDownloading(true);
    try {
      const res = await fetch(buildUrl(ids));
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload.error ?? "Export failed");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `repwise-members-${new Date().toISOString().slice(0, 10)}.xlsx`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Export failed");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="page-stack">
      <DashboardPageHeader
        title="Export data"
        description="Download members, payments, expenses, renewals, leads and trainers as Excel workbooks."
        actions={
          <Button variant="outline" onClick={() => mutate()}>
            <RefreshCw className="size-4" aria-hidden />
            Refresh list
          </Button>
        }
      />

      <BusinessExportPanel />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="size-4 text-muted-foreground" aria-hidden />
            Filters
          </CardTitle>
          <CardDescription>
            Data is generated live from the database at download time: member details,
            membership status, payments and outstanding balances.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="md:col-span-2">
              <Label htmlFor="export-search">Search</Label>
              <div className="mt-1 flex gap-2">
                <Input
                  id="export-search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") setAppliedSearch(search);
                  }}
                  placeholder="Name, phone or email"
                />
                <Button variant="outline" onClick={() => setAppliedSearch(search)}>
                  <Search className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div>
              <Label htmlFor="export-status">Status</Label>
              <SelectNative
                id="export-status"
                className="mt-1"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">All active records</option>
                <option value="ACTIVE">Active</option>
                <option value="EXPIRED">Expired</option>
                <option value="ARCHIVED">Archived</option>
              </SelectNative>
            </div>
            <div>
              <Label>Registration range</Label>
              <div className="mt-1 flex gap-2">
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => download()} disabled={downloading}>
              {downloading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              Download all matching
            </Button>
            <Button
              variant="outline"
              onClick={() => download(Array.from(selected))}
              disabled={downloading || selected.size === 0}
            >
              <Download className="mr-2 h-4 w-4" />
              Download selected ({selected.size})
            </Button>
            {selected.size > 0 ? (
              <Button variant="ghost" onClick={() => setSelected(new Set())}>
                Clear selection
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>
            {pagination.total ?? 0} matching records. Select members to export only those
            rows.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex h-24 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : members.length === 0 ? (
            <p className="text-sm text-muted-foreground">No members match these filters.</p>
          ) : (
            <>
              <div className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
                <CheckboxInput checked={allOnPageSelected} onChange={toggleAllOnPage} />
                <span>Select this page</span>
              </div>
              <ul className="divide-y rounded-lg border">
                {members.map((member) => (
                  <li
                    key={member.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
                  >
                    <label className="flex min-w-0 flex-1 items-center gap-3">
                      <CheckboxInput
                        checked={selected.has(member.id)}
                        onChange={() => toggleOne(member.id)}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {member.name}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {member.id} · {member.phone}
                          {member.email ? ` · ${member.email}` : ""}
                        </span>
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <Badge variant={member.status === "ACTIVE" ? "default" : "secondary"}>
                        {member.status}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        Joined {formatDate(member.joinDate)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex items-center justify-between">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {pagination.page ?? page} of {Math.max(1, pagination.pages ?? 1)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= (pagination.pages ?? 1)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
