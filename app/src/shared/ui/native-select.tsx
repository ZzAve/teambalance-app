import * as React from "react"
import { ChevronDown } from "lucide-react"

import { cn } from "@shared/lib/utils"

/**
 * A native <select> styled like Input: the OS picker on phones, one look across every form. The
 * browser arrow is replaced by the Radix Select chevron so both select kinds read as one control;
 * `className` sizes the wrapper, so the chevron follows a narrowed select.
 */
const NativeSelect = React.forwardRef<HTMLSelectElement, React.ComponentProps<"select">>(
  ({ className, ...props }, ref) => (
    <div className={cn("relative", className)}>
      <select
        className="h-11 w-full appearance-none rounded-md border border-input bg-background py-0 pl-3 pr-9 text-field ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-small"
        ref={ref}
        {...props}
      />
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50" />
    </div>
  )
)
NativeSelect.displayName = "NativeSelect"

export { NativeSelect }
