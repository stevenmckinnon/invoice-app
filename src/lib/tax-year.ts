import {
  type CalendarDay,
  dayParts,
  invoiceDay,
  localDay,
} from "@/lib/calendar-date";

// UK financial (tax) year runs 6 April – 5 April. A date's FY is identified
// by the calendar year it starts in (e.g. 1 Feb 2026 → FY 2025/26).
export const fyStartOfDay = (day: CalendarDay): number => {
  const { year, month, day: date } = dayParts(day);
  const isBeforeApril6 = month < 3 || (month === 3 && date < 6);
  return isBeforeApril6 ? year - 1 : year;
};

// Position within the financial year: 0 = April … 11 = March. 1–5 April
// belongs to the year that's ending, so it lands in that year's last slot.
export const fyMonthIndexOfDay = (day: CalendarDay): number => {
  const { year, month } = dayParts(day);
  return month === 3 && fyStartOfDay(day) < year ? 11 : (month + 9) % 12;
};

/**
 * The tax year of a moment on the viewer's own calendar: "now" decides which
 * year is current. Not for invoice dates, which are UTC calendar days: use
 * `fyStartOfInvoice`.
 */
export const getFyStart = (moment: Date): number =>
  fyStartOfDay(localDay(moment));

/** `getFyStart`'s month slot, for a moment on the viewer's calendar */
export const getFyMonthIndex = (moment: Date): number =>
  fyMonthIndexOfDay(localDay(moment));

/** The tax year an invoice date belongs to, the same in every zone */
export const fyStartOfInvoice = (date: Date | string): number =>
  fyStartOfDay(invoiceDay(date));

/** An invoice date's month slot in its tax year, 0 = April */
export const fyMonthIndexOfInvoice = (date: Date | string): number =>
  fyMonthIndexOfDay(invoiceDay(date));

/**
 * The tax years with invoices in them, plus the current one, newest first.
 * The dashboard's year picker and the Export menu both list these, so they
 * offer the same years as the CSV export's UTC bounds.
 */
export const taxYearsOf = (
  invoiceDates: Array<Date | string>,
  now: Date = new Date(),
): number[] =>
  Array.from(
    new Set([getFyStart(now), ...invoiceDates.map(fyStartOfInvoice)]),
  ).sort((a, b) => b - a);

export const formatFy = (fyStart: number): string =>
  `${fyStart}/${String((fyStart + 1) % 100).padStart(2, "0")}`;
