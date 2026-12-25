import { tool } from "ai";
import { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import {
  type BillableDay,
  BillingError,
  type InvoiceTerms,
  termsFromClient,
} from "@/lib/billing";
import {
  clearBilling,
  dayBillingWrites,
  lockDraft,
  parseStoredTerms,
  storedToBillable,
} from "@/lib/day-invoice";
import { prisma } from "@/lib/db";
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_EXPENSES,
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_QUANTITY,
  MAX_RATE,
  MAX_SHORT_TEXT_LENGTH,
  MAX_UNIT_PRICE,
  isCalendarDate,
} from "@/lib/input-limits";
import {
  generateNextInvoiceNumber,
  isDuplicateInvoiceNumberError,
} from "@/lib/invoice-number";
import { type ProfileFields, profileGaps } from "@/lib/profile-readiness";
import { formatCurrency } from "@/lib/utils";

/** Dates reach Prisma via `new Date()`, so anything looser becomes Invalid Date */
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Must be an ISO date (YYYY-MM-DD)")
  .refine(isCalendarDate, "Must be a real ISO date (YYYY-MM-DD)");

/** The same length limits the invoice routes apply (input-limits.ts) */
const name = () => z.string().max(MAX_NAME_LENGTH);
const short = () => z.string().max(MAX_SHORT_TEXT_LENGTH);

/**
 * Everything the tools need from the request that made them. Kept as plain data
 * so a test can build one without faking a Request or a session.
 */
export interface InvoiceToolContext {
  userId: string;
  email: string;
  /** The user profile fields that get copied onto every invoice */
  user: {
    fullName: string | null;
    name: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    country: string | null;
    iban: string | null;
    swiftBic: string | null;
    accountNumber: string | null;
    sortCode: string | null;
    bankAddress: string | null;
  } | null;
  profileComplete: boolean;
  currency: string;
}

/** What the tools need of the user, for the chat route and the connector */
export const profileSelect = {
  fullName: true,
  name: true,
  email: true,
  currency: true,
  addressLine1: true,
  addressLine2: true,
  city: true,
  state: true,
  postalCode: true,
  country: true,
  iban: true,
  swiftBic: true,
  accountNumber: true,
  sortCode: true,
  bankAddress: true,
} as const;

/** The profile fields every invoice copies; without them one can't be made */
export const isProfileComplete = (user: ProfileFields | null) =>
  profileGaps(user).length === 0;

const daySchema = z.object({
  date: isoDate.describe("The calendar date"),
  type: z
    .enum(["work", "travel", "dark"])
    .describe(
      "work: a shoot or show day. travel: a day spent travelling. dark: a paid day with no work (a hold or rest day away from home). A day off is simply left out.",
    ),
  alsoTravel: z
    .enum(["out", "home"])
    .optional()
    .describe(
      "Work days only, when the user also travelled that day: 'out' = flew in before work, 'home' = flew home after wrap. The client's terms decide how it bills.",
    ),
  overtimeHours: z
    .number()
    .positive()
    .max(14)
    .optional()
    .describe(
      "Work days only: overtime hours past a 10-hour day, as the user states them. Never split them into rates: the client's terms do that.",
    ),
});

const expenseSchema = z.object({
  description: z.string().min(1).max(MAX_DESCRIPTION_LENGTH),
  quantity: z.number().int().positive().max(MAX_QUANTITY).default(1),
  unitPrice: z
    .number()
    .nonnegative()
    .max(MAX_UNIT_PRICE)
    .describe("Price per unit in the user's currency"),
});

/**
 * The tool input schemas, named so tests can exercise them directly: `tool()`
 * widens `inputSchema` to a shape without Zod's methods on it.
 *
 * These are the guardrail. Every constraint here is one the model cannot
 * violate, versus a line in the system prompt it can simply not follow.
 */
export const createInvoiceDraftInput = z.object({
  showName: name().min(1).describe("Project or show name"),
  invoiceDate: isoDate.describe("Invoice date"),
  clientId: short()
    .optional()
    .describe(
      "ID of a saved client. Their saved rates and terms price the invoice.",
    ),
  rates: z
    .object({
      dayRate: z.number().positive().max(MAX_RATE),
      perDiemTravel: z.number().nonnegative().max(MAX_RATE).optional(),
      perDiemWork: z.number().nonnegative().max(MAX_RATE).optional(),
    })
    .optional()
    .describe(
      "Only for a client who isn't saved: the day rate and per diems the user gives you. Never guess them.",
    ),
  clientName: name()
    .optional()
    .describe("Client name, for an unsaved client"),
  clientAddress1: name().optional(),
  clientCity: name().optional(),
  clientPostalCode: short().optional(),
  clientCountry: name().optional(),
  attentionTo: name().optional().describe("Contact person at the client"),
  days: z
    .array(daySchema)
    .min(1)
    .max(366)
    .describe(
      'Every billed date of the job, one entry per date. Work out real dates from what the user says ("Tuesday to Friday" is four entries).',
    ),
  expenses: z
    .array(expenseSchema)
    .max(MAX_EXPENSES)
    .optional()
    .describe(
      "Anything the user paid for (taxis, fuel, kit hire) and any fixed fees",
    ),
  notes: z.string().max(MAX_NOTES_LENGTH).optional(),
  holdId: short()
    .optional()
    .describe(
      "ID of the pencil this invoice confirms (from the Diary). The job becomes confirmed and is linked to this draft. Its client is used, so clientId can be left out.",
    ),
});

export const updateInvoiceDraftInput = z.object({
  invoiceId: short().min(1),
  showName: name().min(1).optional(),
  invoiceDate: isoDate.optional(),
  attentionTo: name().optional(),
  days: z
    .array(daySchema)
    .min(1)
    .max(366)
    .optional()
    .describe(
      "Replaces every day on the invoice if provided: include all of them, not only the changed ones. Omit to leave the days alone.",
    ),
  expenses: z
    .array(expenseSchema)
    .max(MAX_EXPENSES)
    .optional()
    .describe(
      "Replaces every expense if provided: include all you want kept. Omit to leave them alone.",
    ),
  notes: z.string().max(MAX_NOTES_LENGTH).optional(),
});

/**
 * Reads what the model meant rather than refusing it: "travelled out" on a
 * travel day is just that travel day's direction. (A live test had the model
 * mark the outbound flight this way, get refused, and retry.) Anything else
 * that doesn't fit, like travel on a dark day, still reaches billDays and is
 * refused with a reason.
 */
const normaliseDays = (days: z.infer<typeof daySchema>[]): BillableDay[] =>
  days.map(({ alsoTravel, ...day }) =>
    day.type === "travel"
      ? { ...day, ...(alsoTravel && { direction: alsoTravel }) }
      : { ...day, ...(alsoTravel && { alsoTravel }) },
  );

/** The pencil was confirmed or released between the check and the insert */
class PencilTaken extends Error {}

/** "4 travel, 2 work, 1 dark, 2h overtime", for the model to confirm back */
const describeDays = (days: BillableDay[]) => {
  const count = (type: BillableDay["type"]) =>
    days.filter((d) => d.type === type).length;
  const overtime = days.reduce((sum, d) => sum + (d.overtimeHours ?? 0), 0);
  return [
    count("travel") && `${count("travel")} travel`,
    count("work") && `${count("work")} work`,
    count("dark") && `${count("dark")} dark`,
    overtime && `${overtime}h overtime`,
  ]
    .filter(Boolean)
    .join(", ");
};

/**
 * The assistant's two invoice tools. They live here rather than inline in the
 * route handler so their `execute` can be called directly from a test: the
 * guards inside them are the only thing standing between a bad tool call and a
 * wrong invoice.
 *
 * Both build invoices from dated days and price them with `billDays`, the same
 * as the editor and the API, so a chat draft opens in the calendar editor.
 */
export const buildInvoiceTools = ({
  userId,
  email,
  user,
  profileComplete,
  currency,
}: InvoiceToolContext) => ({
  createInvoiceDraft: tool({
    description:
      "Create a draft invoice from the dates of a job. Call it once you have a project name, a date, a client (saved, or the rates for an unsaved one) and the days worked. The user's profile details are added automatically.",
    inputSchema: createInvoiceDraftInput,
    execute: async ({
      showName,
      invoiceDate,
      clientId,
      rates,
      clientName,
      clientAddress1,
      clientCity,
      clientPostalCode,
      clientCountry,
      attentionTo,
      days,
      expenses,
      notes,
      holdId,
    }) => {
      if (!profileComplete) {
        return {
          error:
            "User profile is incomplete. Please visit /profile to add your address and banking details before creating invoices.",
        };
      }

      // A pencil being confirmed brings its client with it
      const hold = holdId
        ? await prisma.hold.findFirst({
            where: { id: holdId, userId },
            select: { id: true, invoiceId: true, clientId: true },
          })
        : null;
      if (holdId && !hold) {
        return { error: `No pencil with id "${holdId}".` };
      }
      if (hold?.invoiceId) {
        return {
          error: "This pencil is already confirmed: it has an invoice.",
        };
      }
      if (hold && clientId && clientId !== hold.clientId) {
        return {
          error:
            "That pencil is for a different client. Leave clientId out to use the pencil's client, or change the pencil first.",
        };
      }
      clientId = clientId ?? hold?.clientId;

      const client = clientId
        ? await prisma.client.findFirst({ where: { id: clientId, userId } })
        : null;
      if (clientId && !client) {
        return {
          error: `No saved client with id "${clientId}". Use an id from the saved client list, or omit clientId and pass the client's name and rates.`,
        };
      }

      // A saved client's own terms, or the rates given for a one-off client
      let terms: InvoiceTerms | null;
      if (client) {
        terms = termsFromClient(client);
        if (!terms) {
          return {
            error: `${client.name} has no day rate saved. Ask the user for it, or to add it to the client, before creating the invoice.`,
          };
        }
      } else if (rates) {
        terms = {
          dayRate: rates.dayRate,
          perDiem: {
            travel: rates.perDiemTravel ?? 0,
            work: rates.perDiemWork ?? 0,
          },
          overtimeTier: null,
          travelWork: { bill: "both", perDiem: "travel" },
        };
      } else {
        return {
          error:
            "No rates to price the days. Pass the clientId of a saved client, or the rates the user gives you for an unsaved one.",
        };
      }

      let billing: ReturnType<typeof dayBillingWrites>;
      try {
        billing = dayBillingWrites(normaliseDays(days), terms, expenses ?? []);
      } catch (err) {
        if (err instanceof BillingError) return { error: err.message };
        throw err;
      }

      const draftData = (invoiceNumber: string) =>
        ({
          userId,
          clientId: client?.id ?? null,
          invoiceNumber,
          invoiceDate: new Date(invoiceDate),
          showName,
          fullName: user!.fullName ?? user!.name ?? "",
          email,
          addressLine1: user!.addressLine1!,
          addressLine2: user?.addressLine2 ?? undefined,
          city: user!.city!,
          state: user?.state ?? undefined,
          postalCode: user!.postalCode!,
          country: user!.country!,
          clientName: client?.name ?? clientName ?? undefined,
          clientAddress1: client?.addressLine1 ?? clientAddress1 ?? undefined,
          clientAddress2: client?.addressLine2 ?? undefined,
          clientCity: client?.city ?? clientCity ?? undefined,
          clientState: client?.state ?? undefined,
          clientPostalCode: client?.postalCode ?? clientPostalCode ?? undefined,
          clientCountry: client?.country ?? clientCountry ?? undefined,
          attentionTo: attentionTo ?? client?.attentionTo ?? undefined,
          // Either bank pair may be empty: isProfileComplete checked one is whole
          iban: user?.iban ?? "",
          swiftBic: user?.swiftBic ?? "",
          accountNumber: user?.accountNumber ?? undefined,
          sortCode: user?.sortCode ?? undefined,
          bankAddress: user?.bankAddress ?? undefined,
          currency,
          // Legacy columns the schema still requires; nothing reads them
          regularRate: 0,
          overtimeRate: 0,
          perDiemRate: 0,
          travelDayRate: 0,
          status: "draft",
          notes: notes ?? undefined,
          ...billing,
        }) satisfies Prisma.InvoiceUncheckedCreateInput;

      // With a pencil, the draft and the link are one step: a pencil confirmed
      // by something else in the meantime takes the draft back with it
      const createDraft = (invoiceNumber: string) =>
        prisma.$transaction(async (tx) => {
          const draft = await tx.invoice.create({
            data: draftData(invoiceNumber),
            select: { id: true, invoiceNumber: true, totalAmount: true },
          });
          if (hold) {
            const linked = await tx.hold.updateMany({
              where: { id: hold.id, userId, invoiceId: null },
              data: { invoiceId: draft.id },
            });
            if (linked.count === 0) throw new PencilTaken();
          }
          return draft;
        });

      // The next number is picked before the insert, so another draft created
      // in the same moment can take it first; pick again rather than fail
      let invoice: Awaited<ReturnType<typeof createDraft>> | undefined;
      for (let attempt = 0; !invoice; attempt++) {
        try {
          invoice = await createDraft(await generateNextInvoiceNumber(userId));
        } catch (err) {
          if (err instanceof PencilTaken) {
            return { error: "This pencil was confirmed or released just now." };
          }
          if (!isDuplicateInvoiceNumberError(err) || attempt >= 2) throw err;
        }
      }

      return {
        success: true,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        days: describeDays(days),
        total: formatCurrency(Number(invoice.totalAmount), currency),
        ...(hold && { confirmedPencil: true }),
      };
    },
  }),

  updateInvoiceDraft: tool({
    description:
      "Correct a draft invoice: its name, date, contact, notes, days or expenses. Days and expenses replace what's there, so send the full set.",
    inputSchema: updateInvoiceDraftInput,
    execute: async ({
      invoiceId,
      showName,
      invoiceDate,
      attentionTo,
      days,
      expenses,
      notes,
    }) => {
      const scalars = {
        ...(showName && { showName }),
        ...(invoiceDate && { invoiceDate: new Date(invoiceDate) }),
        ...(attentionTo !== undefined && { attentionTo }),
        ...(notes !== undefined && { notes }),
      };

      // Locked before it's read, and read inside the transaction: whichever
      // of days and expenses wasn't sent is taken from the stored rows, so
      // two updates at once must each see the other's
      return prisma.$transaction(async (tx) => {
        const isDraft = await lockDraft(tx, invoiceId, userId);
        const existing = await tx.invoice.findFirst({
          where: { id: invoiceId, userId },
          select: {
            status: true,
            currency: true,
            terms: true,
            totalAmount: true,
            days: true,
            customExpenseEntries: true,
          },
        });
        if (!existing) {
          return { error: "Invoice not found or does not belong to you." };
        }
        if (!isDraft) {
          return {
            error: `This invoice is ${existing.status}, so it can't be edited here. Only drafts can. A mistake on it is fixed by issuing a corrected invoice from its page in the app.`,
          };
        }

        // Invoices made before days were recorded are never converted
        const terms = parseStoredTerms(existing.terms);
        if (!terms) {
          return {
            error:
              "This invoice was made before days were recorded, so it can't be edited here. Offer to create a new draft with createInvoiceDraft instead.",
          };
        }

        if (!days && !expenses) {
          await tx.invoice.update({
            where: { id: invoiceId },
            data: scalars,
          });
          return {
            success: true,
            invoiceId,
            total: formatCurrency(
              Number(existing.totalAmount),
              existing.currency,
            ),
          };
        }

        // The bill is always worked out from the full set, at the invoice's
        // own terms
        const nextDays = days
          ? normaliseDays(days)
          : storedToBillable(existing.days);
        const nextExpenses =
          expenses ??
          existing.customExpenseEntries.map((e) => ({
            description: e.description,
            quantity: e.quantity,
            unitPrice: Number(e.unitPrice),
          }));

        let billing: ReturnType<typeof dayBillingWrites>;
        try {
          billing = dayBillingWrites(nextDays, terms, nextExpenses);
        } catch (err) {
          if (err instanceof BillingError) return { error: err.message };
          throw err;
        }

        await clearBilling(tx, invoiceId);
        await tx.invoice.update({
          where: { id: invoiceId },
          data: { ...scalars, ...billing },
        });

        return {
          success: true,
          invoiceId,
          days: describeDays(nextDays),
          total: formatCurrency(billing.totalAmount, existing.currency),
        };
      });
    },
  }),
});
