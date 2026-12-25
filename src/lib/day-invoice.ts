/**
 * Storing an invoice that's built from dated days. The create and update
 * routes both go through here, so a day invoice is always written the same
 * way: its days, the terms it was priced under, and the line items, overtime
 * and total that `billDays` worked out from them.
 */
import { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import {
  type BillableDay,
  type BillableExpense,
  type InvoiceTerms,
  billDays,
} from "@/lib/billing";
import { isoDate } from "@/lib/input-limits";
import { parseDate } from "@/lib/utils";

const direction = z.enum(["out", "home"]);

export const invoiceDaySchema = z.object({
  // A real calendar day: 2026-02-31 would otherwise be stored as 3 March
  date: isoDate("Date"),
  type: z.enum(["work", "travel", "dark"]),
  alsoTravel: direction.nullish(),
  direction: direction.nullish(),
  overtimeHours: z
    .number()
    .nonnegative("Overtime hours can't be negative.")
    .max(24, "Overtime hours must be 24 or less.")
    .nullish(),
});

/** A year of days is far beyond any job; the cap just bounds the request */
export const invoiceDaysSchema = z
  .array(invoiceDaySchema)
  .max(366, "An invoice can have at most 366 days.");

/** The client columns `termsFromClient` reads */
export const clientTermsSelect = {
  dayRate: true,
  perDiemWork: true,
  perDiemTravel: true,
  overtimeTierHours: true,
  overtimeFirstRate: true,
  overtimeAfterRate: true,
  travelWorkBill: true,
  travelWorkPerDiem: true,
} as const;

const rate = z.enum(["1.5x", "2x"]);
const storedTermsSchema = z.object({
  dayRate: z.number().positive(),
  perDiem: z.object({ work: z.number(), travel: z.number() }),
  overtimeTier: z
    .object({ tierHours: z.number(), firstRate: rate, afterRate: rate })
    .nullable(),
  travelWork: z.object({
    bill: z.enum(["both", "work", "travel"]),
    perDiem: z.enum(["travel", "work"]),
  }),
});

/** Reads `Invoice.terms` back; null for count-based invoices made before days */
export const parseStoredTerms = (value: unknown): InvoiceTerms | null => {
  if (value == null) return null;
  const parsed = storedTermsSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error("This invoice's stored terms are unreadable.");
  }
  return parsed.data;
};

/**
 * The nested writes for a day invoice's billing, ready to spread into
 * `prisma.invoice.create` or `update` (after its old rows are cleared).
 * Throws `BillingError` for days that can't be billed.
 */
export const dayBillingWrites = (
  days: BillableDay[],
  terms: InvoiceTerms,
  expenses: BillableExpense[],
) => {
  const bill = billDays({ days, terms, expenses });

  return {
    terms: terms as unknown as Prisma.InputJsonValue,
    totalAmount: bill.totalAmount,
    // Legacy columns nothing reads; zero, as calculateInvoiceTotals has them
    subtotalLabor: 0,
    subtotalPerDiem: 0,
    subtotalTravel: 0,
    items: { createMany: { data: bill.items } },
    overtimeEntries: {
      createMany: {
        data: bill.overtimeEntries.map((entry) => ({
          // Noon, matching how overtime dates are stored everywhere else
          date: parseDate(entry.date),
          hours: entry.hours,
          rateType: entry.rateType,
        })),
      },
    },
    customExpenseEntries: { createMany: { data: bill.customExpenseEntries } },
    days: {
      createMany: {
        data: days.map((day) => ({
          // A calendar date column: midnight UTC stores exactly that date
          date: new Date(`${day.date}T00:00:00Z`),
          type: day.type,
          alsoTravel: day.alsoTravel ?? null,
          direction: day.direction ?? null,
          overtimeHours: day.overtimeHours || null,
        })),
      },
    },
  };
};

/**
 * Holds a draft for the rest of a transaction, so two edits can't interleave
 * and nothing can send it halfway through. False if it isn't this user's
 * draft any more: the check earlier in the request can be out of date.
 */
export const lockDraft = async (
  tx: Prisma.TransactionClient,
  id: string,
  userId: string,
) => {
  const { count } = await tx.invoice.updateMany({
    where: { id, userId, status: "draft" },
    data: { status: "draft" },
  });
  return count === 1;
};

/** Deletes the rows `dayBillingWrites` is about to write again */
export const clearBilling = async (
  tx: Prisma.TransactionClient,
  invoiceId: string,
) => {
  const where = { invoiceId };
  await tx.invoiceLineItem.deleteMany({ where });
  await tx.overtimeEntry.deleteMany({ where });
  await tx.customExpenseEntry.deleteMany({ where });
  await tx.invoiceDay.deleteMany({ where });
};

/** Stored day rows (Prisma Decimals and Dates) back into billable days */
export const storedToBillable = (
  days: Array<{
    date: Date;
    type: string;
    alsoTravel: string | null;
    direction: string | null;
    overtimeHours: unknown;
  }>,
): BillableDay[] =>
  days
    .map((day) => ({
      date: day.date.toISOString().slice(0, 10),
      type: day.type as BillableDay["type"],
      alsoTravel: (day.alsoTravel as BillableDay["alsoTravel"]) ?? undefined,
      direction: (day.direction as BillableDay["direction"]) ?? undefined,
      overtimeHours:
        day.overtimeHours == null ? undefined : Number(day.overtimeHours),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
