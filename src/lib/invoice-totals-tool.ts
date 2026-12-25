/**
 * The assistant's read-only totals tool: what was invoiced, paid and is
 * still owed over any period, worked out by the database rather than by the
 * model adding up a list. The system prompt carries all-time figures only, so
 * "this tax year", "in March" or "from Tiered Co" come through here.
 *
 * Follows the dashboard's rules: amounts in different currencies are never
 * added together, void invoices are left out (each was replaced by its
 * correction, so counting it would count the job twice), and drafts are
 * reported apart because they haven't been sent.
 */
import { tool } from "ai";
import { z } from "zod";

import { shiftDays, startOfUkDay } from "@/lib/calendar-date";
import { prisma } from "@/lib/db";
import { isCalendarDate } from "@/lib/input-limits";
import { formatCurrency } from "@/lib/utils";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Must be an ISO date (YYYY-MM-DD)")
  .refine(isCalendarDate, "Must be a real ISO date (YYYY-MM-DD)");

export const invoiceTotalsInput = z.object({
  from: isoDate.describe("First day of the period, inclusive"),
  to: isoDate.describe("Last day of the period, inclusive"),
  dateField: z
    .enum(["invoiceDate", "paidAt"])
    .default("invoiceDate")
    .describe(
      "invoiceDate (default): invoices dated in the period. paidAt: invoices marked paid in the period, for 'what came in' questions.",
    ),
  clientId: z.string().optional().describe("Only this saved client's invoices"),
});

/** One row of `groupBy(["currency", "status"])` */
export interface StatusTotalRow {
  currency: string;
  status: string;
  amount: number;
  count: number;
}

export interface CurrencyTotals {
  currency: string;
  /** Sent, overdue or paid: everything that has gone out */
  invoiced: string;
  invoicedCount: number;
  paid: string;
  paidCount: number;
  /** Sent or overdue */
  outstanding: string;
  outstandingCount: number;
  overdueCount: number;
  drafts: string;
  draftCount: number;
}

const ISSUED = new Set(["sent", "overdue", "paid"]);
const OWED = new Set(["sent", "overdue"]);

/**
 * Per-currency figures from grouped rows, the currency with the most invoiced
 * first. Pure, so the arithmetic is tested without a database.
 */
export const summariseTotals = (rows: StatusTotalRow[]): CurrencyTotals[] => {
  const byCurrency = new Map<string, StatusTotalRow[]>();
  for (const row of rows) {
    if (row.status === "void") continue;
    byCurrency.set(row.currency, [
      ...(byCurrency.get(row.currency) ?? []),
      row,
    ]);
  }

  const sum = (list: StatusTotalRow[], keep: (status: string) => boolean) =>
    list
      .filter((r) => keep(r.status))
      .reduce(
        (acc, r) => ({
          amount: acc.amount + r.amount,
          count: acc.count + r.count,
        }),
        { amount: 0, count: 0 },
      );

  return [...byCurrency.entries()]
    .map(([currency, list]) => {
      const invoiced = sum(list, (s) => ISSUED.has(s));
      const paid = sum(list, (s) => s === "paid");
      const outstanding = sum(list, (s) => OWED.has(s));
      const overdue = sum(list, (s) => s === "overdue");
      const drafts = sum(list, (s) => s === "draft");
      return {
        raw: invoiced.amount,
        totals: {
          currency,
          invoiced: formatCurrency(invoiced.amount, currency),
          invoicedCount: invoiced.count,
          paid: formatCurrency(paid.amount, currency),
          paidCount: paid.count,
          outstanding: formatCurrency(outstanding.amount, currency),
          outstandingCount: outstanding.count,
          overdueCount: overdue.count,
          drafts: formatCurrency(drafts.amount, currency),
          draftCount: drafts.count,
        },
      };
    })
    .sort((a, b) => b.raw - a.raw)
    .map(({ totals }) => totals);
};

/**
 * `to` is inclusive, so the range ends at the start of the next day. Invoice
 * dates are stored as UTC days and compared as them. A paid date is a moment:
 * it belongs to the UK day it happened on, so a payment marked just after
 * midnight in summer counts in the month the dashboard puts it in.
 */
export const dayRange = (
  from: string,
  to: string,
  dateField: "invoiceDate" | "paidAt" = "invoiceDate",
) => {
  const startOf =
    dateField === "paidAt"
      ? startOfUkDay
      : (day: string) => new Date(`${day}T00:00:00Z`);
  return { gte: startOf(from), lt: startOf(shiftDays(to, 1)) };
};

export const buildInvoiceTotalsTool = ({ userId }: { userId: string }) => ({
  invoiceTotals: tool({
    description:
      "Totals for a period: what was invoiced (sent, overdue or paid), paid, still outstanding and in drafts, one set per currency. Use it for any question about a time period or one client, since the summary in your instructions covers all time.",
    inputSchema: invoiceTotalsInput,
    execute: async ({ from, to, dateField, clientId }) => {
      if (from > to) {
        return { error: `The period starts (${from}) after it ends (${to}).` };
      }
      if (clientId) {
        const client = await prisma.client.findFirst({
          where: { id: clientId, userId },
          select: { id: true },
        });
        if (!client) {
          return {
            error: `No saved client with id "${clientId}". Use an id from the saved client list, or leave clientId out.`,
          };
        }
      }

      const grouped = await prisma.invoice.groupBy({
        by: ["currency", "status"],
        where: {
          userId,
          status: { not: "void" },
          [dateField]: dayRange(from, to, dateField),
          ...(clientId && { clientId }),
        },
        _sum: { totalAmount: true },
        _count: { _all: true },
      });

      const currencies = summariseTotals(
        grouped.map((row) => ({
          currency: row.currency,
          status: row.status,
          amount: Number(row._sum.totalAmount ?? 0),
          count: row._count._all,
        })),
      );

      const notes = [
        currencies.length === 0 && "No invoices in this period.",
        dateField === "paidAt" &&
          "Counts invoices by the day they were marked paid. Invoices paid before Caley recorded paid dates have none, so they aren't included.",
      ].filter(Boolean);

      return {
        period: { from, to, by: dateField },
        currencies,
        ...(notes.length > 0 && { note: notes.join(" ") }),
      };
    },
  }),
});
