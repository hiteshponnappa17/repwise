"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { Plus, Search, RefreshCw, AlertCircle, Users, X } from "lucide-react";
import { Pagination } from "@/components/ui/pagination";
import { MemberCardSkeleton, MemberTableSkeleton } from "@/components/ui/loading-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SelectNative } from "@/components/ui/select-native";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { triggerMemberUpdate } from "@/lib/sidebar-events";

import { formatDate, formatCurrency, getDaysUntil } from "@/lib/utils";

// Use Next.js API routes (which use NextAuth)
const API_URL = '/api';

// Fetcher - bypass cache so new admissions from Payments show immediately
const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  
  if (!response.ok) {
    throw new Error(data.error || 'Failed to fetch');
  }
  
  return data;
};

interface Member {
  id: string;
  name: string;
  phone: string;
  status: string;
  joinDate: string;
  Membership: Array<{
    id: string;
    endDate: string;
    amount: string;
    Plan: {
      name: string;
    };
  }>;
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export default function MembersPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [expiryFilter, setExpiryFilter] = useState("");
  const [sortBy, setSortBy] = useState("joinDate_desc");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });

  // Reset to page 1 when search, filter, or sort changes
  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, expiryFilter, sortBy]);

  const params = new URLSearchParams();
  if (search) params.append("search", search);
  if (statusFilter) params.append("status", statusFilter);
  if (expiryFilter) params.append("expiryFilter", expiryFilter);
  if (sortBy) params.append("sortBy", sortBy);
  params.append("page", page.toString());
  params.append("limit", limit.toString());
  
  // Use backend API
  const membersUrl = `${API_URL}/members?${params}`;

  // Cached-first. Revisiting this module inside the dedupe window renders the rows with no
  // request at all (it used to refetch on every mount, including coming back from a member
  // page). Past that window the cached rows paint immediately and SWR revalidates in the
  // background. Admissions and edits still invalidate this key through globalMutate/events.
  const { data, isLoading, error, mutate: fetchMembers } = useSWR(membersUrl, fetcher, {
    shouldRetryOnError: false,
    revalidateOnFocus: false,
    dedupingInterval: 15000,
    keepPreviousData: true,
  });

  useEffect(() => {
    if (data) {
      if (data.success) {
        // Backend API format: { success: true, data: [...], pagination: {...} }
        setMembers(data.data || []);
        if (data.pagination) {
          setPagination({
            page: data.pagination.page,
            limit: data.pagination.limit,
            total: data.pagination.total,
            totalPages: data.pagination.pages,
          });
        }
      } else {
        // Old format fallback
        setMembers(data.members || data);
        if (data.pagination) setPagination(data.pagination);
      }
    }
  }, [data]);

  const getStatusVariant = (
    status: string
  ): "success" | "destructive" | "secondary" => {
    if (status === "ACTIVE") return "success";
    if (status === "EXPIRED") return "destructive";
    return "secondary";
  };

  const getExpiryStatus = (endDate: string) => {
    const days = getDaysUntil(endDate);
    if (days < 0) return { text: "Expired", color: "text-destructive" };
    if (days === 0) return { text: "Today", color: "text-warning" };
    if (days <= 7) return { text: `${days}d left`, color: "text-warning" };
    return { text: formatDate(endDate), color: "text-muted-foreground" };
  };

  const hasFilters = search !== "" || expiryFilter !== "" || statusFilter !== "ACTIVE";

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("ACTIVE");
    setExpiryFilter("");
    setSortBy("joinDate_desc");
  };

  if (error) {
    return (
      <div className="page-stack">
        <DashboardPageHeader
          title="Members"
          description="Manage your gym members and their memberships"
        />
        <Card>
          <CardContent className="py-10 text-center">
            <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-destructive/10">
              <AlertCircle className="size-5 text-destructive" aria-hidden />
            </span>
            <h2 className="mt-3 text-[15px] font-semibold">Could not load members</h2>
            <p className="mx-auto mt-1 max-w-sm text-[13px] text-muted-foreground">
              {error?.message || "An error occurred while fetching members"}
            </p>
            <Button onClick={() => fetchMembers()} className="mt-4">
              <RefreshCw className="size-4" aria-hidden />
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <DashboardPageHeader
        title="Members"
        description="Everyone registered at the gym, with their plan and expiry."
        meta={
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
            <span className="tabular-nums font-medium text-foreground">
              {pagination.total}
            </span>
            <span>{pagination.total === 1 ? "member" : "members"}</span>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs transition-colors hover:bg-muted"
              >
                Clear filters
                <X className="size-3" aria-hidden />
              </button>
            )}
          </div>
        }
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => fetchMembers()}
              disabled={isLoading}
              aria-label="Refresh members"
            >
              <RefreshCw className={isLoading ? "size-4 animate-spin" : "size-4"} aria-hidden />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button asChild>
              <Link href="/dashboard/members/new">
                <Plus className="size-4" aria-hidden />
                Add member
              </Link>
            </Button>
          </>
        }
      />

      {/* Filters */}
      <Card className="py-4">
        <CardContent className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative w-full lg:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              placeholder="Search name, phone or member ID"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
              aria-label="Search members"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:ml-auto lg:w-auto lg:grid-cols-3">
            <SelectNative
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="sm:w-32"
            >
              <option value="">All status</option>
              <option value="ACTIVE">Active</option>
              <option value="EXPIRED">Expired</option>
            </SelectNative>

            <SelectNative
              value={expiryFilter}
              onChange={(e) => setExpiryFilter(e.target.value)}
              aria-label="Filter by membership expiry"
              className="sm:w-44"
            >
              <option value="">All expiry</option>
              <optgroup label="Expired (past)">
                <option value="expired_7">Expired in last 7 days</option>
                <option value="expired_30">Expired in last 30 days</option>
              </optgroup>
              <optgroup label="About to expire (future)">
                <option value="expires_7">Expires in next 7 days</option>
                <option value="expires_30">Expires in next 30 days</option>
              </optgroup>
            </SelectNative>

            <SelectNative
              id="sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort members"
              className="sm:w-36"
            >
              <option value="joinDate_desc">Newest first</option>
              <option value="joinDate_asc">Oldest first</option>
              <option value="name_asc">Name A–Z</option>
              <option value="name_desc">Name Z–A</option>
            </SelectNative>
          </div>
        </CardContent>
      </Card>

      {/* Members Table / Cards */}
      <Card className="overflow-hidden py-0">
        {isLoading && members.length === 0 ? (
          <>
            <div className="hidden md:block">
              <MemberTableSkeleton />
            </div>
            <div className="block space-y-4 p-4 md:hidden">
              {[1, 2, 3, 4, 5].map((i) => (
                <MemberCardSkeleton key={i} />
              ))}
            </div>
          </>
        ) : members.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-muted">
              <Users className="size-5 text-muted-foreground" aria-hidden />
            </span>
            <h2 className="mt-3 text-[15px] font-semibold">
              {hasFilters ? "No members match these filters" : "No members yet"}
            </h2>
            <p className="mx-auto mt-1 max-w-sm text-[13px] text-muted-foreground">
              {hasFilters
                ? "Try a different search term or clear the filters to see everyone."
                : "Add the first member to start tracking memberships, payments and renewals."}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {hasFilters && (
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              )}
              <Button asChild>
                <Link href="/dashboard/members/new">
                  <Plus className="size-4" aria-hidden />
                  Add member
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile: Card layout */}
            <div className="divide-y divide-border md:hidden">
              {members.map((member) => {
                const currentMembership = member.Membership?.[0];
                const expiryStatus = currentMembership
                  ? getExpiryStatus(currentMembership.endDate)
                  : null;
                return (
                  <Link
                    key={member.id}
                    href={`/dashboard/members/${member.id}`}
                    className="flex items-start justify-between gap-3 p-4 transition-colors hover:bg-muted/40 active:bg-muted"
                  >
                    <span className="flex min-w-0 flex-1 gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">
                        {initials(member.name)}
                      </span>
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[13px] font-medium">
                            {member.name}
                          </span>
                          <Badge
                            variant={getStatusVariant(member.status)}
                            className="shrink-0"
                          >
                            {member.status === "ACTIVE" ? "Active" : "Expired"}
                          </Badge>
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {member.phone}
                          {currentMembership && ` · ${currentMembership.Plan.name}`}
                        </span>
                        {expiryStatus && (
                          <span className={`mt-0.5 block text-xs ${expiryStatus.color}`}>
                            {expiryStatus.text}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-primary">View</span>
                  </Link>
                );
              })}
            </div>

            {/* Desktop: Table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Member</TableHead>
                    <TableHead>Member ID</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Expiry</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((member) => {
                    const currentMembership = member.Membership?.[0];
                    const expiryStatus = currentMembership
                      ? getExpiryStatus(currentMembership.endDate)
                      : null;

                    return (
                      <TableRow key={member.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">
                              {initials(member.name)}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-medium">
                                {member.name}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                Joined {formatDate(member.joinDate)}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {member.id}
                          </span>
                        </TableCell>
                        <TableCell className="text-[13px]">{member.phone}</TableCell>
                        <TableCell>
                          {currentMembership ? (
                            <div>
                              <div className="text-[13px]">{currentMembership.Plan.name}</div>
                              <div className="text-xs text-muted-foreground tabular-nums">
                                {formatCurrency(currentMembership.amount)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[13px] text-muted-foreground">
                              No active plan
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {expiryStatus ? (
                            <span className={`text-[13px] ${expiryStatus.color}`}>
                              {expiryStatus.text}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={getStatusVariant(member.status)}>
                            {member.status === "ACTIVE" ? "Active" : "Expired"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/dashboard/members/${member.id}`}>View</Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </Card>

      {/* Pagination */}
      {!isLoading && pagination.total > 0 && (
        <Pagination
          currentPage={page}
          totalPages={pagination.totalPages}
          onPageChange={setPage}
          totalItems={pagination.total}
          itemsPerPage={pagination.limit}
          className="px-1"
        />
      )}
    </div>
  );
}
