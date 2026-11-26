"use client"

import { ChevronRight, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"

/** Quiet count chip for the rail; deliberately not the loud Badge used in content. */
function CountChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="ml-auto flex items-center gap-1 text-[11px] font-medium tabular-nums text-sidebar-foreground/55">
      {children}
    </span>
  )
}

export function NavMain({
  label,
  items,
}: {
  label: string
  items: {
    title: string
    url: string
    icon?: LucideIcon
    isActive?: boolean
    badge?: number
    badge2?: number | string
    badgeColor?: string
    items?: {
      title: string
      url: string
      isActive?: boolean
    }[]
  }[]
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const isNavUrlActive = (url: string) => {
    try {
      const target = new URL(url, "http://localhost")
      if (pathname !== target.pathname) return false
      const urlTab = target.searchParams.get("tab")
      if (!urlTab) return true
      const currentTab = searchParams.get("tab") ?? "users"
      return currentTab === urlTab
    } catch {
      return pathname === url
    }
  }

  // Check if any subitem is active to determine if parent should be open
  const shouldBeOpen = (item: (typeof items)[0]) => {
    if (item.isActive) return true
    if (item.url && isNavUrlActive(item.url)) return true
    return item.items?.some((subItem) => isNavUrlActive(subItem.url)) || false
  }

  return (
    <SidebarGroup className="py-1.5">
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu className="gap-0.5">
        {items.map((item) => (
          <Collapsible
            key={item.title}
            asChild
            defaultOpen={shouldBeOpen(item)}
            className="group/collapsible"
          >
            <SidebarMenuItem>
              {item.items?.length ? (
                <>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip={item.title}
                      className="cursor-pointer"
                      isActive={isNavUrlActive(item.url)}
                    >
                      {item.icon && <item.icon />}
                      <span>{item.title}</span>
                      <ChevronRight className="ml-auto size-3.5 shrink-0 text-sidebar-foreground/40 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {item.items?.map((subItem) => (
                        <SidebarMenuSubItem key={subItem.title}>
                          <SidebarMenuSubButton
                            asChild
                            className="cursor-pointer"
                            isActive={isNavUrlActive(subItem.url)}
                          >
                            <Link href={subItem.url}>
                              <span>{subItem.title}</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </>
              ) : (
                <SidebarMenuButton
                  asChild
                  tooltip={item.title}
                  className="cursor-pointer"
                  isActive={isNavUrlActive(item.url)}
                >
                  <Link href={item.url}>
                    {item.icon && <item.icon />}
                    <span>{item.title}</span>
                    {((item.badge !== undefined && item.badge > 0) || item.badge2) && (
                      <CountChip>
                        {item.badge !== undefined && item.badge > 0 && <span>{item.badge}</span>}
                        {item.badge2 ? (
                          <span className="rounded bg-sidebar-foreground/10 px-1 py-0.5 text-sidebar-foreground/70">
                            {item.badge2}
                          </span>
                        ) : null}
                      </CountChip>
                    )}
                  </Link>
                </SidebarMenuButton>
              )}
            </SidebarMenuItem>
          </Collapsible>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}
