"use client"

import * as React from "react"

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { MinusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/lib/utils"

/**
 * Base UI marks state with data-checked / data-unchecked / data-indeterminate,
 * not Radix's data-state — styling against data-state silently never applies.
 */
function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer bg-card shadow-[0_0_0_1px_var(--muted-foreground)] relative flex size-4 shrink-0 items-center justify-center rounded-[5px] transition-[color,background-color,box-shadow] duration-120 outline-none",
        // A 16px box is too small a target, so the hit area extends past it
        "after:absolute after:-inset-2.5 after:content-['']",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "data-[checked]:bg-primary data-[checked]:shadow-button data-[checked]:text-primary-foreground",
        "data-[indeterminate]:bg-primary data-[indeterminate]:shadow-button data-[indeterminate]:text-primary-foreground",
        "aria-invalid:shadow-[0_0_0_1px_var(--destructive)] disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="flex items-center justify-center"
        render={(indicatorProps, state) => (
          <span {...indicatorProps}>
            <HugeiconsIcon
              icon={state.indeterminate ? MinusSignIcon : Tick02Icon}
              strokeWidth={2.5}
              className="size-3"
            />
          </span>
        )}
      />
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
