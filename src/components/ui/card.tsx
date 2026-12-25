import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * A surface: the canvas's raised container, 14px radius, with a hairline
 * edge, a top highlight and a tight two-layer warm shadow (shadow-surface).
 *
 * Inside one surface, divide with hairlines rather than stacking cards:
 *
 *   <Card className="gap-0 py-0">
 *     <CardSection>...</CardSection>
 *     <CardSection>...</CardSection>   // a hairline above each one after the first
 *     <CardSection tone="sub">...</CardSection>  // a quieter band (totals, drafts)
 *   </Card>
 *
 * The same thing without the component: the `surface-section` utility.
 */
function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        // The edge is part of shadow-surface, in both themes, so no border
        "flex flex-col gap-6 rounded-surface bg-card py-6 text-card-foreground shadow-surface",
        className
      )}
      {...props}
    />
  )
}

/**
 * One section of a surface. Sections after the first get a hairline above;
 * `tone="sub"` is the quieter band for totals and footnotes. Put Card's
 * own `gap-0 py-0` on the parent so the hairlines meet the edges.
 */
function CardSection({
  className,
  tone = "default",
  ...props
}: React.ComponentProps<"div"> & { tone?: "default" | "sub" }) {
  return (
    <div
      data-slot="card-section"
      data-tone={tone}
      className={cn(
        "surface-section first:rounded-t-[inherit] last:rounded-b-[inherit]",
        tone === "sub" && "bg-surface-sub",
        className
      )}
      {...props}
    />
  )
}

export {
  Card,
  CardSection,
}
