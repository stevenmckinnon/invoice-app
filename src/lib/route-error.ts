/**
 * One way for every API route to answer when something goes wrong.
 *
 * A caller's mistake (input that doesn't validate, a body that isn't JSON,
 * days that can't be billed, a number already used) answers 400 with one
 * readable sentence naming the field. Anything else is a fault of ours: it
 * answers 500 with a fixed message, is logged, and is sent to Sentry by hand,
 * because a caught error never reaches `onRequestError`
 * (`src/instrumentation.ts`). The report is flushed before answering, since a
 * serverless function can be frozen as soon as it responds.
 */
import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { BillingError } from "@/lib/billing";
import {
  duplicateInvoiceNumberMessage,
  isDuplicateInvoiceNumberError,
} from "@/lib/invoice-number";

export const INVALID_JSON_MESSAGE = "The request body isn't valid JSON.";

/**
 * A refusal the route decides on itself, with its own status and message,
 * thrown from deep inside a handler (a photo sharp can't read, say).
 */
export class RequestError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "RequestError";
  }
}

/** Reads a JSON body, refusing one that doesn't parse (or is empty) */
export const readJson = async (req: Request): Promise<unknown> => {
  const raw = await req.text();
  try {
    return JSON.parse(raw);
  } catch {
    throw new RequestError(INVALID_JSON_MESSAGE);
  }
};

/** What each field is called on screen */
const FIELD_LABELS: Record<string, string> = {
  invoiceNumber: "Invoice number",
  invoiceDate: "Invoice date",
  showName: "Job name",
  fullName: "Your name",
  name: "Name",
  firstName: "First name",
  lastName: "Last name",
  email: "Email",
  addressLine1: "Address line 1",
  addressLine2: "Address line 2",
  city: "Town or city",
  state: "County or state",
  postalCode: "Postcode",
  country: "Country",
  clientId: "Client",
  clientName: "Client name",
  clientAddress1: "Client address line 1",
  clientAddress2: "Client address line 2",
  clientCity: "Client town or city",
  clientState: "Client county or state",
  clientPostalCode: "Client postcode",
  clientCountry: "Client country",
  attentionTo: "Attention to",
  iban: "IBAN",
  swiftBic: "SWIFT/BIC",
  accountNumber: "Account number",
  sortCode: "Sort code",
  bankAddress: "Bank address",
  dateOfBirth: "Date of birth",
  currency: "Currency",
  days: "Days",
  date: "Date",
  type: "Day type",
  alsoTravel: "Travel on the day",
  direction: "Travel direction",
  overtimeHours: "Overtime hours",
  customExpenseEntries: "Expenses",
  expenses: "Expenses",
  description: "Description",
  quantity: "Quantity",
  unitPrice: "Unit price",
  cost: "Cost",
  status: "Status",
  notes: "Notes",
  dayRate: "Day rate",
  perDiemWork: "Work per diem",
  perDiemTravel: "Travel per diem",
  overtimeTierHours: "Overtime tier hours",
  overtimeFirstRate: "First overtime rate",
  overtimeAfterRate: "Later overtime rate",
  travelWorkBill: "Travel and work billing",
  travelWorkPerDiem: "Travel and work per diem",
  sessionId: "Session",
  ids: "Invoices",
  invoiceId: "Invoice",
  correctsId: "Invoice to correct",
  holdId: "Pencil",
  dates: "Dates",
  rank: "Pencil rank",
  messages: "Messages",
};

/** What one item of a list is called, for "Day 3 date" */
const ITEM_LABELS: Record<string, string> = {
  days: "Day",
  customExpenseEntries: "Expense",
  expenses: "Expense",
  dates: "Date",
  ids: "Invoice",
  messages: "Message",
};

const humanise = (key: string) => {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const labelOf = (key: string) => FIELD_LABELS[key] ?? humanise(key);

/** "Day 3 date", "Expense 1 unit price", "Job name", or null for the body */
export const fieldLabel = (path: ReadonlyArray<PropertyKey>): string | null => {
  const parts: string[] = [];
  path.forEach((segment, i) => {
    if (typeof segment === "number") {
      const parent = path[i - 1];
      const item =
        typeof parent === "string"
          ? (ITEM_LABELS[parent] ?? labelOf(parent))
          : "Item";
      // The list's own name gives way to the item's: "Day 3", not "Days Day 3"
      if (typeof parent === "string") parts.pop();
      parts.push(`${item} ${segment + 1}`);
    } else if (typeof segment === "string") {
      parts.push(
        parts.length ? labelOf(segment).toLowerCase() : labelOf(segment),
      );
    }
  });
  // Acronyms keep their capitals mid-sentence
  return parts.length
    ? parts
        .join(" ")
        .replace(/\biban\b/g, "IBAN")
        .replace(/\bswift\/bic\b/g, "SWIFT/BIC")
    : null;
};

const TYPE_NAMES: Record<string, string> = {
  string: "text",
  number: "a number",
  int: "a whole number",
  boolean: "true or false",
  array: "a list",
  object: "an object",
  date: "a date",
};

const grouped = (n: unknown) =>
  typeof n === "number" || typeof n === "bigint"
    ? n.toLocaleString("en-GB")
    : String(n);

/**
 * One Zod issue as one plain sentence. A message written for people (it ends
 * in a full stop) is used as it is; Zod's own wording is replaced.
 */
export const issueMessage = (issue: ZodError["issues"][number]): string => {
  const label = fieldLabel(issue.path);
  const message = (issue.message ?? "").trim();
  if (/[.!?]$/.test(message)) {
    // Say which item of a list it is: "Day 3: date must be a real date…"
    const lastIndex = issue.path.findLastIndex((s) => typeof s === "number");
    const item =
      lastIndex >= 0 ? fieldLabel(issue.path.slice(0, lastIndex + 1)) : null;
    if (!item) return message;
    const lowered = /^[A-Z][a-z]/.test(message)
      ? message.charAt(0).toLowerCase() + message.slice(1)
      : message;
    return `${item}: ${lowered}`;
  }

  if (!label) {
    if (issue.code === "invalid_type") {
      return "The request body must be a JSON object.";
    }
    return message
      ? `${message.charAt(0).toUpperCase()}${message.slice(1)}.`
      : "The request isn't valid.";
  }

  switch (issue.code) {
    case "invalid_type": {
      if (/received undefined$/.test(message)) return `${label} is required.`;
      const expected =
        TYPE_NAMES[String(issue.expected)] ?? String(issue.expected);
      return `${label} must be ${expected}.`;
    }
    case "too_big": {
      const max = grouped(issue.maximum);
      if (issue.origin === "string") {
        return `${label} must be ${max} characters or fewer.`;
      }
      if (issue.origin === "array" || issue.origin === "set") {
        return `${label} can have at most ${max} items.`;
      }
      return issue.inclusive === false
        ? `${label} must be less than ${max}.`
        : `${label} must be ${max} or less.`;
    }
    case "too_small": {
      const min = grouped(issue.minimum);
      if (issue.origin === "string") {
        return Number(issue.minimum) <= 1
          ? `${label} is required.`
          : `${label} must be at least ${min} characters.`;
      }
      if (issue.origin === "array" || issue.origin === "set") {
        return Number(issue.minimum) <= 1
          ? `${label} needs at least one item.`
          : `${label} needs at least ${min} items.`;
      }
      if (Number(issue.minimum) === 0) {
        return issue.inclusive === false
          ? `${label} must be more than 0.`
          : `${label} can't be negative.`;
      }
      return issue.inclusive === false
        ? `${label} must be more than ${min}.`
        : `${label} must be at least ${min}.`;
    }
    case "invalid_value":
      return `${label} must be one of: ${issue.values.map(String).join(", ")}.`;
    case "invalid_format":
      return issue.format === "email"
        ? `${label} must be an email address.`
        : `${label} isn't in the right format.`;
    case "not_multiple_of":
      return `${label} must be a multiple of ${grouped(issue.divisor)}.`;
    case "unrecognized_keys":
      return `${label} has a field it doesn't take: ${issue.keys.join(", ")}.`;
    case "custom":
      return message
        ? `${label}: ${message.charAt(0).toLowerCase()}${message.slice(1)}.`
        : `${label} isn't valid.`;
    default:
      return `${label} isn't valid.`;
  }
};

/** The first problem with the input, as one sentence */
export const zodMessage = (err: ZodError) =>
  err.issues.length ? issueMessage(err.issues[0]) : "The request isn't valid.";

/**
 * What to tell the caller when the failure is theirs to fix, with its status.
 * Null for everything else, which is a fault of ours.
 */
const callerMistake = (
  err: unknown,
  invoiceNumber?: string,
): { message: string; status: number } | null => {
  if (err instanceof RequestError) {
    return { message: err.message, status: err.status };
  }
  if (isDuplicateInvoiceNumberError(err)) {
    return {
      message: duplicateInvoiceNumberMessage(invoiceNumber ?? ""),
      status: 400,
    };
  }
  if (err instanceof ZodError) return { message: zodMessage(err), status: 400 };
  if (err instanceof BillingError) return { message: err.message, status: 400 };
  return null;
};

/**
 * The response for an error caught in a route handler. A caller's mistake
 * answers 400 (or the `RequestError`'s own status) with the reason; anything
 * else answers 500 with `fallback` alone, so database and runtime errors
 * never reach the client, and is reported.
 */
export const routeError = async (
  err: unknown,
  { fallback, invoiceNumber }: { fallback: string; invoiceNumber?: string },
) => {
  const mistake = callerMistake(err, invoiceNumber);
  if (mistake !== null) {
    return NextResponse.json(
      { error: mistake.message },
      { status: mistake.status },
    );
  }
  // A Prisma error is logged by name and code only: its message can quote the
  // row, and the row can carry bank details
  const isPrisma = err instanceof Error && err.name.startsWith("PrismaClient");
  const code =
    isPrisma && "code" in err
      ? ` ${String((err as { code: unknown }).code)}`
      : "";
  console.error(fallback, isPrisma ? `${err.name}${code}` : err);
  Sentry.captureException(err);
  await Sentry.flush(2000);
  return NextResponse.json({ error: fallback }, { status: 500 });
};
