import * as React from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@shared/lib/utils";

/** A native <select> styled like Input: the OS picker on phones, one look across every form. */
const NativeSelect = React.forwardRef<
  HTMLSelectElement,
  React.ComponentProps<"select">
>(({ className, ...props }, ref) => (
  <div className="relative">
    <select
      className={cn(
        "h-11 w-full appearance-none rounded-md border border-input bg-background py-0 pl-3 pr-9 text-field ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-small",
        className,
      )}
      ref={ref}
      {...props}
    />
    {/* The same chevron as the Radix Select trigger, so both select kinds read as one control. */}
    <ChevronDown
      aria-hidden="true"
      className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50"
    />
  </div>
));
NativeSelect.displayName = "NativeSelect";

export { NativeSelect };
