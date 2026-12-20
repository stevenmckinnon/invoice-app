import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

interface PageHeaderProps {
  /** ReactNode rather than string so callers can wrap client-clock-dependent
      text (the dashboard greeting) in suppressHydrationWarning */
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Where the back button points; omit for top-level pages */
  backHref?: string;
  /** Right-aligned slot for page-level actions */
  actions?: React.ReactNode;
}

/**
 * Standard header for all logged-in pages: consistent typography, optional
 * back navigation, and a right-aligned actions slot.
 */
export const PageHeader = ({
  title,
  subtitle,
  backHref,
  actions,
}: PageHeaderProps) => (
  <div className="flex flex-col justify-between gap-4 md:min-h-16 md:flex-row md:items-end">
    <div className="flex min-w-0 items-center gap-3">
      {backHref && (
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={
            <Link href={backHref} transitionTypes={["back"]} aria-label="Go back">
              <HugeiconsIcon icon={ArrowLeft01Icon} className="h-4 w-4" />
              <span className="hidden md:block">Back</span>
            </Link>
          }
        />
      )}
      <div className="min-w-0">
        <h1 className="text-title text-balance">{title}</h1>
        {subtitle && (
          <p className="text-foreground-2 mt-1 text-sm">
            {subtitle}
          </p>
        )}
      </div>
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    )}
  </div>
);
