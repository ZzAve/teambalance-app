import * as React from "react"

import { cn } from "@shared/lib/utils"

/** A native <select> styled like Input: the OS picker on phones, one look across every form. */
const NativeSelect = React.forwardRef<HTMLSelectElement, React.ComponentProps<"select">>(
  ({ className, ...props }, ref) => (
    <select
      className={cn(
        "h-11 w-full rounded-md border border-input bg-background px-3 text-field ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-small",
        className
      )}
      ref={ref}
      {...props}
    />
  )
)
NativeSelect.displayName = "NativeSelect"

export { NativeSelect }
