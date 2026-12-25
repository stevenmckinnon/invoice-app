import { NextResponse } from "next/server";

import { generateNextInvoiceNumber } from "@/lib/invoice-number";
import { requireSession } from "@/lib/require-session";
import { routeError } from "@/lib/route-error";

export const GET = async () => {
  try {
    const session = await requireSession();

    const nextNumber = await generateNextInvoiceNumber(session.user.id);
    return NextResponse.json({ invoiceNumber: nextNumber });
  } catch (err) {
    return await routeError(err, {
      fallback: "Failed to generate invoice number",
    });
  }
};
