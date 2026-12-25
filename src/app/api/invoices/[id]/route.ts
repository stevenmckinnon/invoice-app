import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { termsFromClient } from "@/lib/billing";
import {
  clearBilling,
  clientTermsSelect,
  dayBillingWrites,
  invoiceDaysSchema,
  lockDraft,
  parseStoredTerms,
} from "@/lib/day-invoice";
import { prisma } from "@/lib/db";
import { MAX_NOTES_LENGTH, text } from "@/lib/input-limits";
import { invoiceBodySchema } from "@/lib/invoice-input";
import {
  DELETE_REFUSED_MESSAGE,
  INVOICE_STATUS_VALUES,
  LOCKED_BILLING_MESSAGE,
  canChangeStatus,
  canDeleteInvoice,
  isBillingLocked,
  paidAtAfter,
  statusChangeRefusal,
} from "@/lib/invoice-lifecycle";
import { invoiceRouteError } from "@/lib/invoice-route-error";
import {
  BANK_DETAILS_MESSAGE,
  hasBankDetails,
} from "@/lib/profile-readiness";
import { readJson } from "@/lib/route-error";
import { parseDate } from "@/lib/utils";

// What still changes on any invoice, including one whose billing is locked
const invoicePatchSchema = z
  .object({
    status: z.enum(INVOICE_STATUS_VALUES),
    notes: text("Notes", MAX_NOTES_LENGTH).nullable(),
  })
  .partial()
  .refine((v) => v.status !== undefined || v.notes !== undefined, {
    message: "Send a status or notes to update.",
  });

type RouteContext = {
  params: Promise<{ id: string }>;
};

export const PUT = async (req: NextRequest, context: RouteContext) => {
  // Kept outside the try so a duplicate-number failure can name it
  let invoiceNumber = "";
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const params = await context.params;
    const { id } = params;
    const parsed = invoiceBodySchema.parse(await readJson(req));
    invoiceNumber = parsed.invoiceNumber;
    if (!hasBankDetails(parsed)) {
      return NextResponse.json({ error: BANK_DETAILS_MESSAGE }, { status: 400 });
    }

    const pdfInput = {
      ...parsed,
      invoiceDate: parseDate(parsed.invoiceDate),
    };

    // Verify ownership before touching anything — the child rows are keyed
    // only by invoiceId, so deleting first wiped other users' line items
    const existing = await prisma.invoice.findFirst({
      where: { id, userId: session.user.id },
      select: { id: true, clientId: true, terms: true, status: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // Once it has gone out it's a record: only status and notes change,
    // through PATCH
    if (isBillingLocked(existing.status)) {
      return NextResponse.json(
        { error: LOCKED_BILLING_MESSAGE },
        { status: 409 },
      );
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

    // Invoices made before days were recorded are never converted, and
    // their billing is locked: a mistake is fixed with a corrected invoice.
    // Their status and notes still change, through PATCH.
    const storedTerms = parseStoredTerms(existing.terms);
    if (!storedTerms) {
      return NextResponse.json(
        {
          error:
            "This invoice was made before days were recorded, so its billing can't be changed. Issue a corrected invoice instead.",
        },
        { status: 400 },
      );
    }

    // Keep the terms it was priced under; only switching client re-prices
    let terms = storedTerms;
    if (client && parsed.clientId !== existing.clientId) {
      const clientTerms = termsFromClient(client);
      if (!clientTerms) {
        return NextResponse.json(
          {
            error:
              "This client has no day rate yet. Add one to the client first.",
          },
          { status: 400 },
        );
      }
      terms = clientTerms;
    }
    const dayBilling = dayBillingWrites(
      parsed.days,
      terms,
      parsed.customExpenseEntries,
    );

    // Replace the related records and update the invoice atomically, so a
    // failed update can't leave the invoice with its children deleted
    const updated = await prisma.$transaction(async (tx) => {
      if (!(await lockDraft(tx, id, session.user.id))) return null;
      await clearBilling(tx, id);
      // The body is the whole invoice: an optional field left out is empty,
      // not unchanged (Prisma skips `undefined`)
      return tx.invoice.update({
        where: { id, userId: session.user.id },
        data: {
          invoiceNumber: pdfInput.invoiceNumber,
          invoiceDate: pdfInput.invoiceDate,
          showName: pdfInput.showName,
          fullName: pdfInput.fullName,
          email: pdfInput.email,
          addressLine1: pdfInput.addressLine1,
          addressLine2: pdfInput.addressLine2 ?? null,
          city: pdfInput.city,
          state: pdfInput.state ?? null,
          postalCode: pdfInput.postalCode,
          country: pdfInput.country,
          clientId: parsed.clientId,
          clientName: pdfInput.clientName ?? null,
          clientAddress1: pdfInput.clientAddress1 ?? null,
          clientAddress2: pdfInput.clientAddress2 ?? null,
          clientCity: pdfInput.clientCity ?? null,
          clientState: pdfInput.clientState ?? null,
          clientPostalCode: pdfInput.clientPostalCode ?? null,
          clientCountry: pdfInput.clientCountry ?? null,
          attentionTo: pdfInput.attentionTo ?? null,
          iban: pdfInput.iban ?? "",
          swiftBic: pdfInput.swiftBic ?? "",
          accountNumber: pdfInput.accountNumber ?? null,
          sortCode: pdfInput.sortCode ?? null,
          bankAddress: pdfInput.bankAddress ?? null,
          dateOfBirth: pdfInput.dateOfBirth
            ? parseDate(pdfInput.dateOfBirth as any)
            : null,
          currency: pdfInput.currency ?? "GBP",
          status: parsed.status || "draft",
          paidAt: paidAtAfter(
            existing.status,
            parsed.status || "draft",
            new Date(),
          ),
          notes: pdfInput.notes ?? null,
          ...dayBilling,
        },
        select: { id: true, invoiceNumber: true },
      });
    });
    if (!updated) {
      return NextResponse.json(
        { error: LOCKED_BILLING_MESSAGE },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { id: updated.id, invoiceNumber: updated.invoiceNumber },
      { status: 200 },
    );
  } catch (err) {
    return await invoiceRouteError(err, {
      fallback: "Failed to update invoice",
      invoiceNumber,
    });
  }
};

export const DELETE = async (req: NextRequest, context: RouteContext) => {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const params = await context.params;
    const { id } = params;

    // Verify ownership
    const invoice = await prisma.invoice.findUnique({ where: { id } });
    if (!invoice || invoice.userId !== session.user.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (!canDeleteInvoice(invoice.status)) {
      return NextResponse.json(
        { error: DELETE_REFUSED_MESSAGE },
        { status: 409 },
      );
    }

    await prisma.invoice.delete({ where: { id } });
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err) {
    return await invoiceRouteError(err, { fallback: "Failed to delete invoice" });
  }
};

export const GET = async (req: NextRequest, context: RouteContext) => {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const params = await context.params;
    const { id } = params;

    const invoice = await prisma.invoice.findUnique({
      where: { id, userId: session.user.id },
      include: {
        items: true,
        overtimeEntries: true,
        customExpenseEntries: true,
        days: { orderBy: { date: "asc" } },
        corrects: { select: { id: true, invoiceNumber: true } },
        corrections: {
          select: { id: true, invoiceNumber: true, status: true },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    return NextResponse.json(invoice);
  } catch (err) {
    return await invoiceRouteError(err, { fallback: "Failed to fetch invoice" });
  }
};

export const PATCH = async (req: NextRequest, context: RouteContext) => {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const params = await context.params;
    const { id } = params;
    // Unvalidated, any string was written straight into status
    const parsed = { data: invoicePatchSchema.parse(await readJson(req)) };

    // Verify ownership
    const invoice = await prisma.invoice.findUnique({ where: { id } });
    if (!invoice || invoice.userId !== session.user.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // Only the status and notes; billing goes through PUT
    const { status, notes } = parsed.data;
    if (status && !canChangeStatus(invoice.status, status)) {
      return NextResponse.json(
        { error: statusChangeRefusal(invoice.status, status) },
        { status: 409 },
      );
    }
    const updated = await prisma.invoice.update({
      where: { id },
      data: {
        status,
        paidAt: status
          ? paidAtAfter(invoice.status, status, new Date())
          : undefined,
        // An emptied note clears it rather than storing whitespace
        notes: notes === undefined ? undefined : notes?.trim() || null,
      },
      select: { id: true, status: true, paidAt: true, notes: true },
    });

    return NextResponse.json(updated);
  } catch (err) {
    return await invoiceRouteError(err, { fallback: "Failed to update invoice" });
  }
};
