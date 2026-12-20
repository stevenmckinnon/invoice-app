/**
 * A freelancer's year so far, for the home page's dashboard: fictional
 * clients and jobs, but every figure is the product's own. Each invoice's
 * days go through `billDays` at its client's terms, the stat band's figures
 * come from the dashboard's helpers (`dashboard-figures.ts`), and the year
 * schedule is `buildSchedule` over the same invoices. So the band, the bars
 * and the jobs agree, and `demo-year.test.ts` holds them to it.
 *
 * Two of the jobs are the ones the page shows elsewhere: INV-2610 is the
 * hero's Harbour Lights Pilot, INV-2611 the week on tour (and its PDF).
 */
import { type BillableDay, type InvoiceTerms, billDays } from "@/lib/billing";
import {
  daysSinceInvoiced,
  inMonth,
  inTaxYear,
  issued,
  monthlyTotals,
  sumOf,
} from "@/lib/dashboard-figures";
import { formatFy } from "@/lib/tax-year";
import { buildSchedule } from "@/lib/year-schedule";

import { OT_DATE, TERMS as HARBOUR_TERMS } from "./caley-demo/bill";
import { TOUR, TOUR_DAYS, TOUR_EXPENSES, TOUR_TERMS } from "./walkthrough";

/** The demo's fixed "today", so the page renders the same on every visit */
export const DEMO_TODAY = "2026-12-11";
export const DEMO_FY = 2026;

const STUDIO_TERMS: InvoiceTerms = {
  dayRate: 350,
  perDiem: { work: 0, travel: 0 },
  overtimeTier: null,
  travelWork: { bill: "both", perDiem: "travel" },
};

/** "2026-04-20", 4 → the 20th to the 23rd as work days */
const run = (
  first: string,
  count: number,
  type: BillableDay["type"] = "work",
): BillableDay[] =>
  Array.from({ length: count }, (_, i) => {
    const d = new Date(`${first}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return { date: d.toISOString().slice(0, 10), type };
  });

const t = (date: string): BillableDay => ({ date, type: "travel" });
const w = (date: string, overtimeHours?: number): BillableDay => ({
  date,
  type: "work",
  ...(overtimeHours ? { overtimeHours } : {}),
});

interface DemoJob {
  invoiceNumber: string;
  invoiceDate: string;
  showName: string;
  clientName: string;
  status: "draft" | "sent" | "overdue" | "paid";
  terms: InvoiceTerms;
  days: BillableDay[];
  expenses?: { description: string; quantity: number; unitPrice: number }[];
}

const NORTHLIGHT = TOUR.client;
const FOXGLOVE = "Foxglove Pictures";
const STUDIO = "Halden Street Studios";

const JOBS: DemoJob[] = [
  {
    invoiceNumber: "INV-2601",
    invoiceDate: "2026-04-27",
    showName: "Spring tour, week 1",
    clientName: NORTHLIGHT,
    status: "paid",
    terms: TOUR_TERMS,
    days: [t("2026-04-20"), ...run("2026-04-21", 2), { date: "2026-04-23", type: "dark" }, w("2026-04-24", 2), w("2026-04-25"), t("2026-04-26")],
  },
  {
    invoiceNumber: "INV-2602",
    invoiceDate: "2026-05-11",
    showName: "Product launch",
    clientName: STUDIO,
    status: "paid",
    terms: STUDIO_TERMS,
    days: run("2026-05-06", 3),
  },
  {
    invoiceNumber: "INV-2603",
    invoiceDate: "2026-06-08",
    showName: "Harbour Lights, recce",
    clientName: FOXGLOVE,
    status: "paid",
    terms: HARBOUR_TERMS,
    days: [t("2026-06-01"), ...run("2026-06-02", 3), t("2026-06-05")],
  },
  {
    invoiceNumber: "INV-2604",
    invoiceDate: "2026-07-06",
    showName: "Summer festival",
    clientName: NORTHLIGHT,
    status: "paid",
    terms: TOUR_TERMS,
    days: [t("2026-06-25"), w("2026-06-26"), w("2026-06-27", 3), w("2026-06-28", 1), t("2026-06-29")],
  },
  {
    invoiceNumber: "INV-2605",
    invoiceDate: "2026-07-20",
    showName: "Studio pickups",
    clientName: STUDIO,
    status: "paid",
    terms: STUDIO_TERMS,
    days: [w("2026-07-14"), w("2026-07-15", 2)],
  },
  {
    invoiceNumber: "INV-2606",
    invoiceDate: "2026-09-14",
    showName: "Harbour Lights, block 1",
    clientName: FOXGLOVE,
    status: "paid",
    terms: HARBOUR_TERMS,
    days: [t("2026-08-31"), ...run("2026-09-01", 4), w("2026-09-07", 2), ...run("2026-09-08", 3), t("2026-09-11")],
  },
  {
    invoiceNumber: "INV-2607",
    invoiceDate: "2026-09-28",
    showName: "Autumn catalogue",
    clientName: STUDIO,
    status: "paid",
    terms: STUDIO_TERMS,
    days: run("2026-09-22", 2),
  },
  {
    // The hero's job, as the editor bills it there
    invoiceNumber: "INV-2610",
    invoiceDate: "2026-10-19",
    showName: "Harbour Lights Pilot",
    clientName: FOXGLOVE,
    status: "overdue",
    terms: HARBOUR_TERMS,
    days: [...run("2026-10-12", 3), w(OT_DATE, 3), t("2026-10-16")],
  },
  {
    // The week on tour the page walks through
    invoiceNumber: TOUR.invoiceNumber,
    invoiceDate: TOUR.invoiceDate,
    showName: TOUR.job,
    clientName: NORTHLIGHT,
    status: "sent",
    terms: TOUR_TERMS,
    days: TOUR_DAYS,
    expenses: TOUR_EXPENSES,
  },
  {
    invoiceNumber: "INV-2612",
    invoiceDate: "2026-12-07",
    showName: "Christmas campaign",
    clientName: STUDIO,
    status: "sent",
    terms: STUDIO_TERMS,
    days: [w("2026-12-02"), w("2026-12-03", 1), w("2026-12-04")],
  },
  {
    invoiceNumber: "INV-2613",
    invoiceDate: "2026-12-11",
    showName: "Winter arenas, week 1",
    clientName: NORTHLIGHT,
    status: "draft",
    terms: TOUR_TERMS,
    days: [t("2026-12-06"), ...run("2026-12-07", 4)],
  },
];

export const DEMO_INVOICES = JOBS.map((job) => {
  const bill = billDays({
    days: job.days,
    terms: job.terms,
    expenses: job.expenses,
  });
  return {
    id: job.invoiceNumber,
    invoiceNumber: job.invoiceNumber,
    invoiceDate: job.invoiceDate,
    showName: job.showName,
    clientName: job.clientName,
    status: job.status,
    totalAmount: bill.totalAmount,
    days: job.days,
  };
});

const fyInvoices = inTaxYear(DEMO_INVOICES, DEMO_FY);
const fyIssued = issued(fyInvoices);
const paid = fyInvoices.filter((inv) => inv.status === "paid");
const outstanding = fyInvoices.filter(
  (inv) => inv.status === "sent" || inv.status === "overdue",
);

export const demoRevenue = monthlyTotals(fyIssued, DEMO_FY).revenue;
export const demoLanes = buildSchedule(DEMO_INVOICES, DEMO_FY);

/** The stat band's props, worked out as the dashboard works them out */
export const demoStatBand = {
  currency: "GBP",
  yearWords: "this year",
  fyLabel: formatFy(DEMO_FY),
  invoiced: sumOf(fyIssued),
  invoicedCount: fyIssued.length,
  invoicedThisMonth: sumOf(issued(inMonth(fyInvoices, DEMO_TODAY.slice(0, 7)))),
  monthName: "December",
  paid: sumOf(paid),
  paidCount: paid.length,
  // Paid dates aren't part of the demo, so the band doesn't claim any
  paidThisMonth: null,
  outstanding: sumOf(outstanding),
  unpaidCount: outstanding.length,
  overdueCount: outstanding.filter((inv) => inv.status === "overdue").length,
  oldestDays: outstanding.reduce(
    (max, inv) => Math.max(max, daysSinceInvoiced(inv.invoiceDate, DEMO_TODAY)),
    0,
  ),
  average: fyIssued.length ? sumOf(fyIssued) / fyIssued.length : 0,
  // No last year in the demo, so nothing to compare against
  averageChange: null,
  averageAgainst: "this point last year",
  drafts: sumOf(fyInvoices.filter((inv) => inv.status === "draft")),
};
