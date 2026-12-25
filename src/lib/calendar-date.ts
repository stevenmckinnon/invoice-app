/**
 * An invoice's date is a calendar day, not a moment. The API stores and
 * sends it as midnight UTC of that day ("2026-04-06T00:00:00.000Z"), so
 * reading it with local getters (`getDate`, `getMonth`, `toLocaleDateString`
 * without a zone) puts it on 5 April for anyone west of the UK, and can move
 * it into the previous month or tax year.
 *
 * The rule, in one place: an invoice date is read as its UTC calendar day,
 * a "yyyy-mm-dd" string, and everything else (display, months, tax years) is
 * worked out from that string. Real moments ("now", `paidAt`, `createdAt`)
 * stay on the viewer's own clock: the viewer's today decides which month and
 * tax year is the current one.
 */

/** "yyyy-mm-dd" */
export type CalendarDay = string;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The calendar day of an invoice date, as "yyyy-mm-dd". Takes the API's ISO
 * string, a plain "yyyy-mm-dd", or a Date holding midnight UTC. Empty for
 * something that isn't a date.
 */
export const invoiceDay = (date: Date | string): CalendarDay => {
  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return date;
  }
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "";
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/**
 * A moment as "yyyy-mm-dd" on the viewer's own calendar, today by default.
 * For "now" and other real timestamps, never for an invoice date.
 */
export const localDay = (moment: Date = new Date()): CalendarDay =>
  `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;

/** The parts of a "yyyy-mm-dd": month is 0-based, as in Date */
export const dayParts = (day: CalendarDay) => ({
  year: Number(day.slice(0, 4)),
  month: Number(day.slice(5, 7)) - 1,
  day: Number(day.slice(8, 10)),
});

/** The same day moved on (or back) by whole days, whatever the clocks do */
export const shiftDays = (day: CalendarDay, days: number): CalendarDay =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

/** A month on screen: `month` is 0-based, as in Date */
export type CalendarMonth = { year: number; month: number };

export const shiftMonth = (
  { year, month }: CalendarMonth,
  by: number,
): CalendarMonth => ({
  year: year + Math.floor((month + by) / 12),
  month: (((month + by) % 12) + 12) % 12,
});

/**
 * The moment a calendar day starts in the UK: midnight UTC in winter, an hour
 * earlier in summer. For ranges of real timestamps worked out on the server,
 * whose own clock is UTC. The clocks never change at midnight, so the offset
 * at midnight UTC is the day's own.
 */
export const startOfUkDay = (day: CalendarDay): Date => {
  const midnightUtc = Date.parse(`${day}T00:00:00Z`);
  const ukHour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(midnightUtc),
  );
  return new Date(midnightUtc - ukHour * 3_600_000);
};

/** "yyyy-mm", for bucketing by calendar month */
export const monthKey = (day: CalendarDay) => day.slice(0, 7);

/** The calendar month an invoice counts in, "yyyy-mm" */
export const invoiceMonthKey = (date: Date | string) =>
  monthKey(invoiceDay(date));

/** Whole days from one calendar day to a later one */
export const daysBetween = (from: CalendarDay, to: CalendarDay) => {
  const a = dayParts(from);
  const b = dayParts(to);
  return Math.round(
    (Date.UTC(b.year, b.month, b.day) - Date.UTC(a.year, a.month, a.day)) /
      86_400_000,
  );
};

/**
 * A calendar day, or a day of a month, in words, the same in every zone:
 * formatted in UTC from the UTC midnight of that day.
 */
export const formatDay = (
  day: CalendarDay,
  options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
  },
) => {
  const { year, month, day: date } = dayParts(day);
  return new Date(Date.UTC(year, month, date || 1)).toLocaleDateString(
    "en-GB",
    { ...options, timeZone: "UTC" },
  );
};

/** A month's name ("April", or "Apr" with `month: "short"`) */
export const formatMonth = (
  year: number,
  month: number,
  style: "long" | "short" = "long",
) => formatDay(`${year}-${pad(month + 1)}-01`, { month: style });

/** A calendar's heading: "April 2026" */
export const monthTitle = (year: number, month: number) =>
  `${formatMonth(year, month)} ${year}`;
