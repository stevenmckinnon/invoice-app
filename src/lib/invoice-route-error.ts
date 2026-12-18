import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { BillingError } from "@/lib/billing";
import {
  duplicateInvoiceNumberMessage,
  isDuplicateInvoiceNumberError,
} from "@/lib/invoice-number";

/**
 * What to tell the caller when the failure is theirs to fix: input that
 * doesn't validate, days that can't be billed, or a number they've already
 * used. Null for everything else, which is a fault of ours.
 */
const callerMistake = (err: unknown, invoiceNumber?: string): string | null => {
  if (isDuplicateInvoiceNumberError(err)) {
    return duplicateInvoiceNumberMessage(invoiceNumber ?? "");
  }
  if (err instanceof ZodError || err instanceof BillingError) {
    return err.message;
  }
  return null;
};

/**
 * The response for an error caught in an invoice route handler.
 *
 * A caller's mistake answers 400 with the reason. Anything else answers 500
 * with `fallback` alone, so database and runtime errors never reach the
 * client, and is reported: a caught error doesn't reach `onRequestError`
 * (`src/instrumentation.ts`), so nothing else would tell us. The report is
 * flushed before answering, because a serverless function can be frozen as
 * soon as it responds.
 */
export const invoiceRouteError = async (
  err: unknown,
  { fallback, invoiceNumber }: { fallback: string; invoiceNumber?: string },
) => {
  const mistake = callerMistake(err, invoiceNumber);
  if (mistake !== null) {
    return NextResponse.json({ error: mistake }, { status: 400 });
  }
  console.error(fallback, err);
  Sentry.captureException(err);
  await Sentry.flush(2000);
  return NextResponse.json({ error: fallback }, { status: 500 });
};
