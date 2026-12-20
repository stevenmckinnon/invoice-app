"use client";
import { useEffect, useMemo, useState } from "react";

import {
  ArrowLeft01Icon,
  CancelCircleIcon,
  Delete02Icon,
  FileEditIcon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  type ConfirmableStatus,
  ConfirmStatusDialog,
  shouldConfirmLock,
} from "@/components/ConfirmStatusDialog";
import { DeleteInvoiceButton } from "@/components/DeleteInvoiceButton";
import { DayStrip } from "@/components/invoice/DayStrip";
import { InvoicePaper } from "@/components/invoice/InvoicePaper";
import { overtimeByDate } from "@/components/invoice/OvertimeCap";
import { LoadError } from "@/components/LoadError";
import { PdfPreviewDialog } from "@/components/PdfPreviewDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  InvoiceLoadError,
  useInvoice,
  useUpdateInvoiceStatus,
} from "@/hooks/use-invoices";
import { toStripDays } from "@/lib/day-strip";
import {
  canChangeStatus,
  canCorrectInvoice,
  canDeleteInvoice,
  type InvoiceStatus,
  isBillingLocked,
} from "@/lib/invoice-lifecycle";
import { locksBilling } from "@/lib/invoice-list";
import {
  getInvoiceStatusConfig,
  INVOICE_STATUSES,
  VOID_STATUS,
} from "@/lib/invoice-status";
import { summariseInvoice } from "@/lib/invoice-summary";

type Props = { params: Promise<{ id: string }> };

/*
 * One column at the paper's width, in reading order: who and what, then the
 * job as its days, then the invoice itself. The header, the strip's surface
 * and the paper share both edges. Invoices made before days were recorded
 * have no strip, since there are no dates to draw, and their paper reads
 * from the same stored lines as every other.
 */
const COLUMN = "mx-auto w-full max-w-4xl px-4 pt-4 pb-32 md:px-6 md:pt-8";

/** Header controls: 44px on a phone, the control height from md */
const CONTROL_H = "h-11 md:h-9";

/** paidAt is a real moment, so the viewer's own calendar is right for it */
const formatPaidAt = (paidAt: Date | string) =>
  new Date(paidAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

/** The design's status mark: hollow, accent, green, red, or a dash for void */
const StatusDot = ({ status }: { status: string }) => (
  <span
    aria-hidden="true"
    className={`size-[7px] shrink-0 ${getInvoiceStatusConfig(status).dotClass}`}
  />
);

/** The meta line's pieces, separated by a quiet dot that never leads a line */
const Meta = ({ items }: { items: React.ReactNode[] }) => (
  <p className="text-foreground-2 mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
    {items.filter(Boolean).map((item, i, all) => (
      <span key={i} className="whitespace-nowrap">
        {item}
        {i < all.length - 1 && (
          <span aria-hidden="true" className="text-muted-foreground">
            {" "}
            ·
          </span>
        )}
      </span>
    ))}
  </p>
);

export default function InvoiceDetailPage({ params }: Props) {
  const router = useRouter();
  const updateInvoiceStatusMutation = useUpdateInvoiceStatus();
  const [invoiceId, setInvoiceId] = useState<string | undefined>(undefined);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirming, setConfirming] = useState<ConfirmableStatus | null>(null);
  const {
    data: invoice,
    isLoading: loading,
    error,
    refetch,
    isRefetching,
  } = useInvoice(invoiceId);

  useEffect(() => {
    params.then((p) => setInvoiceId(p.id));
  }, [params]);

  const view = useMemo(() => {
    if (!invoice) return null;
    return {
      days: toStripDays(invoice.days),
      overtime: overtimeByDate(invoice.overtimeEntries),
      summary: summariseInvoice(invoice),
    };
  }, [invoice]);

  const changeStatus = (status: InvoiceStatus) => {
    if (!invoice) return;
    updateInvoiceStatusMutation.mutate(
      {
        id: invoice.id,
        status,
        invoiceNumber: invoice.invoiceNumber,
        from: invoice.status,
      },
      // The dialog, if one asked, stays up until the change has landed
      { onSettled: () => setConfirming(null) },
    );
  };

  const handleStatusChange = (newStatus: string | null) => {
    if (!invoice || !newStatus || newStatus === invoice.status) return;
    // Back to draft unlocks the billing, and leaving draft locks it, so
    // each takes a deliberate yes (the second until "Don't ask again")
    if (
      newStatus === "draft" ||
      (locksBilling(invoice.status, newStatus) && shouldConfirmLock())
    ) {
      setConfirming(newStatus as ConfirmableStatus);
      return;
    }
    changeStatus(newStatus as InvoiceStatus);
  };

  const backLink = (
    <Button
      variant="ghost"
      size="sm"
      className="mb-3 -ml-2.5 h-11 md:h-8"
      nativeButton={false}
      render={
        <Link href="/invoices" transitionTypes={["back"]}>
          <HugeiconsIcon icon={ArrowLeft01Icon} />
          Invoices
        </Link>
      }
    />
  );

  if (error) {
    const notFound = error instanceof InvoiceLoadError && error.status === 404;
    return (
      <div className={COLUMN}>
        {backLink}
        <Card className="py-0">
          {notFound ? (
            <div className="flex flex-col items-center px-4 py-12 text-center">
              <h1 className="text-heading">Invoice not found</h1>
              <p className="text-foreground-2 mt-1 max-w-[34ch] text-sm">
                It may have been deleted, or the link is wrong.
              </p>
              <Button
                className="mt-4"
                variant="outline"
                nativeButton={false}
                render={
                  <Link href="/invoices" transitionTypes={["back"]}>
                    Back to invoices
                  </Link>
                }
              />
            </div>
          ) : (
            <LoadError
              title="Couldn't load this invoice"
              detail="Check your connection and try again."
              onRetry={() => void refetch()}
              retrying={isRefetching}
            />
          )}
        </Card>
      </div>
    );
  }

  if (loading || !invoice || !view) {
    // Shaped like the page: header, the strip's surface, then the paper
    return (
      <div className={COLUMN} aria-busy="true">
        <Skeleton className="mb-3 h-8 w-24" />
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="mt-2.5 h-4 w-56" />
        <Skeleton className="rounded-surface mt-6 h-40 w-full" />
        <div className="bg-card shadow-surface mt-6 space-y-6 rounded-md p-8">
          <div className="flex justify-between">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-16 w-32" />
          </div>
          <Skeleton className="h-20 w-full" />
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-5 w-full" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const isVoid = invoice.status === "void";
  const statusOptions = isVoid
    ? [VOID_STATUS]
    : INVOICE_STATUSES.filter(({ value }) =>
        canChangeStatus(invoice.status, value),
      );
  const replacement = invoice.corrections?.find((c) => c.status !== "void");
  const correctable = canCorrectInvoice(invoice.status) && !replacement;
  const voidable = canChangeStatus(invoice.status, "void") && !isVoid;
  const deletable = canDeleteInvoice(invoice.status);
  // Billing is locked once an invoice has gone out, and on invoices made
  // before days, which never had any to edit
  const billingEditable =
    Boolean(invoice.terms) && !isBillingLocked(invoice.status);

  return (
    <div className={COLUMN}>
      {backLink}

      {/* Actions take their own rows until lg: beside the title at tablet
          width they squeezed it onto two lines */}
      <header className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        {/* The job is the title; the number, which the paper shows large,
            leads the line beneath it */}
        <div className="min-w-0">
          <h1 className="text-title text-balance">{invoice.showName}</h1>
          <Meta
            items={[
              <span
                key="n"
                className="font-mono text-[0.8125rem] tracking-tight"
              >
                {invoice.invoiceNumber}
              </span>,
              invoice.clientName,
              invoice.status === "paid" && invoice.paidAt && (
                <>Paid {formatPaidAt(invoice.paidAt)}</>
              ),
              invoice.corrects && (
                <>
                  Replaces{" "}
                  <Link
                    href={`/invoices/${invoice.corrects.id}`}
                    className="text-foreground font-mono text-[0.8125rem] tracking-tight underline decoration-1 underline-offset-2"
                  >
                    {invoice.corrects.invoiceNumber}
                  </Link>
                </>
              ),
            ]}
          />
        </div>

        {/* In reading order for the keyboard: status, edit, PDF, then the
            rare actions. Phones get two deliberate rows (status and the
            menu, then Edit and PDF side by side) by flex order, rather than
            four buttons wrapping into an orphan. */}
        <div className="flex shrink-0 flex-wrap gap-2 md:flex-nowrap md:items-center">
          <Select
            items={statusOptions}
            value={invoice.status}
            onValueChange={handleStatusChange}
            disabled={updateInvoiceStatusMutation.isPending || isVoid}
          >
            <SelectTrigger
              className="order-1 min-w-0 flex-1 basis-[calc(100%-3.25rem)] text-base data-[size=default]:h-11 md:order-none md:w-[136px] md:flex-none md:basis-auto md:text-sm md:data-[size=default]:h-9"
              aria-label="Status"
            >
              <SelectValue>
                {(value: string) => (
                  <>
                    <StatusDot status={value} />
                    {getInvoiceStatusConfig(value).label}
                  </>
                )}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {statusOptions.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  <span className="flex items-center gap-2">
                    <StatusDot status={value} />
                    <span>{label}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            className={`order-3 flex-1 md:order-none md:flex-none ${CONTROL_H}`}
            nativeButton={false}
            render={
              <Link
                href={`/invoices/${invoice.id}/edit`}
                transitionTypes={["forward"]}
              >
                <HugeiconsIcon icon={PencilEdit02Icon} />
                {billingEditable ? "Edit" : "Edit notes"}
              </Link>
            }
          />
          {!isVoid && (
            <PdfPreviewDialog
              invoiceId={invoice.id}
              invoiceNumber={invoice.invoiceNumber}
              triggerClassName={`order-4 flex-1 md:order-none md:flex-none ${CONTROL_H}`}
              invoiceDate={
                typeof invoice.invoiceDate === "string"
                  ? new Date(invoice.invoiceDate)
                  : invoice.invoiceDate
              }
              showName={invoice.showName}
              fullName={invoice.fullName}
              status={invoice.status}
            />
          )}
          {/* Delete, void and correct are rare, so they sit behind a menu
                rather than beside the everyday actions. A void invoice that
                already has its replacement has none of them. */}
          {(correctable || voidable || deletable) && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="More actions"
                    className="order-2 size-11 md:order-none md:size-9"
                  />
                }
              >
                <HugeiconsIcon icon={MoreHorizontalIcon} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {correctable && (
                  <DropdownMenuItem
                    onClick={() =>
                      router.push(`/invoices/new?corrects=${invoice.id}`)
                    }
                  >
                    <HugeiconsIcon icon={FileEditIcon} />
                    Issue corrected invoice
                  </DropdownMenuItem>
                )}
                {voidable && (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setConfirming("void")}
                  >
                    <HugeiconsIcon icon={CancelCircleIcon} />
                    Void invoice
                  </DropdownMenuItem>
                )}
                {deletable && (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <HugeiconsIcon icon={Delete02Icon} />
                    Delete invoice
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <DeleteInvoiceButton
            invoiceId={invoice.id}
            invoiceNumber={invoice.invoiceNumber}
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            onDeleted={() => router.push("/invoices")}
          />
          <ConfirmStatusDialog
            status={confirming}
            invoiceNumber={invoice.invoiceNumber}
            pending={updateInvoiceStatusMutation.isPending}
            onCancel={() => setConfirming(null)}
            onConfirm={() => {
              if (confirming) changeStatus(confirming);
            }}
          />
        </div>
      </header>

      <div className="grid gap-6">
        {isVoid && (
          <div
            role="note"
            className="bg-card shadow-surface rounded-panel flex gap-3 px-4 py-3.5 md:px-5"
          >
            <HugeiconsIcon
              icon={CancelCircleIcon}
              aria-hidden="true"
              className="text-muted-foreground mt-0.5 size-4 shrink-0"
            />
            <div className="text-sm">
              <p className="font-semibold">This invoice is void</p>
              <p className="text-foreground-2 mt-0.5">
                {replacement ? (
                  <>
                    Replaced by{" "}
                    <Link
                      href={`/invoices/${replacement.id}`}
                      className="text-foreground font-mono text-[0.8125rem] underline decoration-1 underline-offset-2"
                    >
                      {replacement.invoiceNumber}
                    </Link>
                    . It stays on record and doesn&apos;t count towards your
                    totals.
                  </>
                ) : (
                  "It stays on record and doesn't count towards your totals."
                )}
              </p>
            </div>
          </div>
        )}

        {view.days.length > 0 ? (
          <DayStrip
            days={view.days}
            overtime={view.overtime}
            summary={view.summary}
            terms={invoice.terms}
            currency={invoice.currency}
          />
        ) : (
          !invoice.terms && (
            <p className="text-foreground-2 text-sm">
              Made before invoices were built from days, so it keeps the lines
              it was saved with and only its note can change.
              {correctable &&
                " To fix the billing, issue a corrected invoice from the menu."}
            </p>
          )
        )}

        <InvoicePaper
          invoice={invoice}
          summary={view.summary}
          days={view.days}
          overtime={view.overtime}
        />
      </div>
    </div>
  );
}
