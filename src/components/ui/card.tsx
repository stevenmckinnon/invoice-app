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

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start gap-2 px-6 has-data-[slot=card-action]:grid-cols-[1fr_auto] [.border-b]:pb-6",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn("text-heading", className)}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-6", className)}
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

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex items-center px-6 [.border-t]:pt-6", className)}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
  CardSection,
}
