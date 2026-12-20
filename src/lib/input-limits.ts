/**
 * Limits and field schemas every API route and assistant tool shares, so a
 * job name, a rate or a date is refused the same way wherever it arrives:
 * the web, the iOS app, the chat tools or the MCP connector.
 *
 * Every refusal is one plain sentence naming the field, because
 * `routeError` (`route-error.ts`) passes a message ending in a full stop
 * straight to the caller.
 */
import { z } from "zod";

/** Names, address lines and the job name */
export const MAX_NAME_LENGTH = 200;
/** Bank details, postcodes, sort codes: short by nature */
export const MAX_SHORT_TEXT_LENGTH = 100;
/** Notes and the bank's address */
export const MAX_NOTES_LENGTH = 5000;
export const MAX_INVOICE_NUMBER_LENGTH = 50;
/** An expense's description */
export const MAX_DESCRIPTION_LENGTH = 500;

/** A client's day rate or per diem */
export const MAX_RATE = 100_000;
/** One expense's unit price */
export const MAX_UNIT_PRICE = 1_000_000;
/** One expense's quantity */
export const MAX_QUANTITY = 10_000;
/** Expense lines on one invoice (the preview route always capped it here) */
export const MAX_EXPENSES = 100;
/** Hours a day before the client's higher overtime rate starts */
export const MAX_TIER_HOURS = 24;

const grouped = (n: number) => n.toLocaleString("en-GB");

/** "Job name is required." when it's missing, "… must be text." otherwise */
const textType = (label: string) =>
  z.string({
    error: (issue) =>
      issue.input === undefined
        ? `${label} is required.`
        : `${label} must be text.`,
  });

/** Free text with a length limit, refused in words */
export const text = (label: string, max: number) =>
  textType(label).max(
    max,
    `${label} must be ${grouped(max)} characters or fewer.`,
  );

/** Free text that has to be filled in */
export const requiredText = (label: string, max: number) =>
  textType(label)
    .min(1, `${label} is required.`)
    .max(max, `${label} must be ${grouped(max)} characters or fewer.`);

/** True for yyyy-mm-dd that names a real day: 2026-02-31 doesn't */
export const isCalendarDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
};

/**
 * A calendar date as yyyy-mm-dd, checked by round trip as the holds routes
 * do, so 2026-02-31 is refused rather than rolled over into March.
 */
export const isoDate = (label: string) =>
  z
    .string()
    .refine(
      isCalendarDate,
      `${label} must be a real date, written yyyy-mm-dd.`,
    );

/**
 * An invoice date: a calendar date, optionally with a time after it (older
 * callers send a full ISO timestamp). The date part must be a real day.
 */
export const invoiceDateInput = (label = "Invoice date") =>
  z
    .string()
    .refine(
      (value) =>
        isCalendarDate(value.slice(0, 10)) &&
        (value.length === 10 ||
          (value[10] === "T" && !Number.isNaN(new Date(value).getTime()))),
      `${label} must be a real date, written yyyy-mm-dd.`,
    );

/** A three-letter currency code that `Intl.NumberFormat` can format */
export const isCurrencyCode = (value: string) => {
  if (!/^[A-Z]{3}$/.test(value)) return false;
  try {
    new Intl.NumberFormat("en-GB", { style: "currency", currency: value });
  } catch {
    return false;
  }
  return (
    typeof Intl.supportedValuesOf !== "function" ||
    Intl.supportedValuesOf("currency").includes(value)
  );
};

export const currencyCode = z
  .string()
  .refine(
    isCurrencyCode,
    "Currency must be a three-letter code such as GBP, EUR or USD.",
  );

/** Digits with an optional decimal part: what a rate may be written as */
const NUMERIC = /^(\d+(\.\d*)?|\.\d+)$/;

/**
 * A client's rate (or overtime tier hours): a number, or a numeric string
 * with spaces around it. "" and null mean "no rate" (null); absent stays
 * undefined. Anything else ("£450", "1,234", "abc", negatives, too big) is
 * refused naming the field, rather than quietly stored as no rate.
 */
export const rateField = (label: string, max = MAX_RATE) =>
  z
    .unknown()
    .transform((value, ctx): number | null | undefined => {
      if (value === undefined) return undefined;
      if (value === null) return null;
      let n: number;
      if (typeof value === "number") {
        n = value;
      } else if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed === "") return null;
        if (trimmed.startsWith("-") && NUMERIC.test(trimmed.slice(1))) {
          n = -Number(trimmed.slice(1));
        } else {
          n = NUMERIC.test(trimmed) ? Number(trimmed) : Number.NaN;
        }
      } else {
        n = Number.NaN;
      }
      if (!Number.isFinite(n)) {
        ctx.addIssue({ code: "custom", message: `${label} must be a number.` });
        return z.NEVER;
      }
      if (n < 0) {
        ctx.addIssue({
          code: "custom",
          message: `${label} can't be negative.`,
        });
        return z.NEVER;
      }
      if (n > max) {
        ctx.addIssue({
          code: "custom",
          message: `${label} must be ${grouped(max)} or less.`,
        });
        return z.NEVER;
      }
      return n;
    })
    // Absent is allowed (and stays undefined); Zod would otherwise insist on
    // a value after the transform
    .optional();
