"use client"

import * as React from "react"
import {
  LayoutDashboard,
  Users,
  CreditCard,
  Calendar,
  Settings,
  Receipt,
  FileText,
  BarChart3,
  Target,
  Download,
  UserRound,
} from "lucide-react"
import Link from "next/link"
import { useSession } from "next-auth/react"

import { APP_NAME, APP_TAGLINE } from "@/lib/site-config"
import { NavMain } from "@/components/nav-main"
import { NavUser } from "@/components/nav-user"

import { useSidebarCounts } from "@/hooks/use-sidebar-counts"
import { useAssumeEmployeeView } from "@/hooks/use-assume-employee-view"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

/**
 * Five fixed groups: Overview, Membership management, Financial management,
 * Reports, System. Anything that is not core gym operations (attendance,
 * workouts, challenges, tasks, employees, supplements, marketplace, classes)
 * has no entry point here — those modules were removed from the app.
 */
export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { data: session } = useSession()
  const isAdmin = session?.user?.role === "ADMIN"
  const assumeEmployee = useAssumeEmployeeView()
  const staffView = assumeEmployee && isAdmin
  const counts = useSidebarCounts()

  const navGroups = staffView
    ? [
        {
          label: "Membership management",
          items: [
            { title: "Members", url: "/dashboard/members", icon: Users },
            { title: "Renewals", url: "/dashboard/renewals", icon: Calendar },
          ],
        },
        {
          label: "Financial management",
          items: [
            { title: "Payments", url: "/dashboard/payments", icon: CreditCard },
            { title: "Bills & receipts", url: "/dashboard/bills", icon: FileText },
          ],
        },
      ]
    : [
        {
          label: "Overview",
          items: [{ title: "Dashboard", url: "/dashboard", icon: LayoutDashboard }],
        },
        {
          label: "Membership management",
          items: [
            {
              title: "Members",
              url: "/dashboard/members",
              icon: Users,
              badge: counts.members.count,
              badge2: counts.members.activeMembers,
            },
            { title: "Trainers", url: "/dashboard/trainers", icon: UserRound },
            { title: "Leads", url: "/dashboard/leads", icon: Target },
            {
              title: "Renewals",
              url: "/dashboard/renewals",
              icon: Calendar,
              badge: counts.renewals,
            },
          ],
        },
        {
          label: "Financial management",
          items: [
            {
              title: "Payments",
              url: "/dashboard/payments",
              icon: CreditCard,
              badge: counts.payments.count,
              badge2:
                counts.payments.totalAmount > 0
                  ? `₹${Math.round(counts.payments.totalAmount / 1000)}k`
                  : undefined,
            },
            { title: "Expenses", url: "/dashboard/expenses", icon: Receipt },
            { title: "Bills & receipts", url: "/dashboard/bills", icon: FileText },
          ],
        },
        {
          label: "Reports",
          items: [
            { title: "Analytics", url: "/dashboard/analytics", icon: BarChart3 },
            { title: "Export data", url: "/dashboard/export", icon: Download },
          ],
        },
        ...(isAdmin
          ? [
              {
                label: "System",
                items: [
                  {
                    title: "Settings",
                    url: "/dashboard/settings",
                    icon: Settings,
                    items: [
                      { title: "Gym profile", url: "/dashboard/settings?tab=gym" },
                      { title: "Plans & fees", url: "/dashboard/settings?tab=plans" },
                      { title: "Receipts", url: "/dashboard/settings?tab=receipts" },
                      { title: "Team & access", url: "/dashboard/settings?tab=users" },
                      { title: "Backups", url: "/dashboard/settings?tab=backups" },
                      { title: "Action logs", url: "/dashboard/settings?tab=logs" },
                    ],
                  },
                ],
              },
            ]
          : []),
      ]

  const user = {
    name: session?.user?.name || "User",
    email: (session?.user as any)?.contactNumber || "",
    avatar: "",
  }

  return (
    <Sidebar {...props} className="border-r border-sidebar-border">
      <SidebarHeader className="pt-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild className="hover:bg-transparent">
              <Link href="/dashboard">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-sidebar-primary text-sidebar-primary-foreground shadow-xs">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden
                    className="size-5"
                  >
                    <path
                      d="M4 9.5 9.5 4l10.5 10.5L14.5 20 4 9.5Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <path
                      d="m8.5 12.5 3 3M12 9l3 3"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <span className="grid flex-1 text-left leading-tight">
                  <span className="truncate text-[15px] font-semibold tracking-tight text-sidebar-foreground">
                    {APP_NAME}
                  </span>
                  <span className="truncate text-[11px] text-sidebar-foreground/50">
                    {APP_TAGLINE}
                  </span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="gap-0 pt-2">
        {navGroups.map((group) => (
          <NavMain key={group.label} label={group.label} items={group.items} />
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border/70 py-3">
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  )
}
