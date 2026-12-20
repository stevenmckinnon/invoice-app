"use client";

import { Download01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatFy, taxYearsOf } from "@/lib/tax-year";

/**
 * Downloads a tax year's invoices as a CSV for an accountant. The years are
 * the ones with invoices in them, plus the current one, as on the dashboard.
 */
export const ExportMenu = ({
  invoiceDates,
  compact = false,
  className,
}: {
  invoiceDates: Array<Date | string>;
  /** Below md the word is kept for screen readers only: an icon button */
  compact?: boolean;
  className?: string;
}) => {
  // By each invoice's calendar day, as the export's UTC bounds count them
  const years = taxYearsOf(invoiceDates);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" className={className} />}
      >
        <HugeiconsIcon icon={Download01Icon} />
        <span className={compact ? "max-md:sr-only" : undefined}>Export</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Download as CSV</DropdownMenuLabel>
          {years.map((year) => (
            <DropdownMenuItem
              key={year}
              render={
                <a
                  href={`/api/invoices/export?year=${year}`}
                  download
                  className="cursor-pointer"
                />
              }
            >
              Tax year {formatFy(year)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <p className="text-muted-foreground px-2 py-1.5 text-xs">
          Sent, paid and overdue invoices dated 6 April to 5 April. Drafts are
          left out.
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
