import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { billDays, termsFromClient } from "@/lib/billing";
import {
  clientTermsSelect,
  invoiceDaysSchema,
  parseStoredTerms,
} from "@/lib/day-invoice";
import { prisma } from "@/lib/db";
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_EXPENSES,
  MAX_QUANTITY,
  MAX_UNIT_PRICE,
  text,
} from "@/lib/input-limits";
import { RequestError, readJson, routeError } from "@/lib/route-error";

const previewSchema = z.object({
  clientId: z.string("Client is required.").min(1, "Client is required.").max(100),
  // An existing invoice keeps the terms it was priced under unless its client
  // changes, exactly as PUT /api/invoices/[id] decides
  invoiceId: z.string().min(1).max(100).optional(),
  days: invoiceDaysSchema,
  expenses: z
    .array(
      z.object({
        description: text("Expense description", MAX_DESCRIPTION_LENGTH),
        quantity: z.number().int().positive().max(MAX_QUANTITY),
        unitPrice: z.number().nonnegative().max(MAX_UNIT_PRICE),
      }),
    )
    .max(MAX_EXPENSES)
    .default([]),
});

/**
 * Prices a set of days without saving anything, so clients that can't (or
 * shouldn't) re-implement `billDays` — the iOS editor — still show the same
 * total the save will store.
 */
export const POST = async (req: NextRequest) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { clientId, invoiceId, days, expenses } = previewSchema.parse(
      await readJson(req),
    );

    const client = await prisma.client.findFirst({
      where: { id: clientId, userId: session.user.id },
      select: clientTermsSelect,
    });
    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 400 });
    }

    const existing = invoiceId
      ? await prisma.invoice.findFirst({
          where: { id: invoiceId, userId: session.user.id },
          select: { clientId: true, terms: true },
        })
      : null;

    let terms;
    try {
      terms =
        existing?.clientId === clientId && existing.terms
          ? parseStoredTerms(existing.terms)
          : termsFromClient(client);
    } catch (error) {
      throw new RequestError((error as Error).message);
    }
    if (!terms) {
      return NextResponse.json(
        {
          error:
            "This client has no day rate yet. Add one to the client first.",
        },
        { status: 400 },
      );
    }

    // A day that can't be billed is a BillingError, answered 400 with why
    const bill = billDays({ days, terms, expenses });
    return NextResponse.json({ ...bill, terms });
  } catch (err) {
    return await routeError(err, { fallback: "Failed to price the invoice" });
  }
};
