import * as React from "react"

import { cn } from "@/lib/utils"

function SelectNative({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="select-native"
      className={cn(
        "flex h-9 w-full min-w-0 cursor-pointer rounded-lg border border-input bg-card px-3 py-1 text-base text-foreground shadow-xs transition-[border-color,box-shadow] outline-none md:text-sm",
        "hover:border-muted-foreground/40",
        "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        "aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20",
        className
      )}
      {...props}
    />
  )
}

export { SelectNative }
