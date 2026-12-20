import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { termsFromClient } from "@/lib/billing";
import {
  clientTermsSelect,
  dayBillingWrites,
  invoiceDaysSchema,
  parseStoredTerms,
} from "@/lib/day-invoice";
import { prisma } from "@/lib/db";
import { invoiceCreateSchema } from "@/lib/invoice-input";
import {
  canCorrectInvoice,
  paidAtAfter,
  statusesThatCanBecome,
} from "@/lib/invoice-lifecycle";
import { invoiceRouteError } from "@/lib/invoice-route-error";
import {
  BANK_DETAILS_MESSAGE,
  hasBankDetails,
} from "@/lib/profile-readiness";
import { readJson, routeError } from "@/lib/route-error";
import { parseDate } from "@/lib/utils";

export const POST = async (req: NextRequest) => {
  // Kept outside the try so a duplicate-number failure can name it
  let invoiceNumber = "";
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = invoiceCreateSchema.parse(await readJson(req));
    invoiceNumber = parsed.invoiceNumber;
    if (!hasBankDetails(parsed)) {
      return NextResponse.json({ error: BANK_DETAILS_MESSAGE }, { status: 400 });
    }

    // A clientId from another user would link their client to this invoice
    const client = parsed.clientId
      ? await prisma.client.findFirst({
          where: { id: parsed.clientId, userId: session.user.id },
          select: clientTermsSelect,
        })
      : null;
    if (parsed.clientId && !client) {
      return NextResponse.json({ error: "Client not found" }, { status: 400 });
    }

    // Days are priced at the client's rates, so they need a client with a
    // day rate; the terms are copied onto the invoice as it's created
    if (!client) {
      return NextResponse.json(
        { error: "Pick a client: days are billed at the client's rates." },
        { status: 400 },
      );
    }

    const original = parsed.correctsId
      ? await prisma.invoice.findFirst({
          where: { id: parsed.correctsId, userId: session.user.id },
          select: {
            id: true,
            status: true,
            clientId: true,
            terms: true,
            corrections: {
              where: { status: { not: "void" } },
              select: { invoiceNumber: true },
              take: 1,
            },
          },
        })
      : null;
    if (parsed.correctsId && !original) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    if (original && !canCorrectInvoice(original.status)) {
      return NextResponse.json(
        { error: "A draft hasn't gone out yet, so just edit it." },
        { status: 409 },
      );
    }
    if (original?.corrections[0]) {
      return NextResponse.json(
        {
          error: `This invoice has already been replaced by ${original.corrections[0].invoiceNumber}.`,
        },
        { status: 409 },
      );
    }

    const hold = parsed.holdId
      ? await prisma.hold.findFirst({
          where: { id: parsed.holdId, userId: session.user.id },
          select: { id: true, invoiceId: true },
        })
      : null;
    if (parsed.holdId && !hold) {
      return NextResponse.json({ error: "Pencil not found" }, { status: 404 });
    }
    if (hold?.invoiceId) {
      return NextResponse.json(
        { error: "This pencil is already confirmed." },
        { status: 409 },
      );
    }

    // A correction bills at the rates of the invoice it replaces, so raising
    // a client's rate since then can't change what the mistake costs them
    const terms =
      (original?.clientId === parsed.clientId
        ? parseStoredTerms(original?.terms)
        : null) ?? termsFromClient(client);
    if (!terms) {
      return NextResponse.json(
        {
          error:
            "This client has no day rate yet. Add one to the client first.",
        },
        { status: 400 },
      );
    }
    const dayBilling = dayBillingWrites(
      parsed.days,
      terms,
      parsed.customExpenseEntries,
    );

    const pdfInput = {
      ...parsed,
      invoiceDate: parseDate(parsed.invoiceDate),
    };

    // A correction always starts as a draft
    const createdStatus = original ? "draft" : parsed.status || "draft";

    // One transaction: the original can't be voided without its replacement
    const created = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.create({
      data: {
        userId: session.user.id,
        clientId: parsed.clientId,
        correctsId: original?.id,
        invoiceNumber: pdfInput.invoiceNumber,
        invoiceDate: pdfInput.invoiceDate,
        showName: pdfInput.showName,
        fullName: pdfInput.fullName,
        email: pdfInput.email,
        addressLine1: pdfInput.addressLine1,
        addressLine2: pdfInput.addressLine2,
        city: pdfInput.city,
        state: pdfInput.state,
        postalCode: pdfInput.postalCode,
        country: pdfInput.country,
        clientName: pdfInput.clientName,
        clientAddress1: pdfInput.clientAddress1,
        clientAddress2: pdfInput.clientAddress2,
        clientCity: pdfInput.clientCity,
        clientState: pdfInput.clientState,
        clientPostalCode: pdfInput.clientPostalCode,
        clientCountry: pdfInput.clientCountry,
        attentionTo: pdfInput.attentionTo,
        iban: pdfInput.iban ?? "",
        swiftBic: pdfInput.swiftBic ?? "",
        // legacy numeric fields required by schema
        regularHours: 0,
        overtimeHours: 0,
        perDiemDays: 0,
        travelDays: 0,
        regularRate: 0 as unknown as any,
        overtimeRate: 0 as unknown as any,
        perDiemRate: 0 as unknown as any,
        travelDayRate: 0 as unknown as any,
        accountNumber: pdfInput.accountNumber,
        sortCode: pdfInput.sortCode,
        bankAddress: pdfInput.bankAddress,
        dateOfBirth: pdfInput.dateOfBirth
          ? parseDate(pdfInput.dateOfBirth as any)
          : null,
        currency: pdfInput.currency ?? "GBP",
        status: createdStatus,
        // Stamped by the same rule as every other route, so an invoice
        // created as paid counts as paid in its month
        paidAt: paidAtAfter("draft", createdStatus, new Date()),
        notes: pdfInput.notes,
        ...dayBilling,
      },
      select: { id: true, invoiceNumber: true },
      });
      if (original) {
        await tx.invoice.update({
          where: { id: original.id },
          data: { status: "void" },
        });
      }
      if (hold) {
        await tx.hold.update({
          where: { id: hold.id },
          data: { invoiceId: invoice.id },
        });
      }
      return invoice;
    });

    return NextResponse.json(
      { id: created.id, invoiceNumber: created.invoiceNumber },
      { status: 201 },
    );
  } catch (err) {
    return await invoiceRouteError(err, {
      fallback: "Failed to create invoice",
      invoiceNumber,
    });
  }
};

export const GET = async () => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const items = await prisma.invoice.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      invoiceNumber: true,
      invoiceDate: true,
      showName: true,
      clientName: true,
      totalAmount: true,
      currency: true,
      status: true,
      paidAt: true,
      createdAt: true,
      fullName: true,
      // The job's dated days, for the day marks in the list and the
      // dashboard's schedule. Display only: money comes from totalAmount.
      days: {
        orderBy: { date: "asc" },
        select: {
          date: true,
          type: true,
          alsoTravel: true,
          direction: true,
          overtimeHours: true,
        },
      },
    },
  });
  return NextResponse.json(items);
};

const bulkStatusSchema = z.object({
  ids: z
    .array(z.string().min(1).max(100))
    .min(1, "Choose at least one invoice.")
    .max(200, "Change at most 200 invoices at once."),
  status: z.enum(["draft", "sent", "paid", "overdue"]),
});

/**
 * Set the status of several invoices at once (the list's "Mark as paid").
 * One query, scoped to the session user, so ids belonging to someone else
 * are simply not matched rather than needing a check per invoice.
 */
export const PATCH = async (req: NextRequest) => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let parsed;
  try {
    parsed = { data: bulkStatusSchema.parse(await readJson(req)) };
  } catch (err) {
    return await routeError(err, { fallback: "Failed to update invoices" });
  }

  // An invoice that can't make this change is left as it is, and isn't counted.
  // Nor is one already at the status: marking a paid invoice paid again would
  // otherwise move its paid date to today.
  const { status } = parsed.data;
  const { count } = await prisma.invoice.updateMany({
    where: {
      id: { in: parsed.data.ids },
      userId: session.user.id,
      status: {
        in: statusesThatCanBecome(status).filter((from) => from !== status),
      },
    },
    // Every row that moves takes the same paid date: stamped on becoming
    // paid, cleared on leaving it (void never appears here)
    data: { status, paidAt: status === "paid" ? new Date() : null },
  });

  return NextResponse.json({ count });
};
