"use client";
import { useState } from "react";

import {
  Add01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  FileAttachmentIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { EmptyState } from "@/components/EmptyState";
import { ExportMenu } from "@/components/ExportMenu";
import { DayMarks } from "@/components/invoice/DayMarks";
import { InvoiceStatusBadge } from "@/components/InvoiceStatusBadge";
import { InvoicesViewSwitch } from "@/components/InvoicesViewSwitch";
import { LoadError } from "@/components/LoadError";
import { Money } from "@/components/Money";
import { PageHeader } from "@/components/PageHeader";
import { PdfPreviewDialog } from "@/components/PdfPreviewDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardSection } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  type Invoice,
  useBulkUpdateInvoiceStatus,
  useInvoices,
} from "@/hooks/use-invoices";
import { toStripDays } from "@/lib/day-strip";
import {
  bulkPaidCopy,
  bulkPaidPlan,
  clampPage,
  listSummary,
  mainCurrency,
} from "@/lib/invoice-list";
import { INVOICE_STATUSES, VOID_STATUS } from "@/lib/invoice-status";
import { cn, formatDate } from "@/lib/utils";

const ITEMS_PER_PAGE = 10;

const STATUS_FILTER_ITEMS = [
  { value: "all", label: "All statuses" },
  ...[...INVOICE_STATUSES, VOID_STATUS].map(({ value, label }) => ({
    value,
    label,
  })),
];

/** Filters: 44px on a phone, the control height beside the table from md */
const CONTROL = "h-11 text-base md:h-9.5 md:text-sm";

/** The invoice date as a Date, for the downloaded PDF's file name */
const asDate = (value: Date | string) =>
  typeof value === "string" ? new Date(value) : value;

/**
 * The amount as the row shows it: in ink, struck through when void, and with
 * a small currency code when it isn't the account's own, so US$ is never
 * read as £ at a glance.
 */
const RowAmount = ({ invoice, main }: { invoice: Invoice; main: string }) => (
  <>
    {invoice.currency !== main && (
      <span className="text-muted-foreground inset-ring-input mr-1.5 inline-block rounded px-[5px] py-px align-[2px] text-[10px] font-semibold tracking-[0.02em] inset-ring">
        {invoice.currency}
      </span>
    )}
    <Money
      amount={invoice.totalAmount}
      currency={invoice.currency}
      struck={invoice.status === "void"}
    />
  </>
);

export default function AllInvoicesPage() {
  const router = useRouter();
  const {
    data: invoices = [],
    isLoading,
    error,
    refetch,
    isRefetching,
  } = useInvoices();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // Phones have no checkbox column: selecting is a mode, entered on purpose
  const [selecting, setSelecting] = useState(false);
  const [confirmingBulk, setConfirmingBulk] = useState(false);
  const bulkUpdate = useBulkUpdateInvoiceStatus();

  const main = mainCurrency(invoices);

  const clientFilterItems = [
    { value: "all", label: "All clients" },
    ...[...new Set(invoices.map((inv) => inv.clientName).filter(Boolean))]
      .sort((a, b) => a!.localeCompare(b!))
      .map((name) => ({ value: name!, label: name! })),
  ];

  // Filter and search
  const filteredInvoices = invoices
    .filter((invoice) => {
      const query = searchQuery.toLowerCase();
      const matchesSearch =
        invoice.invoiceNumber.toLowerCase().includes(query) ||
        invoice.showName.toLowerCase().includes(query) ||
        invoice.clientName?.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "all" || invoice.status === statusFilter;

      const matchesClient =
        clientFilter === "all" || invoice.clientName === clientFilter;

      return matchesSearch && matchesStatus && matchesClient;
    })
    .sort(
      (a, b) =>
        new Date(b.invoiceDate).getTime() - new Date(a.invoiceDate).getTime(),
    );

  const summary = listSummary(filteredInvoices, statusFilter);

  // Pagination. The page is clamped, so a bulk change that empties the last
  // page (or any other change to the list) can't strand you past the end.
  const totalPages = Math.ceil(filteredInvoices.length / ITEMS_PER_PAGE);
  const page = clampPage(currentPage, totalPages);
  const startIndex = (page - 1) * ITEMS_PER_PAGE;
  const endIndex = startIndex + ITEMS_PER_PAGE;
  const paginatedInvoices = filteredInvoices.slice(startIndex, endIndex);

  // A filter change resets the page, and drops the selection so nothing
  // hidden by the new filter can be acted on by mistake
  const resetView = () => {
    setCurrentPage(1);
    setSelectedIds(new Set());
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    resetView();
  };

  const handleStatusFilterChange = (value: string | null) => {
    if (!value) return;
    setStatusFilter(value);
    resetView();
  };

  const handleClientFilterChange = (value: string | null) => {
    if (!value) return;
    setClientFilter(value);
    resetView();
  };

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setClientFilter("all");
    resetView();
  };

  const isFiltered =
    Boolean(searchQuery) || statusFilter !== "all" || clientFilter !== "all";

  const pageIds = paginatedInvoices.map((inv) => inv.id);
  const selectedOnPage = pageIds.filter((id) => selectedIds.has(id)).length;

  const toggleRow = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const togglePage = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of pageIds) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
    setSelecting(false);
  };

  // What "Mark as paid" will do, by the server's own rule, said before it's done
  const bulkPlan = bulkPaidPlan(
    invoices.filter((inv) => selectedIds.has(inv.id)),
  );
  const bulkCopy = bulkPaidCopy(bulkPlan);

  const markSelectedPaid = () => {
    if (bulkPlan.changing.length === 0) {
      setConfirmingBulk(false);
      return;
    }
    bulkUpdate.mutate(
      { ids: bulkPlan.changing.map((inv) => inv.id), status: "paid" },
      {
        onSuccess: clearSelection,
        onSettled: () => setConfirmingBulk(false),
      },
    );
  };

  const newInvoiceButton = (
    <Button
      className="h-11 md:h-9"
      nativeButton={false}
      render={
        <Link href="/invoices/new">
          <HugeiconsIcon icon={Add01Icon} />
          New invoice
        </Link>
      }
    />
  );

  const header = (
    <PageHeader
      title="Invoices"
      subtitle={
        isLoading ? (
          // No count or total until there is one: "0 invoices · £0.00"
          // would be a wrong number, however briefly
          // A span: the subtitle is a paragraph, which can't hold a div
          <span
            aria-hidden="true"
            className="bg-muted mt-1.5 inline-block h-4 w-56 rounded-md align-middle motion-safe:animate-pulse"
          />
        ) : invoices.length > 0 ? (
          // Separators trail their group, so a wrap never starts a line
          // with "·". Each currency is its own figure: never added.
          <span className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="whitespace-nowrap">
              {summary.count} {statusFilter === "void" ? "void " : ""}
              invoice{summary.count !== 1 ? "s" : ""}
              {(summary.voidCount > 0 || summary.totals.length > 0) && " ·"}
            </span>
            {summary.voidCount > 0 && (
              <span className="whitespace-nowrap">
                {summary.voidCount} void
                {summary.totals.length > 0 && " ·"}
              </span>
            )}
            {summary.totals.map(({ currency, amount }, i) => (
              <span key={currency} className="whitespace-nowrap">
                <Money amount={amount} currency={currency} />
                {i < summary.totals.length - 1 && (
                  <span className="text-foreground-2"> +</span>
                )}
              </span>
            ))}
          </span>
        ) : undefined
      }
      actions={
        <div className="flex w-full items-center justify-between gap-2 md:w-auto">
          <InvoicesViewSwitch current="list" />
          {/* An empty account's surface has its own, one is enough */}
          {(isLoading || invoices.length > 0) && newInvoiceButton}
        </div>
      }
    />
  );

  if (error) {
    return (
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 p-4 py-6 md:p-6 md:py-10">
        {header}
        <Card className="py-0">
          <LoadError
            title="Couldn't load your invoices"
            detail="Check your connection and try again."
            onRetry={() => void refetch()}
            retrying={isRefetching}
          />
        </Card>
      </div>
    );
  }

  const noInvoicesAtAll = !isLoading && invoices.length === 0;

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 p-4 py-6 md:p-6 md:py-10">
      {header}

      {/* One surface: the filters, then the rows, then the page footer,
          divided by hairlines */}
      <Card className="gap-0 overflow-hidden py-0">
        {noInvoicesAtAll ? (
          <EmptyState
            icon={FileAttachmentIcon}
            title="No invoices yet"
            description="Paint the days of your first job and the bill adds itself up."
            action={newInvoiceButton}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 px-4 py-3 md:flex-nowrap md:px-6 md:py-4">
              <div className="relative w-full md:w-[300px] md:shrink-0">
                <HugeiconsIcon
                  icon={Search01Icon}
                  aria-hidden="true"
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                />
                <Input
                  type="search"
                  placeholder="Search job, client or number"
                  aria-label="Search by invoice number, job or client"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className={cn(CONTROL, "pl-9")}
                />
              </div>
              {clientFilterItems.length > 2 && (
                <Select
                  items={clientFilterItems}
                  value={clientFilter}
                  onValueChange={handleClientFilterChange}
                >
                  <SelectTrigger
                    className="min-w-0 flex-1 gap-1.5 px-2.5 text-base data-[size=default]:h-11 md:w-auto md:max-w-[220px] md:min-w-[168px] md:flex-none md:gap-2 md:px-3 md:text-sm md:data-[size=default]:h-9.5"
                    aria-label="Filter by client"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {clientFilterItems.map(({ value, label }) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select
                items={STATUS_FILTER_ITEMS}
                value={statusFilter}
                onValueChange={handleStatusFilterChange}
              >
                <SelectTrigger
                  className="min-w-0 flex-1 gap-1.5 px-2.5 text-base data-[size=default]:h-11 md:w-auto md:min-w-[168px] md:flex-none md:gap-2 md:px-3 md:text-sm md:data-[size=default]:h-9.5"
                  aria-label="Filter by status"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_FILTER_ITEMS.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ExportMenu
                compact
                className="size-11 md:ml-auto md:h-9 md:w-auto"
                invoiceDates={invoices.map((i) => i.invoiceDate)}
              />
            </div>

            {(selectedIds.size > 0 || selecting) && (
              <div
                className="bg-surface-sub border-border flex min-h-14 flex-wrap items-center gap-2 border-t px-4 py-2 md:px-6"
                role="status"
                aria-live="polite"
              >
                <span className="text-sm font-semibold tabular-nums">
                  {selectedIds.size} selected
                </span>
                <div className="ml-auto flex items-center gap-2 md:ml-2">
                  <Button
                    className="h-11 md:h-8"
                    size="sm"
                    onClick={() => setConfirmingBulk(true)}
                    disabled={bulkUpdate.isPending || selectedIds.size === 0}
                  >
                    Mark as paid
                  </Button>
                  <Button
                    className="h-11 md:h-8"
                    size="sm"
                    variant="ghost"
                    onClick={clearSelection}
                  >
                    {selecting && selectedIds.size === 0 ? "Done" : "Clear"}
                  </Button>
                </div>
              </div>
            )}

            {isLoading ? (
              <div aria-busy="true" className="border-border border-t">
                {/* Desktop skeleton: the table's own columns */}
                <div className="hidden md:block">
                  <Table>
                    <TableBody>
                      {[...Array(6)].map((_, i) => (
                        <TableRow key={i} className="hover:bg-transparent">
                          <TableCell className="w-10 pl-6">
                            <Skeleton className="size-4 rounded-[5px]" />
                          </TableCell>
                          <TableCell>
                            <Skeleton className="h-4 w-20" />
                          </TableCell>
                          <TableCell className="w-full">
                            <Skeleton className="h-4 w-40" />
                          </TableCell>
                          <TableCell className="hidden lg:table-cell">
                            <Skeleton className="h-3 w-12" />
                          </TableCell>
                          <TableCell>
                            <Skeleton className="h-4 w-24" />
                          </TableCell>
                          <TableCell>
                            <Skeleton className="h-4 w-14" />
                          </TableCell>
                          <TableCell className="pr-6">
                            <Skeleton className="ml-auto h-4 w-20" />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {/* Phone skeleton: the row's three lines */}
                <ul className="divide-border divide-y md:hidden">
                  {[...Array(5)].map((_, i) => (
                    <li key={i} className="grid gap-2 px-4 py-3.5">
                      <div className="flex justify-between">
                        <Skeleton className="h-4 w-40" />
                        <Skeleton className="h-4 w-20" />
                      </div>
                      <Skeleton className="h-3 w-48" />
                      <Skeleton className="h-3 w-28" />
                    </li>
                  ))}
                </ul>
              </div>
            ) : paginatedInvoices.length === 0 ? (
              <div className="border-border border-t">
                <EmptyState
                  icon={Search01Icon}
                  title="No invoices match your filters"
                  description="Try another search, or clear the filters to see every invoice."
                  action={
                    isFiltered && (
                      <Button variant="outline" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    )
                  }
                />
              </div>
            ) : (
              <>
                {/* Desktop table: the whole row opens the invoice, and its
                    number is the link for the keyboard */}
                <div className="border-border hidden border-t md:block">
                  <Table label="Invoices">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10 pl-6 [&>[role=checkbox]]:translate-y-0">
                          <Checkbox
                            aria-label="Select all invoices on this page"
                            checked={
                              pageIds.length > 0 &&
                              selectedOnPage === pageIds.length
                            }
                            indeterminate={
                              selectedOnPage > 0 &&
                              selectedOnPage < pageIds.length
                            }
                            onCheckedChange={togglePage}
                          />
                        </TableHead>
                        <TableHead>Invoice</TableHead>
                        <TableHead className="w-full">Job</TableHead>
                        <TableHead className="hidden xl:table-cell">
                          Client
                        </TableHead>
                        <TableHead className="hidden lg:table-cell">
                          Days
                        </TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead className="w-12 pr-6 pl-0">
                          <span className="sr-only">PDF</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedInvoices.map((invoice) => {
                        const isVoid = invoice.status === "void";
                        return (
                          <TableRow
                            key={invoice.id}
                            onClick={() =>
                              router.push(`/invoices/${invoice.id}`)
                            }
                            className="group/row cursor-pointer"
                            data-state={
                              selectedIds.has(invoice.id)
                                ? "selected"
                                : undefined
                            }
                          >
                            <TableCell
                              className="w-10 pl-6 [&>[role=checkbox]]:translate-y-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Checkbox
                                aria-label={`Select ${invoice.invoiceNumber}, ${invoice.showName}`}
                                checked={selectedIds.has(invoice.id)}
                                onCheckedChange={(checked) =>
                                  toggleRow(invoice.id, checked)
                                }
                              />
                            </TableCell>
                            <TableCell>
                              <Link
                                href={`/invoices/${invoice.id}`}
                                transitionTypes={["forward"]}
                                onClick={(e) => e.stopPropagation()}
                                className={cn(
                                  "focus-visible:ring-ring rounded-sm font-mono text-[0.8125rem] tracking-tight outline-none hover:underline focus-visible:ring-2",
                                  isVoid
                                    ? "text-muted-foreground line-through decoration-1"
                                    : "text-foreground-2",
                                )}
                              >
                                {invoice.invoiceNumber}
                              </Link>
                            </TableCell>
                            <TableCell
                              className={cn(
                                "max-w-0 truncate font-medium",
                                isVoid
                                  ? "text-muted-foreground line-through decoration-1"
                                  : "text-foreground",
                              )}
                              title={invoice.showName}
                            >
                              {invoice.showName}
                            </TableCell>
                            <TableCell
                              className={cn(
                                "hidden max-w-[17rem] truncate xl:table-cell",
                                isVoid
                                  ? "text-muted-foreground"
                                  : "text-foreground-2",
                              )}
                              title={invoice.clientName || undefined}
                            >
                              {invoice.clientName}
                            </TableCell>
                            <TableCell className="hidden lg:table-cell">
                              {/* Nothing for an invoice made before days */}
                              <DayMarks
                                days={toStripDays(invoice.days)}
                                size="sm"
                                faded={isVoid}
                              />
                            </TableCell>
                            <TableCell
                              className="text-foreground-2"
                              suppressHydrationWarning
                            >
                              {formatDate(invoice.invoiceDate)}
                            </TableCell>
                            <TableCell>
                              <InvoiceStatusBadge status={invoice.status} />
                            </TableCell>
                            <TableCell className="text-right">
                              <RowAmount invoice={invoice} main={main} />
                            </TableCell>
                            <TableCell
                              className="w-12 pr-6 pl-0 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {/* Quiet until the row is pointed at or
                                  tabbed into; always there on touch. A void
                                  invoice has no PDF. */}
                              {!isVoid && (
                                <PdfPreviewDialog
                                  invoiceId={invoice.id}
                                  invoiceNumber={invoice.invoiceNumber}
                                  size="icon-sm"
                                  variant="ghost"
                                  showText={false}
                                  invoiceDate={asDate(invoice.invoiceDate)}
                                  showName={invoice.showName}
                                  fullName={invoice.fullName}
                                  status={invoice.status}
                                  triggerClassName="opacity-0 transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100 pointer-coarse:opacity-100 motion-reduce:transition-none"
                                />
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Phone rows: job first; date before client so truncation
                    eats the client; amount and status on the right */}
                <ul
                  aria-label="Invoices"
                  className="divide-border border-border divide-y border-t md:hidden"
                >
                  {paginatedInvoices.map((invoice) => {
                    const isVoid = invoice.status === "void";
                    const selected = selectedIds.has(invoice.id);
                    const body = (
                      <>
                        <span
                          className={cn(
                            "truncate font-medium",
                            isVoid &&
                              "text-muted-foreground line-through decoration-1",
                          )}
                        >
                          {invoice.showName}
                        </span>
                        <span className="text-right">
                          <Money
                            amount={invoice.totalAmount}
                            currency={invoice.currency}
                            struck={isVoid}
                          />
                        </span>
                        <span
                          className="text-label text-muted-foreground truncate"
                          suppressHydrationWarning
                        >
                          {formatDate(invoice.invoiceDate)}
                          {invoice.clientName ? ` · ${invoice.clientName}` : ""}
                        </span>
                        <InvoiceStatusBadge
                          status={invoice.status}
                          className="text-caption justify-self-end"
                        />
                        <span className="text-label text-muted-foreground col-span-2 flex items-center gap-2">
                          <DayMarks
                            days={toStripDays(invoice.days)}
                            size="sm"
                            faded={isVoid}
                          />
                          <span className="font-mono text-[0.75rem] tracking-tight">
                            {invoice.invoiceNumber}
                          </span>
                        </span>
                      </>
                    );
                    const grid =
                      "grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1";

                    return (
                      <li key={invoice.id}>
                        {selecting ? (
                          // The row toggles; the checkbox is the control
                          // a screen reader or keyboard reaches
                          <div
                            onClick={() => toggleRow(invoice.id, !selected)}
                            className={cn(
                              "flex min-h-11 cursor-pointer items-start gap-3 px-4 py-3",
                              selected && "bg-hover",
                            )}
                          >
                            <Checkbox
                              className="mt-0.5"
                              aria-label={`Select ${invoice.invoiceNumber}, ${invoice.showName}`}
                              checked={selected}
                              onClick={(e) => e.stopPropagation()}
                              onCheckedChange={(checked) =>
                                toggleRow(invoice.id, checked)
                              }
                            />
                            <div className={grid}>{body}</div>
                          </div>
                        ) : (
                          <Link
                            href={`/invoices/${invoice.id}`}
                            transitionTypes={["forward"]}
                            className={cn(
                              grid,
                              "hover:bg-hover active:bg-hover focus-visible:ring-ring min-h-11 px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset",
                            )}
                          >
                            {body}
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {!isLoading && filteredInvoices.length > 0 && (
              <CardSection className="flex items-center justify-between gap-3 border-t py-2 md:py-3">
                <span className="text-label text-muted-foreground tabular-nums">
                  {totalPages > 1
                    ? `Showing ${startIndex + 1}–${Math.min(endIndex, filteredInvoices.length)} of ${filteredInvoices.length}`
                    : `Showing ${filteredInvoices.length} of ${filteredInvoices.length}`}
                </span>
                <div className="flex items-center gap-1">
                  {!selecting && (
                    <Button
                      variant="ghost"
                      className="h-11 md:hidden"
                      onClick={() => setSelecting(true)}
                    >
                      Select
                    </Button>
                  )}
                  {totalPages > 1 && (
                    <nav aria-label="Pages" className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-11 md:size-8"
                        aria-label="Previous page"
                        onClick={() => setCurrentPage(Math.max(1, page - 1))}
                        disabled={page === 1}
                      >
                        <HugeiconsIcon icon={ArrowLeft01Icon} />
                      </Button>
                      <div className="hidden items-center gap-1 md:flex">
                        {Array.from(
                          { length: totalPages },
                          (_, i) => i + 1,
                        ).map((n) => {
                          // First, last, current and its neighbours
                          const showPage =
                            n === 1 ||
                            n === totalPages ||
                            (n >= page - 1 && n <= page + 1);
                          if (!showPage) {
                            return n === page - 2 || n === page + 2 ? (
                              <span
                                key={n}
                                aria-hidden="true"
                                className="text-muted-foreground px-1"
                              >
                                …
                              </span>
                            ) : null;
                          }
                          return (
                            <Button
                              key={n}
                              variant="ghost"
                              size="sm"
                              onClick={() => setCurrentPage(n)}
                              aria-current={page === n ? "page" : undefined}
                              aria-label={`Page ${n}`}
                              className={cn(
                                "w-8 tabular-nums",
                                page === n &&
                                  "bg-card text-foreground shadow-control hover:bg-card",
                              )}
                            >
                              {n}
                            </Button>
                          );
                        })}
                      </div>
                      <span className="text-label text-muted-foreground tabular-nums md:hidden">
                        {page} / {totalPages}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-11 md:size-8"
                        aria-label="Next page"
                        onClick={() =>
                          setCurrentPage(Math.min(totalPages, page + 1))
                        }
                        disabled={page === totalPages}
                      >
                        <HugeiconsIcon icon={ArrowRight01Icon} />
                      </Button>
                    </nav>
                  )}
                </div>
              </CardSection>
            )}
          </>
        )}
      </Card>

      <AlertDialog
        open={confirmingBulk}
        onOpenChange={(open) => {
          if (!open && !bulkUpdate.isPending) setConfirmingBulk(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{bulkCopy.title}</AlertDialogTitle>
            {bulkCopy.body && (
              <AlertDialogDescription>{bulkCopy.body}</AlertDialogDescription>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkUpdate.isPending}>
              {bulkPlan.changing.length ? "Cancel" : "Close"}
            </AlertDialogCancel>
            {bulkPlan.changing.length > 0 && (
              <AlertDialogAction
                onClick={markSelectedPaid}
                disabled={bulkUpdate.isPending}
              >
                Mark as paid
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
