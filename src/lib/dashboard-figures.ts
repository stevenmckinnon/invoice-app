/**
 * Figures the dashboard shows beside its totals. Pure, so they're tested
 * apart from the page. Callers pass invoices in one currency: nothing here
 * adds pounds to dollars. The money figures take `issued(...)` invoices.
 *
 * Invoice dates are calendar days (see `calendar-date.ts`), read the same in
 * every zone. `today` is the viewer's own date, passed in as "yyyy-mm-dd",
 * so nothing here reads the clock or the time zone.
 */
import {
  type CalendarDay,
  dayParts,
  daysBetween,
  invoiceDay,
  invoiceMonthKey,
  monthKey,
} from "@/lib/calendar-date";
import { fyMonthIndexOfInvoice, fyStartOfInvoice } from "@/lib/tax-year";

type Dated = {
  invoiceDate: Date | string;
  totalAmount: number | string;
};

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * "Invoiced" means it has gone out: sent, paid or overdue. A draft hasn't
 * been sent and a void one was replaced, so neither counts as money
 * anywhere on the dashboard, as in the assistant's totals and the export.
 * Drafts are shown apart, as their own line.
 */
export const countsAsInvoiced = (status: string) =>
  status === "sent" || status === "paid" || status === "overdue";

/** The invoices that count as invoiced */
export const issued = <T extends { status: string }>(list: T[]) =>
  list.filter((inv) => countsAsInvoiced(inv.status));

export const sumOf = (list: { totalAmount: number | string }[]) =>
  list.reduce((sum, inv) => sum + Number(inv.totalAmount), 0);

/** The invoices dated in a tax year */
export const inTaxYear = <T extends Dated>(list: T[], fyStart: number) =>
  list.filter((inv) => fyStartOfInvoice(inv.invoiceDate) === fyStart);

/** The invoices dated in a calendar month, "yyyy-mm" */
export const inMonth = <T extends Dated>(list: T[], month: string) =>
  list.filter((inv) => invoiceMonthKey(inv.invoiceDate) === month);

/** Invoiced in each month of a tax year, April first */
export const monthlyTotals = (list: Dated[], fyStart: number) => {
  const revenue = Array<number>(12).fill(0);
  const count = Array<number>(12).fill(0);
  for (const inv of inTaxYear(list, fyStart)) {
    const i = fyMonthIndexOfInvoice(inv.invoiceDate);
    revenue[i] += Number(inv.totalAmount);
    count[i] += 1;
  }
  return { revenue, count };
};

/**
 * The month of a tax year with the most invoiced: its column in the schedule
 * (0 = April) and the calendar month that column is named after. It reads the
 * schedule's own totals, so 1 to 5 April at the end of the year counts in the
 * last column and never with the April the year began in.
 */
export const bestMonth = (list: Dated[], fyStart: number) => {
  const { revenue } = monthlyTotals(list, fyStart);
  const best = Math.max(...revenue);
  const index = revenue.indexOf(best);
  return {
    index,
    year: index < 9 ? fyStart : fyStart + 1,
    month: (index + 3) % 12,
    revenue: best,
  };
};

/**
 * The amounts invoiced in a tax year up to and including `cutoff`, or the
 * whole year when it's null
 */
export const amountsUpTo = (
  list: Dated[],
  fyStart: number,
  cutoff: CalendarDay | null,
) =>
  inTaxYear(list, fyStart)
    .filter((inv) => !cutoff || invoiceDay(inv.invoiceDate) <= cutoff)
    .map((inv) => Number(inv.totalAmount));

/**
 * The same date a year earlier. 29 February becomes "yyyy-02-29" of a year
 * without one, which still sorts between 28 February and 1 March.
 */
export const sameDayLastYear = (today: CalendarDay): CalendarDay =>
  `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;

/**
 * Invoiced this month so far, and last month up to the same day. Comparing
 * a part-month to a whole one reads as a slump every month until about the
 * 25th.
 */
export const monthToDate = (list: Dated[], today: CalendarDay) => {
  const { year, month, day } = dayParts(today);
  const last = new Date(Date.UTC(year, month - 1, 1));
  const lastYear = last.getUTCFullYear();
  const lastMonth = last.getUTCMonth();
  const daysInLastMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lastStart = `${lastYear}-${pad(lastMonth + 1)}-01`;
  const lastCutoff = `${lastYear}-${pad(lastMonth + 1)}-${pad(Math.min(day, daysInLastMonth))}`;
  const between = (from: CalendarDay, to: CalendarDay) =>
    sumOf(
      list.filter((inv) => {
        const d = invoiceDay(inv.invoiceDate);
        return d >= from && d <= to;
      }),
    );
  return {
    current: between(`${monthKey(today)}-01`, today),
    previous: between(lastStart, lastCutoff),
  };
};

/** Days since an invoice's date, by the calendar */
export const daysSinceInvoiced = (date: Date | string, today: CalendarDay) =>
  daysBetween(invoiceDay(date), today);

type Paid = {
  totalAmount: number;
  status: string;
  paidAt: Date | string | null;
};

/**
 * What was marked paid in the calendar month `now` falls in, by the paid
 * date, not the invoice date: an April invoice paid in November counts in
 * November. Invoices paid before paid dates were recorded have none, so they
 * never count. Void is left out with the rest of the dashboard.
 */
export const paidInMonth = (invoices: Paid[], now: Date) => {
  let amount = 0;
  let count = 0;
  for (const inv of invoices) {
    if (inv.status !== "paid" || !inv.paidAt) continue;
    const paid = new Date(inv.paidAt);
    if (
      paid.getFullYear() !== now.getFullYear() ||
      paid.getMonth() !== now.getMonth() ||
      paid > now
    ) {
      continue;
    }
    amount += Number(inv.totalAmount);
    count += 1;
  }
  return { amount, count };
};

/** The average of a list of totals, or null with nothing to average */
export const averageOf = (amounts: number[]) =>
  amounts.length > 0
    ? amounts.reduce((sum, n) => sum + n, 0) / amounts.length
    : null;
