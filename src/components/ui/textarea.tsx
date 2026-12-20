import * as React from "react"

import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-control bg-card px-3 py-2 text-base text-foreground shadow-control transition-[color,box-shadow] duration-120 outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:bg-surface-sub disabled:opacity-60 md:text-sm focus-visible:shadow-[0_0_0_1px_var(--ring),0_0_0_4px_color-mix(in_oklch,var(--ring)_24%,transparent)] aria-invalid:shadow-[0_0_0_1px_var(--destructive),0_0_0_4px_var(--destructive-tint)]",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
