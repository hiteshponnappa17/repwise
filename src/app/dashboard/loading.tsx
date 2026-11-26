import { Skeleton } from "@/components/ui/skeleton";

/**
 * Instant navigation feedback for every dashboard route.
 *
 * One boundary sits above all modules, so its fallback has to fit all of them: the previous
 * version mirrored the dashboard (six KPI cards plus a chart), which flashed the wrong page
 * and a large layout shift whenever someone opened Members, Payments or Settings. This keeps
 * the same page frame every module uses — title, toolbar, then rows — so the swap is quiet.
 * Modules that want a closer shape can add their own `loading.tsx` beside their page.
 */
export default function DashboardLoading() {
  return (
    <div className="page-stack">
      <span className="sr-only" role="status">
        Loading…
      </span>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-7 w-52" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-8 w-24 rounded-md" />
          <Skeleton className="h-8 w-24 rounded-md" />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-56 rounded-md" />
        <Skeleton className="h-9 w-32 rounded-md" />
        <Skeleton className="h-9 w-32 rounded-md" />
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center gap-4 border-b border-border px-4 py-3">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="ml-auto h-3.5 w-20" />
          <Skeleton className="h-3.5 w-20" />
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 8 }).map((_, row) => (
            <div key={row} className="flex items-center gap-4 px-4 py-3.5">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-40 max-w-[40%]" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="hidden h-5 w-16 rounded-md sm:block" />
              <Skeleton className="hidden h-3.5 w-20 md:block" />
              <Skeleton className="h-3.5 w-16" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
