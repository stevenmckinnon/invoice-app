"use client"

import * as React from "react"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"

import { cn } from "@/lib/utils"

function Switch({
  className,
  size = "default",
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        // The unchecked track is the control edge colour, only 1.5:1 on the
        // surface, so its outline is the meta colour (5.2:1) to hold 3:1
        "peer group/switch inline-flex shrink-0 items-center rounded-full border border-transparent transition-[background-color,box-shadow] duration-120 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:h-5 data-[size=default]:w-8.5 data-[size=sm]:h-3.5 data-[size=sm]:w-6 data-[checked]:bg-primary data-[unchecked]:bg-input data-[unchecked]:inset-ring data-[unchecked]:inset-ring-muted-foreground",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block rounded-full bg-tile shadow-raised ring-0 transition-transform duration-180 ease-out-soft motion-reduce:transition-none group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 data-[checked]:translate-x-[calc(100%-2px)] data-[unchecked]:translate-x-0.5 dark:data-[checked]:bg-primary-foreground dark:data-[unchecked]:bg-foreground"
        )}
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
