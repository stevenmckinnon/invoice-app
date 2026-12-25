/**
 * The body `POST /api/invoices` and `PUT /api/invoices/[id]` take, defined
 * once so the two can't drift apart. Every text field has a length limit and
 * every amount an upper bound (`input-limits.ts`), so an absurd value is a
 * 400 that says which field, never a 500 from the database.
 */
import { z } from "zod";

import { invoiceDaysSchema } from "@/lib/day-invoice";
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_EXPENSES,
  MAX_INVOICE_NUMBER_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_QUANTITY,
  MAX_SHORT_TEXT_LENGTH,
  MAX_UNIT_PRICE,
  currencyCode,
  invoiceDateInput,
  isCalendarDate,
  requiredText,
  text,
} from "@/lib/input-limits";
import { parseDate } from "@/lib/utils";

const optionalName = (label: string) => text(label, MAX_NAME_LENGTH).optional();
const optionalShort = (label: string) =>
  text(label, MAX_SHORT_TEXT_LENGTH).optional();

export const customExpenseEntrySchema = z.object({
  id: text("Id", MAX_SHORT_TEXT_LENGTH),
  description: requiredText("Description", MAX_DESCRIPTION_LENGTH),
  quantity: z
    .number("Quantity must be a number.")
    .int("Quantity must be a whole number.")
    .positive("Quantity must be at least 1.")
    .max(
      MAX_QUANTITY,
      `Quantity must be ${MAX_QUANTITY.toLocaleString("en-GB")} or less.`,
    ),
  unitPrice: z
    .number("Unit price must be a number.")
    .nonnegative("Unit price can't be negative.")
    .max(
      MAX_UNIT_PRICE,
      `Unit price must be ${MAX_UNIT_PRICE.toLocaleString("en-GB")} or less.`,
    ),
  // Worked out again by billDays; bounded only so it can't overflow
  cost: z
    .number("Cost must be a number.")
    .nonnegative("Cost can't be negative.")
    .max(MAX_UNIT_PRICE * MAX_QUANTITY, "Cost is too large."),
});

export const invoiceBodySchema = z.object({
  invoiceNumber: requiredText("Invoice number", MAX_INVOICE_NUMBER_LENGTH),
  // A real calendar day; stored exactly as before (`new Date` of the string)
  invoiceDate: invoiceDateInput().transform((s) => new Date(s)),
  showName: requiredText("Job name", MAX_NAME_LENGTH),

  fullName: requiredText("Your name", MAX_NAME_LENGTH),
  email: z
    .email("Email must be an email address.")
    .max(
      MAX_NAME_LENGTH,
      `Email must be ${MAX_NAME_LENGTH} characters or fewer.`,
    ),
  addressLine1: requiredText("Address line 1", MAX_NAME_LENGTH),
  addressLine2: optionalName("Address line 2"),
  city: requiredText("Town or city", MAX_NAME_LENGTH),
  state: optionalName("County or state"),
  postalCode: requiredText("Postcode", MAX_SHORT_TEXT_LENGTH),
  country: requiredText("Country", MAX_NAME_LENGTH),

  clientId: optionalShort("Client"),
  clientName: optionalName("Client name"),
  clientAddress1: optionalName("Client address line 1"),
  clientAddress2: optionalName("Client address line 2"),
  clientCity: optionalName("Client town or city"),
  clientState: optionalName("Client county or state"),
  clientPostalCode: optionalShort("Client postcode"),
  clientCountry: optionalName("Client country"),
  attentionTo: optionalName("Attention to"),

  // Either pair will do (hasBankDetails): a UK invoice needs no IBAN
  iban: optionalShort("IBAN"),
  swiftBic: optionalShort("SWIFT/BIC"),
  accountNumber: optionalShort("Account number"),
  sortCode: optionalShort("Sort code"),
  bankAddress: text("Bank address", MAX_NOTES_LENGTH).optional(),
  dateOfBirth: z
    .string()
    .refine(
      (s) => s === "" || isCalendarDate(s),
      "Date of birth must be a real date, written yyyy-mm-dd.",
    )
    .optional(),
  currency: currencyCode.optional(),

  // The server prices the days from the client's terms
  days: invoiceDaysSchema,
  customExpenseEntries: z
    .array(customExpenseEntrySchema)
    .max(MAX_EXPENSES, `An invoice can have at most ${MAX_EXPENSES} expenses.`),
  status: z.enum(["draft", "sent", "paid", "overdue"]).optional(),
  notes: text("Notes", MAX_NOTES_LENGTH).optional(),
});

/**
 * The columns both routes write from the body. The body is the whole invoice,
 * so an optional field left out is stored as empty: Prisma would read
 * `undefined` as "leave it as it was".
 */
export const invoiceColumns = (parsed: z.infer<typeof invoiceBodySchema>) => ({
  invoiceNumber: parsed.invoiceNumber,
  invoiceDate: parsed.invoiceDate,
  showName: parsed.showName,
  fullName: parsed.fullName,
  email: parsed.email,
  addressLine1: parsed.addressLine1,
  addressLine2: parsed.addressLine2 ?? null,
  city: parsed.city,
  state: parsed.state ?? null,
  postalCode: parsed.postalCode,
  country: parsed.country,
  clientName: parsed.clientName ?? null,
  clientAddress1: parsed.clientAddress1 ?? null,
  clientAddress2: parsed.clientAddress2 ?? null,
  clientCity: parsed.clientCity ?? null,
  clientState: parsed.clientState ?? null,
  clientPostalCode: parsed.clientPostalCode ?? null,
  clientCountry: parsed.clientCountry ?? null,
  attentionTo: parsed.attentionTo ?? null,
  iban: parsed.iban ?? "",
  swiftBic: parsed.swiftBic ?? "",
  accountNumber: parsed.accountNumber ?? null,
  sortCode: parsed.sortCode ?? null,
  bankAddress: parsed.bankAddress ?? null,
  dateOfBirth: parsed.dateOfBirth ? parseDate(parsed.dateOfBirth) : null,
  currency: parsed.currency ?? "GBP",
  notes: parsed.notes ?? null,
});

/** Creating also takes the invoice it corrects or the pencil it confirms */
export const invoiceCreateSchema = invoiceBodySchema.extend({
  // The issued invoice this one replaces; creating it voids the original
  correctsId: z.string().min(1).max(MAX_SHORT_TEXT_LENGTH).optional(),
  // The pencil this invoice confirms; creating it links the two
  holdId: z.string().min(1).max(MAX_SHORT_TEXT_LENGTH).optional(),
});
