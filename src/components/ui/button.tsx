import * as React from "react";

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Variants follow the design's four buttons: default (primary, the accent),
 * outline and secondary (the white control with an edge), ghost (quiet) and
 * destructive. Focus is a 2px accent ring offset from the canvas. Press
 * feedback is a half-pixel drop, owned here; the transition lists only the
 * properties that change, never `all`.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-control text-sm font-medium whitespace-nowrap transition-[color,background-color,box-shadow,translate,opacity] duration-120 ease-out-soft active:translate-y-px outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-45 disabled:active:translate-y-0 aria-invalid:ring-2 aria-invalid:ring-destructive/40 motion-reduce:transition-none motion-reduce:active:translate-y-0 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-button hover:bg-primary-hover active:bg-primary-press",
        destructive:
          "bg-destructive text-destructive-foreground shadow-[inset_0_1px_0_oklch(1_0_0/0.14),0_0_0_1px_var(--destructive-hover),0_1px_2px_rgb(60_40_20/0.15)] hover:bg-destructive-hover focus-visible:ring-destructive",
        outline:
          "bg-card text-foreground shadow-control hover:bg-hover",
        secondary:
          "bg-card text-foreground shadow-control hover:bg-hover",
        ghost:
          "text-foreground-2 hover:bg-foreground/5 hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-3.5 has-[>svg]:px-3",
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-11 px-4.5 text-[0.9375rem] has-[>svg]:px-4",
        icon: "size-9",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<typeof ButtonPrimitive> &
  VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
