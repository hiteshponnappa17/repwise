import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const variantStyles = {
  default: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-destructive/10 text-destructive",
} as const;

export function StatCard({
  title,
  value,
  icon: Icon,
  trend,
  trendLabel,
  hint,
  variant = "default",
  className,
}: {
  title: string;
  value: string;
  icon: LucideIcon;
  trend?: number;
  trendLabel?: string;
  hint?: string;
  variant?: "default" | "success" | "warning" | "danger";
  className?: string;
}) {
  return (
    <Card className={cn("min-w-0 shadow-xs", className)}>
      <CardContent className="flex min-w-0 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[13px] font-medium leading-tight text-muted-foreground">
            {title}
          </p>
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg",
              variantStyles[variant]
            )}
            aria-hidden
          >
            <Icon className="size-4" />
          </span>
        </div>
        <p className="figure break-words text-[26px] font-semibold text-foreground">
          {value}
        </p>
        {hint ? (
          <p className="text-xs leading-snug text-muted-foreground">{hint}</p>
        ) : null}
        {trend !== undefined && trendLabel ? (
          <p
            className={cn(
              "flex items-center gap-1 text-xs",
              trend >= 0 ? "text-success" : "text-destructive"
            )}
          >
            <span aria-hidden>{trend >= 0 ? "↑" : "↓"}</span>
            <span className="tabular-nums">{Math.abs(trend)}</span>
            <span className="text-muted-foreground">{trendLabel}</span>
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
