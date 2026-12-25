/**
 * How `generateNextInvoiceNumber` asks the database, with `@/lib/db` replaced
 * by a fake that records every call. What the numbers mean across accounts is
 * tested against Postgres in `src/app/api/invoices/invoice-number.test.ts`.
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it, mock } from "node:test";

type Row = { userId: string; invoiceNumber: string; createdAt: number };
type Call = { method: string; args: any };

let rows: Row[] = [];
let calls: Call[] = [];

const invoice = {
  findFirst: async (args: any) => {
    calls.push({ method: "findFirst", args });
    const [latest] = rows
      .filter((row) => row.userId === args.where.userId)
      .sort((a, b) => b.createdAt - a.createdAt);
    return latest ? { invoiceNumber: latest.invoiceNumber } : null;
  },
  findMany: async (args: any) => {
    calls.push({ method: "findMany", args });
    return rows
      .filter((row) => row.userId === args.where.userId)
      .map((row) => ({ invoiceNumber: row.invoiceNumber }));
  },
};

/** Invoices for one user, oldest first */
const invoicesFor = (userId: string, ...numbers: string[]): Row[] =>
  numbers.map((invoiceNumber, i) => ({ userId, invoiceNumber, createdAt: i }));

describe("generateNextInvoiceNumber", () => {
  let generateNextInvoiceNumber: typeof import("@/lib/invoice-number").generateNextInvoiceNumber;

  before(async () => {
    mock.module("@/lib/db", { namedExports: { prisma: { invoice } } });
    ({ generateNextInvoiceNumber } = await import("@/lib/invoice-number"));
  });

  after(() => mock.reset());

  beforeEach(() => {
    rows = [];
    calls = [];
  });

  it("continues from the user's most recent invoice", async () => {
    rows = invoicesFor("alice", "INV-2601", "INV-2602");
    assert.equal(await generateNextInvoiceNumber("alice"), "INV-2603");
  });

  it("skips past several numbers the user has already used", async () => {
    // The newest invoice carries the lowest number, so the next four
    // candidates are all taken
    rows = invoicesFor(
      "alice",
      "INV-2602",
      "INV-2603",
      "INV-2604",
      "INV-2605",
      "INV-2601",
    );
    assert.equal(await generateNextInvoiceNumber("alice"), "INV-2606");
  });

  it("asks the database the same two questions however many it skips", async () => {
    const taken = Array.from(
      { length: 300 },
      (_, i) => `INV-${(i + 2).toString().padStart(4, "0")}`,
    );
    rows = invoicesFor("alice", ...taken, "INV-0001");

    assert.equal(await generateNextInvoiceNumber("alice"), "INV-0302");
    assert.deepEqual(
      calls.map((call) => call.method),
      ["findFirst", "findMany"],
    );
  });

  it("counts on from a number too long for a JavaScript number", async () => {
    rows = invoicesFor("alice", "20261225123456789");
    assert.equal(await generateNextInvoiceNumber("alice"), "20261225123456790");
  });

  it("never offers a used number, however many are taken", async () => {
    const taken = Array.from(
      { length: 1200 },
      (_, i) => `INV-${(i + 2).toString().padStart(4, "0")}`,
    );
    rows = invoicesFor("alice", ...taken, "INV-0001");
    assert.equal(await generateNextInvoiceNumber("alice"), "INV-1202");
  });

  it("reads only the user's own invoices", async () => {
    rows = [
      ...invoicesFor("alice", "INV-2601"),
      // Bob holds the number Alice gets next
      ...invoicesFor("bob", "INV-2602", "INV-2603"),
    ];

    assert.equal(await generateNextInvoiceNumber("alice"), "INV-2602");
    assert.ok(calls.length > 0);
    for (const call of calls) {
      assert.deepEqual(call.args.where, { userId: "alice" });
    }
  });
});
