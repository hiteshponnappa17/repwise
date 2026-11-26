import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ErrorBoundary } from "@/components/error-boundary";
import { getDashboardContext } from "@/lib/dashboard-context";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const context = await getDashboardContext();

  if (!context) {
    redirect("/login");
  }

  return (
    <ErrorBoundary>
      <DashboardShell initialGyms={context.gyms} initialGymId={context.gymId}>
        {children}
      </DashboardShell>
    </ErrorBoundary>
  );
}
