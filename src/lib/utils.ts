import { createCn } from "cn/config";

import { formatDay, invoiceDay, localDay } from "@/lib/calendar-date";

/**
 * Class merging that knows the design system's own type sizes, radii and
 * shadows. Without this
 * `text-label` and friends are taken for colours, so `cn("text-label",
 * "text-foreground-2")` silently drops the size. Add a new `text-*` size
 * from globals.css here too.
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "hero",
            "figure",
            "title",
            "heading",
            "label",
            "caption",
            "micro",
          ],
        },
      ],
      rounded: [{ rounded: ["surface", "panel", "control", "tile", "mark"] }],
      shadow: [{ shadow: ["surface", "raised", "float", "control", "button"] }],
    },
  },
});

/**
 * Where to send the user after sign-in. Only same-origin paths are allowed —
 * "//host" and "/\host" are protocol-relative to browsers, and anything
 * absolute could be another site or a javascript: URL. Control characters are
 * refused too, since browsers drop some of them before parsing.
 */
export const safeCallbackUrl = (
  value: string | null | undefined,
  fallback = "/dashboard",
): string => {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return fallback;
  }
  // Browsers strip tab, CR and LF from URLs, so "/\t/host" becomes "//host"
  return /[\\\u0000-\u001F\u007F]/.test(value) ? fallback : value;
};

// Helper to parse date strings without timezone shift
export const parseDate = (date: string | Date): Date => {
  if (date instanceof Date) return date;
  return new Date(date + "T12:00:00");
};

// Shared display formatters so amounts and dates render identically on every page
const currencyFormatters = new Map<string, Intl.NumberFormat>();

const getCurrencyFormatter = (currency: string, decimals: number) => {
  const key = `${currency}:${decimals}`;
  let fmt = currencyFormatters.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    currencyFormatters.set(key, fmt);
  }
  return fmt;
};

export const formatCurrency = (
  amount: number,
  currency: string = "GBP",
  { decimals = 2 }: { decimals?: number } = {},
): string => getCurrencyFormatter(currency, decimals).format(amount);

/**
 * Totals per currency, largest first. Amounts in different currencies are
 * never added together — there's no rate that makes £ + $ one number.
 */
export const sumByCurrency = (
  invoices: { currency: string; totalAmount: number | string }[],
): { currency: string; amount: number }[] => {
  const totals = new Map<string, number>();
  for (const inv of invoices) {
    totals.set(
      inv.currency,
      (totals.get(inv.currency) ?? 0) + Number(inv.totalAmount),
    );
  }
  return [...totals.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => b.amount - a.amount);
};

/** "£14,022.50 + $1,200.00", or a single amount when there's one currency */
export const formatCurrencyTotals = (
  invoices: { currency: string; totalAmount: number | string }[],
  fallbackCurrency = "GBP",
): string => {
  const totals = sumByCurrency(invoices);
  if (totals.length === 0) return formatCurrency(0, fallbackCurrency);
  return totals
    .map(({ currency, amount }) => formatCurrency(amount, currency))
    .join(" + ");
};

/**
 * A date as yyyy-mm-dd on the viewer's own calendar, today by default.
 *
 * Not `toISOString().slice(0, 10)`: that is the date in UTC, which during
 * British Summer Time is still yesterday until 1am, so an invoice started
 * just after midnight on 6 April would land in the previous tax year.
 */
export const localDateString = localDay;

/**
 * An invoice date as "6 Apr 2026". Invoice dates are calendar days stored at
 * midnight UTC, so this reads the UTC day: the same date in every zone, as
 * the PDF and the export print it. Not for real timestamps like `paidAt`.
 */
export const formatDate = (date: Date | string): string => {
  const day = invoiceDay(date);
  return day ? formatDay(day) : "Invalid date";
};

/**
 * Time-of-day greeting for the dashboard header.
 *
 * Reads the *viewer's* clock, which can differ from the server's by enough to
 * flip morning/afternoon — whatever renders this needs suppressHydrationWarning.
 * Falls back to "Good morning" when there's no name, since a bare "Morning"
 * reads oddly as a heading on its own.
 */
export const getGreeting = (firstName?: string | null): string => {
  const hour = new Date().getHours();
  const partOfDay = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";

  return firstName
    ? `${partOfDay[0].toUpperCase()}${partOfDay.slice(1)}, ${firstName}`
    : `Good ${partOfDay}`;
};
