/**
 * The week on tour the home page walks through. Like the hero demo, its money
 * is the product's own: the days go through `billDays` and `summariseInvoice`,
 * so every line on the page is one Caley would print, and the lines add up to
 * the total. `public/invoice-pdf-preview.png` is this same invoice rendered by
 * the PDF route (Caley template); `walkthrough.test.ts` pins the total the
 * image shows, so changing anything here means rendering the image again.
 */
import {
  type BillableDay,
  type BillableExpense,
  type InvoiceTerms,
  billDays,
} from "@/lib/billing";
import { summariseInvoice, summaryTotals } from "@/lib/invoice-summary";

import { OT_DATE, TERMS as HERO_TERMS } from "./caley-demo/bill";

export const TOUR = {
  invoiceNumber: "INV-2611",
  /** yyyy-mm-dd, the Monday after the week */
  invoiceDate: "2026-11-16",
  job: "Spring tour, week 2",
  client: "Northlight Live",
};

export const TOUR_TERMS: InvoiceTerms = {
  dayRate: 400,
  perDiem: { work: 30, travel: 50 },
  overtimeTier: { tierHours: 2, firstRate: "1.5x", afterRate: "2x" },
  travelWork: { bill: "both", perDiem: "travel" },
};

/** Travel out on Monday, three shows, a dark Friday, a show, travel home */
export const TOUR_DAYS: BillableDay[] = [
  { date: "2026-11-09", type: "travel" },
  { date: "2026-11-10", type: "work" },
  { date: "2026-11-11", type: "work" },
  { date: "2026-11-12", type: "work", overtimeHours: 3 },
  { date: "2026-11-13", type: "dark" },
  { date: "2026-11-14", type: "work" },
  { date: "2026-11-15", type: "travel" },
];

export const TOUR_EXPENSES: BillableExpense[] = [
  { description: "Taxi and parking", quantity: 1, unitPrice: 38.5 },
];

const bill = billDays({
  days: TOUR_DAYS,
  terms: TOUR_TERMS,
  expenses: TOUR_EXPENSES,
});

export const tourSummary = summariseInvoice({
  items: bill.items,
  overtimeEntries: bill.overtimeEntries,
  customExpenseEntries: bill.customExpenseEntries,
  days: TOUR_DAYS,
  terms: TOUR_TERMS,
});

export const tourTotal = summaryTotals(tourSummary).total;
export const tourStoredTotal = bill.totalAmount;

/**
 * The assistant's draft on the home page: the hero demo's job (its client,
 * terms and days), so the two never disagree. Asked to add a taxi, the draft
 * is billed again with the expense, as `updateInvoiceDraft` does.
 */
const HERO_DAYS: BillableDay[] = [
  { date: "2026-10-12", type: "work" },
  { date: "2026-10-13", type: "work" },
  { date: "2026-10-14", type: "work" },
  { date: OT_DATE, type: "work", overtimeHours: 3 },
  { date: "2026-10-16", type: "travel" },
];
const draft = billDays({ days: HERO_DAYS, terms: HERO_TERMS });
const draftSummary = summariseInvoice({
  items: draft.items,
  overtimeEntries: draft.overtimeEntries,
  customExpenseEntries: draft.customExpenseEntries,
  days: HERO_DAYS,
  terms: HERO_TERMS,
});
const sum = (lines: { amount: number }[]) =>
  lines.reduce((n, l) => n + l.amount, 0);
const isOvertime = (l: { description: string }) =>
  l.description.startsWith("Overtime");

export const ASSISTANT_TAXI = 38.5;
export const assistantDraft = {
  days: sum(draftSummary.labour.filter((l) => !isOvertime(l))),
  overtime: sum(draftSummary.labour.filter(isOvertime)),
  perDiems: sum(draftSummary.perDiems),
  total: draft.totalAmount,
  withTaxi: billDays({
    days: HERO_DAYS,
    terms: HERO_TERMS,
    expenses: [{ description: "Taxi", quantity: 1, unitPrice: ASSISTANT_TAXI }],
  }).totalAmount,
};

export const gbp = (n: number) =>
  `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "12 Nov" for a yyyy-mm-dd */
export const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
