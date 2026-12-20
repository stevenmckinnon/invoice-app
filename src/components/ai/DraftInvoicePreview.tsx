"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { ArrowDown01Icon, LinkSquare01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";

import { MiniSchedule } from "@/components/invoice/InvoicePaper";
import { overtimeByDate } from "@/components/invoice/OvertimeCap";
import { InvoiceStatusBadge } from "@/components/InvoiceStatusBadge";
import { Money } from "@/components/Money";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useInvoice } from "@/hooks/use-invoices";
import { toStripDays } from "@/lib/day-strip";
import { deriveOvertimeHourlyRate, overtimeEntryCost } from "@/lib/overtime";
import { formatCurrency } from "@/lib/utils";

interface DraftInvoicePreviewProps {
  invoiceId: string;
  /** Refetch when the assistant stops writing — the draft has just changed */
  isGenerating: boolean;
  onNavigate?: () => void;
}

/**
 * Live view of the draft the assistant is building. Sits beside the
 * conversation so the invoice can be watched taking shape rather than
 * being opened in a separate editor to find out what happened.
 */
export const DraftInvoicePreview = ({
  invoiceId,
  isGenerating,
  onNavigate,
}: DraftInvoicePreviewProps) => {
  const queryClient = useQueryClient();
  const { data: invoice, isLoading, isError } = useInvoice(invoiceId);

  // Below lg the panel is height-capped and the rows scroll inside it. Rows
  // past the fold still count toward the total, so a clipped list made the
  // total look wrong. Count what's hidden and say so.
  const listRef = useRef<HTMLDivElement>(null);
  const [hiddenBelow, setHiddenBelow] = useState(0);
  const measureHidden = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const fold = list.scrollTop + list.clientHeight;
    const rows = list.querySelectorAll<HTMLElement>("[data-preview-row]");
    let count = 0;
    rows.forEach((row) => {
      // Half a row showing still reads as "there's more"; a row is hidden
      // once its midpoint is past the fold
      if (row.offsetTop + row.offsetHeight / 2 > fold) count++;
    });
    setHiddenBelow(count);
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    measureHidden();
    const observer = new ResizeObserver(measureHidden);
    observer.observe(list);
    return () => observer.disconnect();
  }, [measureHidden, invoice]);

  // Tool calls write straight to the DB, so the cached copy goes stale the
  // moment a turn finishes. Refetch on the generating -> idle edge.
  useEffect(() => {
    if (isGenerating) return;
    queryClient.invalidateQueries({ queryKey: ["invoice", invoiceId] });
    queryClient.invalidateQueries({ queryKey: ["invoices"] });
  }, [isGenerating, invoiceId, queryClient]);

  if (isLoading) {
    return (
      <div className="space-y-3 p-4">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  // The conversation outlives the invoice — a draft deleted from the invoices
  // page leaves this panel pointing at a 404, which must not spin forever
  if (isError || !invoice) {
    return (
      <p className="text-muted-foreground p-4 text-sm">
        This draft is no longer available. It may have been deleted.
      </p>
    );
  }

  const currency = invoice.currency;
  const overtimeHourlyRate = deriveOvertimeHourlyRate(invoice.items);
  const rows: Array<{ label: string; detail?: string; amount: number }> = [
    ...invoice.items
      .map((item) => ({
        label: item.description,
        detail:
          item.quantity > 1
            ? `${item.quantity} × ${formatCurrency(item.unitPrice, currency)}`
            : undefined,
        amount: item.cost,
      }))
      // Every invoice carries the same fixed set of line items, most of them
      // zero on any given job — empty rows bury the two that matter
      .filter((row) => row.amount !== 0),
    ...invoice.overtimeEntries.map((entry) => ({
      label: "Overtime",
      detail: `${entry.hours}h at ${entry.rateType}`,
      amount: overtimeEntryCost(entry, overtimeHourlyRate),
    })),
    ...invoice.customExpenseEntries.map((entry) => ({
      label: entry.description,
      amount: entry.cost,
    })),
  ];

  return (
    // flex-1 rather than h-full: both placements are flex columns, and only one
    // of them has a definite height (the lg aside). Against the max-height-only
    // wrapper used below lg, `height: 100%` resolves to auto and the total and
    // CTA get clipped instead of pinning.
    <div className="flex min-h-0 w-full flex-1 flex-col">
      <div className="flex shrink-0 items-start justify-between gap-3 px-4 pt-4 pb-3">
        <div className="min-w-0">
          <p className="text-heading truncate">
            {invoice.showName || "Draft invoice"}
          </p>
          <p className="text-muted-foreground text-label truncate">
            <span className="font-mono text-[0.75rem]">
              {invoice.invoiceNumber}
            </span>
            {invoice.clientName ? ` · ${invoice.clientName}` : ""}
          </p>
        </div>
        <InvoiceStatusBadge status={invoice.status} />
      </div>

      {/* The job's days at a glance, as on the paper: the draft taking shape
          as the assistant adds them */}
      {invoice.days.length > 0 && (
        <div className="shrink-0 px-4 pb-3">
          <MiniSchedule
            days={toStripDays(invoice.days)}
            overtime={overtimeByDate(invoice.overtimeEntries)}
          />
        </div>
      )}

      <div
        ref={listRef}
        onScroll={measureHidden}
        // offsetTop is measured against the nearest positioned ancestor
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain border-t"
      >
        {rows.length === 0 ? (
          <p className="text-muted-foreground p-4 text-sm">
            No line items yet.
          </p>
        ) : (
          <dl className="divide-y">
            {rows.map((row, i) => (
              <div
                key={`${row.label}-${i}`}
                data-preview-row
                className="flex items-baseline justify-between gap-3 px-4 py-2.5"
              >
                <div className="min-w-0">
                  <dt className="truncate text-sm font-medium">{row.label}</dt>
                  {row.detail && (
                    <dd className="text-muted-foreground text-caption tabular-nums">
                      {row.detail}
                    </dd>
                  )}
                </div>
                <dd className="shrink-0 text-sm">
                  <Money amount={row.amount} currency={currency} />
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <div className="shrink-0">
        {hiddenBelow > 0 && (
          <button
            type="button"
            onClick={() =>
              listRef.current?.scrollTo({
                top: listRef.current.scrollHeight,
                behavior: "smooth",
              })
            }
            className="text-muted-foreground hover:text-foreground text-caption flex w-full items-center justify-center gap-1 border-t py-2 font-medium transition-colors duration-120"
          >
            {hiddenBelow} more {hiddenBelow === 1 ? "item" : "items"}
            <HugeiconsIcon icon={ArrowDown01Icon} className="size-3" />
          </button>
        )}
        <div className="bg-surface-sub flex items-baseline justify-between border-t px-4 py-3">
          <span className="text-foreground-2 text-sm">Total</span>
          <Money
            amount={invoice.totalAmount}
            currency={currency}
            size="figure"
          />
        </div>
        <div className="bg-surface-sub px-4 pb-4">
          <Button
            variant="outline"
            className="w-full"
            nativeButton={false}
            render={
              <Link href={`/invoices/${invoiceId}/edit`} onClick={onNavigate}>
                <HugeiconsIcon icon={LinkSquare01Icon} />
                Open in editor
              </Link>
            }
          />
        </div>
      </div>
    </div>
  );
};
