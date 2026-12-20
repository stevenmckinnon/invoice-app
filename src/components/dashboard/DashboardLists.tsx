import { Add01Icon, FileAttachmentIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { EmptyState } from "@/components/EmptyState";
import { DayMarks } from "@/components/invoice/DayMarks";
import { InvoiceStatusBadge } from "@/components/InvoiceStatusBadge";
import { Money } from "@/components/Money";
import { Button } from "@/components/ui/button";
import type { Invoice } from "@/hooks/use-invoices";
import { toStripDays } from "@/lib/day-strip";
import { cn, formatDate } from "@/lib/utils";

const ROW_LINK =
  "outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:rounded-control focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset";

/**
 * The latest invoices, each in its own currency. A table from md up; a
 * compact row per invoice below, where seven columns would push the status
 * and amount off the screen. A void invoice stays on the list, struck
 * through, as it stays on record.
 */
export const RecentInvoices = ({ invoices }: { invoices: Invoice[] }) => (
  <>
    <div className="mb-3 flex items-center gap-4">
      <h2 className="text-heading">Recent invoices</h2>
      <Link
        href="/invoices"
        transitionTypes={["forward"]}
        className="text-label text-primary focus-visible:ring-ring ml-auto rounded-[4px] font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
      >
        All invoices
      </Link>
    </div>
    {invoices.length === 0 ? (
      <EmptyState
        icon={FileAttachmentIcon}
        title="No invoices yet"
        description="Get started by creating your first invoice."
        action={
          <Button
            nativeButton={false}
            render={
              <Link href="/invoices/new">
                <HugeiconsIcon icon={Add01Icon} />
                New invoice
              </Link>
            }
          />
        }
      />
    ) : (
      <>
        <table className="hidden w-full border-collapse md:table">
          <caption className="sr-only">Recent invoices</caption>
          <thead>
            <tr className="text-caption text-muted-foreground text-left font-medium">
              <th className="pr-3 pb-2.5 font-medium">Invoice</th>
              <th className="px-3 pb-2.5 font-medium">Job</th>
              <th className="px-3 pb-2.5 font-medium max-xl:hidden">Days</th>
              <th className="px-3 pb-2.5 font-medium">Date</th>
              <th className="px-3 pb-2.5 font-medium">Status</th>
              <th className="pb-2.5 pl-3 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => {
              const isVoid = inv.status === "void";
              return (
                <tr
                  key={inv.id}
                  className="border-border hover:bg-hover relative h-12 border-t transition-colors"
                >
                  <td
                    className={cn(
                      "pr-3 font-mono text-[0.8125rem] tracking-tight whitespace-nowrap",
                      isVoid
                        ? "text-muted-foreground line-through"
                        : "text-foreground-2",
                    )}
                  >
                    {inv.invoiceNumber}
                  </td>
                  <td className="min-w-0 px-3 py-1.5">
                    <Link
                      href={`/invoices/${inv.id}`}
                      transitionTypes={["forward"]}
                      className={cn(
                        "text-sm font-medium",
                        isVoid && "text-muted-foreground line-through",
                        ROW_LINK,
                      )}
                    >
                      {inv.showName}
                    </Link>
                    {inv.clientName && (
                      <span className="text-caption text-muted-foreground block">
                        {inv.clientName}
                      </span>
                    )}
                  </td>
                  <td className="px-3 max-xl:hidden">
                    <DayMarks days={toStripDays(inv.days)} faded={isVoid} />
                  </td>
                  <td className="text-foreground-2 px-3 text-sm whitespace-nowrap">
                    {formatDate(inv.invoiceDate)}
                  </td>
                  <td className="px-3">
                    <InvoiceStatusBadge status={inv.status} />
                  </td>
                  <td className="pl-3 text-right text-sm">
                    <Money
                      amount={inv.totalAmount}
                      currency={inv.currency}
                      struck={isVoid}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <ul className="md:hidden">
          {invoices.map((inv) => {
            const isVoid = inv.status === "void";
            return (
              <li
                key={inv.id}
                className="border-border relative border-t first:border-t-0"
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-3">
                  <Link
                    href={`/invoices/${inv.id}`}
                    transitionTypes={["forward"]}
                    className={cn(
                      "truncate text-[0.9375rem] font-medium",
                      isVoid && "text-muted-foreground line-through",
                      ROW_LINK,
                    )}
                  >
                    {inv.showName}
                  </Link>
                  <Money
                    amount={inv.totalAmount}
                    currency={inv.currency}
                    struck={isVoid}
                    className="text-sm"
                  />
                  <span className="text-caption text-muted-foreground flex min-w-0 items-center gap-2">
                    <DayMarks
                      days={toStripDays(inv.days)}
                      size="sm"
                      faded={isVoid}
                    />
                    <span className="font-mono">{inv.invoiceNumber}</span>
                    <span className="truncate">
                      {formatDate(inv.invoiceDate)}
                    </span>
                  </span>
                  <InvoiceStatusBadge
                    status={inv.status}
                    className="text-caption justify-self-end"
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </>
    )}
  </>
);

/**
 * What's owed in the year shown, oldest first, with how long each has been
 * out. Age runs from the invoice date: there's no due date or sent date, so
 * it's "days since invoiced", not "days late". The bar is against the
 * oldest; overdue ones are red.
 */
export const UnpaidList = ({
  invoices,
  daysOf,
  fyLabel,
}: {
  invoices: Invoice[];
  daysOf: (inv: Invoice) => number;
  fyLabel: string;
}) => {
  const sorted = [...invoices].sort((a, b) => daysOf(b) - daysOf(a));
  const shown = sorted.slice(0, 5);
  const oldest = Math.max(1, ...sorted.map(daysOf));

  return (
    <>
      <div className="mb-3 flex items-center gap-4">
        <h2 className="text-heading">Unpaid</h2>
        {shown.length > 0 && (
          <span className="text-label text-muted-foreground ml-auto">
            Days since invoiced
          </span>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="text-foreground-2 py-2 text-sm">
          Nothing owed on invoices from {fyLabel}.
        </p>
      ) : (
        <ul>
          {shown.map((inv) => {
            const days = daysOf(inv);
            const late = inv.status === "overdue";
            return (
              <li
                key={inv.id}
                className="border-border relative border-t py-3 first:border-t-0 first:pt-0"
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5">
                  <Link
                    href={`/invoices/${inv.id}`}
                    transitionTypes={["forward"]}
                    className={cn("truncate text-sm font-medium", ROW_LINK)}
                  >
                    {inv.showName}
                  </Link>
                  <Money
                    amount={inv.totalAmount}
                    currency={inv.currency}
                    className="text-sm"
                  />
                  <span className="text-caption text-muted-foreground col-span-2 flex items-center gap-2">
                    <span className="font-mono">{inv.invoiceNumber}</span>
                    <InvoiceStatusBadge
                      status={inv.status}
                      className="text-caption"
                    />
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2.5">
                  <span
                    className="bg-border h-[3px] flex-1 overflow-hidden rounded-full"
                    aria-hidden="true"
                  >
                    <span
                      className={cn(
                        "block h-full rounded-full",
                        late ? "bg-destructive" : "bg-muted-foreground",
                      )}
                      style={{
                        width: `${Math.max(4, (days / oldest) * 100)}%`,
                      }}
                    />
                  </span>
                  <span className="text-caption text-muted-foreground min-w-[52px] text-right">
                    {days} {days === 1 ? "day" : "days"}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {sorted.length > shown.length && (
        <Link
          href="/invoices"
          transitionTypes={["forward"]}
          className="text-label text-primary focus-visible:ring-ring mt-1 inline-block rounded-[4px] font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
        >
          {sorted.length - shown.length} more unpaid
        </Link>
      )}
    </>
  );
};
