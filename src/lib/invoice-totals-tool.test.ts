/**
 * The assistant's totals tool. The arithmetic is pure and tested here without
 * a database; the period, client and user scoping run against a real one,
 * under a throwaway user (set `TEST_DATABASE_URL`, as in
 * `invoice-tools.execute.test.ts`).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import type { summariseTotals } from "@/lib/invoice-totals-tool";
import { needsDatabase } from "@/test-support/database";
import { testProfile as profile } from "@/test-support/profile";

describe("summariseTotals", () => {
  it("keeps currencies apart, leaves drafts out of invoiced and skips void", async () => {
    const { summariseTotals } = await import("@/lib/invoice-totals-tool");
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

  it("is empty when there is nothing", async () => {
    const { summariseTotals } = await import("@/lib/invoice-totals-tool");
    assert.deepEqual(summariseTotals([]), []);
  });
});

describe("invoiceTotals input", () => {
  it("refuses a date that doesn't exist", async () => {
    const { invoiceTotalsInput } = await import("@/lib/invoice-totals-tool");
    const accepts = (from: string, to: string) =>
      invoiceTotalsInput.safeParse({ from, to }).success;
    assert.equal(accepts("2026-06-01", "2026-06-30"), true);
    assert.equal(accepts("2026-06-01", "2026-06-31"), false);
    assert.equal(accepts("2026-13-01", "2026-12-31"), false);
  });
});

describe("dayRange", () => {
  it("includes the whole of the last day", async () => {
    const { dayRange } = await import("@/lib/invoice-totals-tool");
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

interface TotalsResult {
  error?: string;
  note?: string;
  currencies?: ReturnType<typeof summariseTotals>;
}

describe(
  "invoiceTotals execute",
  needsDatabase,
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

    it("puts a payment in the month it was marked paid in the UK", async () => {
      // Half past midnight on 1 June in the UK, still 31 May in UTC
      const { id } = await mod.prisma.invoice.findFirstOrThrow({
        where: { userId, showName: "Job 2026-06-01" },
      });
      const paidAt = async (moment: string) =>
        mod.prisma.invoice.update({
          where: { id },
          data: { paidAt: new Date(moment) },
        });
      const paidIn = async (from: string, to: string) =>
        (await totals({ from, to, dateField: "paidAt" })).currencies?.[0]
          ?.paid;
      try {
        await paidAt("2026-05-31T23:30:00.000Z");
        assert.equal(await paidIn("2026-06-01", "2026-06-30"), "£400.00");
        assert.equal(await paidIn("2026-05-01", "2026-05-31"), undefined);

        // In winter the two clocks agree
        await paidAt("2027-01-31T23:30:00.000Z");
        assert.equal(await paidIn("2027-01-01", "2027-01-31"), "£400.00");
        assert.equal(await paidIn("2027-02-01", "2027-02-28"), undefined);
      } finally {
        await paidAt("2026-07-01");
      }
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
