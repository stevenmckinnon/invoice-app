/**
 * Which failures in the invoice routes are the caller's (400, with the
 * reason) and which are ours (500, reported, with nothing of the error in the
 * response). `@sentry/nextjs` and `@/lib/db` are replaced so nothing is sent
 * and no database is needed.
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it, mock } from "node:test";
import { z } from "zod";

const captured: unknown[] = [];
let flushes = 0;

describe("invoiceRouteError", () => {
  let invoiceRouteError: typeof import("@/lib/invoice-route-error").invoiceRouteError;
  let BillingError: typeof import("@/lib/billing").BillingError;
  let Prisma: typeof import("@/generated/prisma/client").Prisma;

  before(async () => {
    mock.module("@sentry/nextjs", {
      namedExports: {
        captureException: (err: unknown) => {
          captured.push(err);
        },
        flush: async () => {
          flushes += 1;
          return true;
        },
      },
    });
    mock.module("@/lib/db", { namedExports: { prisma: {} } });
    mock.method(console, "error", () => {});
    ({ invoiceRouteError } = await import("@/lib/invoice-route-error"));
    ({ BillingError } = await import("@/lib/billing"));
    ({ Prisma } = await import("@/generated/prisma/client"));
  });

  after(() => mock.reset());

  beforeEach(() => {
    captured.length = 0;
    flushes = 0;
  });

  const respond = async (err: unknown, invoiceNumber?: string) => {
    const res = await invoiceRouteError(err, {
      fallback: "Failed to update invoice",
      invoiceNumber,
    });
    return { status: res.status, body: await res.json() };
  };

  it("answers 400 with one readable sentence for a ZodError", async () => {
    const parsed = z.object({ showName: z.string().min(1) }).safeParse({});
    assert.ok(!parsed.success);

    // Never Zod's JSON dump of the issues
    assert.deepEqual(await respond(parsed.error), {
      status: 400,
      body: { error: "Job name is required." },
    });
    assert.deepEqual(captured, []);
  });

  it("answers 400 with the reason for a BillingError", async () => {
    const err = new BillingError("2026-08-14 has invalid overtime hours.");

    assert.deepEqual(await respond(err), {
      status: 400,
      body: { error: "2026-08-14 has invalid overtime hours." },
    });
    assert.deepEqual(captured, []);
  });

  it("answers 400 naming the number for a duplicate invoice number", async () => {
    const err = new Prisma.PrismaClientKnownRequestError("Unique constraint", {
      code: "P2002",
      clientVersion: "test",
      meta: { target: ["userId", "invoiceNumber"] },
    });

    assert.deepEqual(await respond(err, "INV-2601"), {
      status: 400,
      body: { error: "You already have an invoice numbered INV-2601." },
    });
    assert.deepEqual(captured, []);
  });

  it("answers 500 with only the fallback for any other Prisma error, and reports it", async () => {
    const err = new Prisma.PrismaClientKnownRequestError(
      'The column "Invoice.paidAt" does not exist in the current database.',
      { code: "P2022", clientVersion: "test" },
    );

    assert.deepEqual(await respond(err, "INV-2601"), {
      status: 500,
      body: { error: "Failed to update invoice" },
    });
    assert.deepEqual(captured, [err]);
  });

  it("answers 500 with only the fallback for a runtime fault, and reports it", async () => {
    const err = new TypeError("Cannot read properties of undefined");

    assert.deepEqual(await respond(err), {
      status: 500,
      body: { error: "Failed to update invoice" },
    });
    assert.deepEqual(captured, [err]);
    assert.equal(flushes, 1, "the report is flushed before the response");
  });

  it("treats a thrown value that isn't an Error as a fault", async () => {
    assert.deepEqual(await respond("connection reset"), {
      status: 500,
      body: { error: "Failed to update invoice" },
    });
    assert.deepEqual(captured, ["connection reset"]);
  });
});
