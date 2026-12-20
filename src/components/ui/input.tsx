import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        // No border: the edge is shadow-control, so focus can replace it
        // without the box moving. 16px on phones (iOS zooms below that), and 44px
        // tall there so it is easy to tap
        "h-11 md:h-9.5 w-full min-w-0 rounded-control bg-card px-3 py-1 text-base text-foreground shadow-control transition-[color,box-shadow] duration-120 outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-surface-sub disabled:opacity-60 md:text-sm",
        "focus-visible:shadow-[0_0_0_1px_var(--ring),0_0_0_4px_color-mix(in_oklch,var(--ring)_24%,transparent)]",
        "aria-invalid:shadow-[0_0_0_1px_var(--destructive),0_0_0_4px_var(--destructive-tint)]",
        className
      )}
      {...props}
    />
  )
}

export { Input }
