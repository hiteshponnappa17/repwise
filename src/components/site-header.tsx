"use client"

import * as React from "react"
import { signOut } from "next-auth/react"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Button } from "@/components/ui/button"
import { LogOut, Moon, Sun } from "lucide-react"
import { GlobalUndoButton } from "@/components/global-undo-button"
import { useTheme } from "@/contexts/theme-context"
import { GymSelector, type GymOption } from "@/components/gym-selector"

export function SiteHeader({
  initialGyms = [],
  initialGymId = null,
}: {
  initialGyms?: GymOption[]
  initialGymId?: string | null
}) {
  const { theme, toggleTheme } = useTheme()

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center border-b border-border bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-[1440px] items-center gap-2 px-4 md:px-6">
        <SidebarTrigger className="-ml-1.5 text-muted-foreground hover:text-foreground" />
        <Separator orientation="vertical" className="mx-1 h-4" />
        <GymSelector initialGyms={initialGyms} initialGymId={initialGymId} />

        <div className="ml-auto flex items-center gap-1">
          <GlobalUndoButton />
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            className="text-muted-foreground hover:text-foreground"
          >
            {theme === "light" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => signOut({ callbackUrl: "/login" })}
            aria-label="Log out"
            title="Log out"
            className="text-muted-foreground hover:text-foreground"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  )
}
