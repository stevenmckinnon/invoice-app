/**
 * The assistant's totals tool. The arithmetic is pure and tested here without
 * a database; the period, client and user scoping run against a real one,
 * under a throwaway user (set `TEST_DATABASE_URL`, as in
 * `invoice-tools.execute.test.ts`).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { dayRange, summariseTotals } from "@/lib/invoice-totals-tool";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (testDatabaseUrl) process.env.DATABASE_URL = testDatabaseUrl;

describe("summariseTotals", () => {
  it("keeps currencies apart, leaves drafts out of invoiced and skips void", () => {
    const totals = summariseTotals([
      { currency: "GBP", status: "paid", amount: 1000, count: 2 },
      { currency: "GBP", status: "sent", amount: 300, count: 1 },
      { currency: "GBP", status: "overdue", amount: 200, count: 1 },
      { currency: "GBP", status: "draft", amount: 999, count: 1 },
      { currency: "GBP", status: "void", amount: 5000, count: 1 },
      { currency: "USD", status: "paid", amount: 3475, count: 1 },
    ]);

    assert.deepEqual(
      totals.map((t) => t.currency),
      ["USD", "GBP"],
      "largest invoiced first",
    );
    const gbp = totals.find((t) => t.currency === "GBP")!;
    assert.equal(gbp.invoiced, "£1,500.00");
    assert.equal(gbp.invoicedCount, 4);
    assert.equal(gbp.paid, "£1,000.00");
    assert.equal(gbp.outstanding, "£500.00");
    assert.equal(gbp.outstandingCount, 2);
    assert.equal(gbp.overdueCount, 1);
    assert.equal(gbp.drafts, "£999.00");
    assert.equal(gbp.draftCount, 1);
  });

  it("is empty when there is nothing", () => {
    assert.deepEqual(summariseTotals([]), []);
  });
});

describe("dayRange", () => {
  it("includes the whole of the last day", () => {
    const range = dayRange("2026-04-06", "2027-04-05");
    assert.equal(range.gte.toISOString(), "2026-04-06T00:00:00.000Z");
    assert.equal(range.lt.toISOString(), "2027-04-06T00:00:00.000Z");
  });
});

const load = async () => {
  const [
    { buildInvoiceTotalsTool, invoiceTotalsInput },
    { buildInvoiceTools },
    { prisma },
  ] = await Promise.all([
    import("@/lib/invoice-totals-tool"),
    import("@/lib/invoice-tools"),
    import("@/lib/db"),
  ]);
  return {
    buildInvoiceTotalsTool,
    invoiceTotalsInput,
    buildInvoiceTools,
    prisma,
  };
};

const profile = {
  fullName: "Totals Tester",
  addressLine1: "1 Test Street",
  city: "Glasgow",
  postalCode: "G1 1AA",
  country: "United Kingdom",
  iban: "GB00TEST00000000000000",
  swiftBic: "TESTGB2L",
  accountNumber: null,
  sortCode: null,
  bankAddress: null,
  addressLine2: null,
  state: null,
  name: null,
};

interface TotalsResult {
  error?: string;
  note?: string;
  currencies?: ReturnType<typeof summariseTotals>;
}

describe(
  "invoiceTotals execute",
  { skip: testDatabaseUrl ? false : "TEST_DATABASE_URL is not set" },
  () => {
    let mod: Awaited<ReturnType<typeof load>>;
    let userId: string;
    let otherUserId: string;
    let clientA: string;
    let clientB: string;

    const totals = async (input: unknown): Promise<TotalsResult> =>
      (await mod.buildInvoiceTotalsTool({ userId }).invoiceTotals.execute!(
        mod.invoiceTotalsInput.parse(input) as never,
        {
          toolCallId: "test",
          messages: [],
        } as never,
      )) as TotalsResult;

    before(async () => {
      mod = await load();
      const stamp = Date.now();
      const user = await mod.prisma.user.create({
        data: {
          email: `totals-${stamp}@example.test`,
          currency: "GBP",
          ...profile,
        },
      });
      userId = user.id;
      otherUserId = (
        await mod.prisma.user.create({
          data: { email: `totals-other-${stamp}@example.test`, ...profile },
        })
      ).id;
      clientA = (
        await mod.prisma.client.create({
          data: { userId, name: "Client A", dayRate: 500 },
        })
      ).id;
      clientB = (
        await mod.prisma.client.create({
          data: { userId, name: "Client B", dayRate: 400 },
        })
      ).id;

      const draftTools = mod.buildInvoiceTools({
        userId,
        email: user.email,
        user: profile,
        profileComplete: true,
        currency: "GBP",
        sym: "£",
      });
      const make = async (
        clientId: string,
        date: string,
        status: string,
        paidAt?: string,
      ) => {
        const result = (await draftTools.createInvoiceDraft.execute!(
          {
            showName: `Job ${date}`,
            invoiceDate: date,
            clientId,
            days: [{ date, type: "work" }],
          } as never,
          { toolCallId: "test", messages: [] } as never,
        )) as { invoiceId: string };
        await mod.prisma.invoice.update({
          where: { id: result.invoiceId },
          data: { status, ...(paidAt && { paidAt: new Date(paidAt) }) },
        });
      };

      // Last tax year, the last day of this one's run-in (5 April), this
      // tax year, and a void one that must never count
      await make(clientA, "2026-03-10", "paid", "2026-04-20");
      await make(clientA, "2026-04-05", "paid", "2026-04-07");
      await make(clientA, "2026-05-01", "sent");
      await make(clientB, "2026-06-01", "paid", "2026-07-01");
      await make(clientB, "2026-07-01", "draft");
      await make(clientB, "2026-08-01", "void");
    });

    after(async () => {
      if (userId) await mod.prisma.user.delete({ where: { id: userId } });
      if (otherUserId)
        await mod.prisma.user.delete({ where: { id: otherUserId } });
    });

    it("totals a tax year by invoice date, 1–5 April in the year ending", async () => {
      const result = await totals({ from: "2026-04-06", to: "2027-04-05" });
      const gbp = result.currencies?.[0];
      assert.equal(gbp?.invoiced, "£900.00", "the May and June invoices");
      assert.equal(gbp?.invoicedCount, 2);
      assert.equal(gbp?.paid, "£400.00");
      assert.equal(gbp?.outstanding, "£500.00");
      assert.equal(gbp?.draftCount, 1, "drafts reported apart");
    });

    it("counts what was paid in a period by paid date", async () => {
      const result = await totals({
        from: "2026-04-06",
        to: "2027-04-05",
        dateField: "paidAt",
      });
      // Paid 20 April (a March invoice) and 1 July; the one paid 7 April for
      // a 5 April invoice also lands in this tax year by paid date
      assert.equal(result.currencies?.[0]?.paid, "£1,400.00");
      assert.match(result.note ?? "", /paid dates/);
    });

    it("narrows to one client", async () => {
      const result = await totals({
        from: "2026-01-01",
        to: "2026-12-31",
        clientId: clientB,
      });
      assert.equal(result.currencies?.[0]?.invoiced, "£400.00");
    });

    it("won't total another user's client", async () => {
      const foreign = await mod.prisma.client.create({
        data: { userId: otherUserId, name: "Not yours", dayRate: 100 },
      });
      const result = await totals({
        from: "2026-01-01",
        to: "2026-12-31",
        clientId: foreign.id,
      });
      assert.match(result.error ?? "", /No saved client/);
    });

    it("refuses a period that ends before it starts", async () => {
      const result = await totals({ from: "2026-05-01", to: "2026-04-01" });
      assert.match(result.error ?? "", /after it ends/);
    });

    it("says when a period has nothing", async () => {
      const result = await totals({ from: "2020-01-01", to: "2020-12-31" });
      assert.deepEqual(result.currencies, []);
      assert.match(result.note ?? "", /No invoices/);
    });

    it("keeps both notes when nothing was paid in a period", async () => {
      const result = await totals({
        from: "2020-01-01",
        to: "2020-12-31",
        dateField: "paidAt",
      });
      assert.match(result.note ?? "", /No invoices/);
      assert.match(result.note ?? "", /paid dates/);
    });
  },
);
