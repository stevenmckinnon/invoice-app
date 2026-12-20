/**
 * The invoice list's rules, pure so they can be pinned by tests: what its
 * count and total include, what a bulk "mark as paid" will and won't change,
 * and which status changes offer an Undo or ask first.
 */
import {
  canChangeStatus,
  statusesThatCanBecome,
} from "@/lib/invoice-lifecycle";
import { formatCurrencyTotals, sumByCurrency } from "@/lib/utils";

type ListInvoice = {
  status: string;
  currency: string;
  totalAmount: number | string;
};

/**
 * The count and total above the list. A void invoice stays on record but is
 * never money, so it is left out of both, except under the Void filter, where
 * the count is what was asked for and there is no total to give. Currencies
 * are never added together: `totals` is one amount per currency, largest
 * first, and `total` the same as one line ("£2,947.50 + US$3,475.00").
 */
export const listSummary = (
  invoices: ListInvoice[],
  statusFilter: string,
): {
  count: number;
  voidCount: number;
  total: string | null;
  totals: { currency: string; amount: number }[];
} => {
  if (statusFilter === "void") {
    return { count: invoices.length, voidCount: 0, total: null, totals: [] };
  }
  const counted = invoices.filter((inv) => inv.status !== "void");
  return {
    count: counted.length,
    voidCount: invoices.length - counted.length,
    total: formatCurrencyTotals(counted),
    totals: sumByCurrency(counted),
  };
};

/**
 * The account's own currency: the one most of its invoices are in, GBP when
 * there are none or it's a tie with GBP. A row in any other currency carries
 * a small code beside its amount, so US$ can't be misread as £ at a glance.
 */
export const mainCurrency = (invoices: { currency: string }[]): string => {
  const counts = new Map<string, number>();
  for (const inv of invoices) {
    counts.set(inv.currency, (counts.get(inv.currency) ?? 0) + 1);
  }
  let best = "GBP";
  let bestCount = counts.get("GBP") ?? 0;
  for (const [currency, count] of counts) {
    if (count > bestCount) {
      best = currency;
      bestCount = count;
    }
  }
  return best;
};

const SKIP_REASONS: Record<string, (n: number) => string> = {
  paid: (n) => `${n} already paid`,
  void: (n) => `${n} void`,
};

/**
 * What a bulk "mark as paid" does, by the rule the server applies to the same
 * request: an invoice already paid, or one that can't become paid, is left
 * as it is.
 */
export const bulkPaidPlan = <T extends { id: string; status: string }>(
  invoices: T[],
) => {
  const from = statusesThatCanBecome("paid").filter((s) => s !== "paid");
  const changing = invoices.filter((inv) =>
    (from as readonly string[]).includes(inv.status),
  );
  const skipped = new Map<string, number>();
  for (const inv of invoices) {
    if (changing.includes(inv)) continue;
    skipped.set(inv.status, (skipped.get(inv.status) ?? 0) + 1);
  }
  return { changing, skipped };
};

const joinWords = (parts: string[]) =>
  parts.length <= 1
    ? (parts[0] ?? "")
    : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;

const invoicesWord = (n: number) => `${n} invoice${n === 1 ? "" : "s"}`;

/** "Mark 3 invoices as paid?" and "2 already paid and 1 void are skipped." */
export const bulkPaidCopy = (plan: ReturnType<typeof bulkPaidPlan>) => {
  const n = plan.changing.length;
  const skippedTotal = [...plan.skipped.values()].reduce((a, b) => a + b, 0);
  const order = Object.keys(SKIP_REASONS);
  const rank = (status: string) =>
    order.includes(status) ? order.indexOf(status) : order.length;
  const reasons = [...plan.skipped.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([status, count]) =>
      (SKIP_REASONS[status] ?? ((c: number) => `${c} ${status}`))(count),
    );
  const skippedLine = skippedTotal
    ? `${joinWords(reasons)} ${skippedTotal === 1 ? "is" : "are"} skipped.`
    : "";
  return {
    title: n ? `Mark ${invoicesWord(n)} as paid?` : "Nothing to mark as paid",
    body: skippedLine,
  };
};

/** The page to show once the list has changed under it, never past the end */
export const clampPage = (page: number, totalPages: number) =>
  Math.min(Math.max(1, page), Math.max(1, totalPages));

/** The status an Undo returns to, or null when the rules don't allow going back */
export const undoStatus = (from: string, to: string): string | null =>
  from !== to && canChangeStatus(to, from) ? from : null;

/** Leaving draft locks the billing, so it asks first */
export const locksBilling = (from: string, to: string) =>
  from === "draft" && (to === "sent" || to === "paid" || to === "overdue");
