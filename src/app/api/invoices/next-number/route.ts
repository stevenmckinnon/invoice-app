import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { generateNextInvoiceNumber } from "@/lib/invoice-number";
import { routeError } from "@/lib/route-error";

export const GET = async () => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const nextNumber = await generateNextInvoiceNumber(session.user.id);
    return NextResponse.json({ invoiceNumber: nextNumber });
  } catch (err) {
    return await routeError(err, {
      fallback: "Failed to generate invoice number",
    });
  }
};
