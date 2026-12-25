/**
 * "Paid in November" counts by the day an invoice was marked paid, and a
 * paid date follows the status: stamped on paid, cleared on going back.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  amountsUpTo,
  averageOf,
  bestMonth,
  countsAsInvoiced,
  inMonth,
  inTaxYear,
  issued,
  monthlyTotals,
  monthToDate,
  paidInMonth,
  sumOf,
} from "@/lib/dashboard-figures";
import { paidAtAfter } from "@/lib/invoice-lifecycle";

const now = new Date(2026, 10, 3, 12); // 3 November 2026, midday

describe("paidInMonth", () => {
  it("counts by the paid date, not the invoice date", () => {
    const { amount, count } = paidInMonth(
      [
        // Invoiced in May, paid this month: counts
        { totalAmount: 1000, status: "paid", paidAt: new Date(2026, 10, 1) },
        // Paid last month: doesn't
        { totalAmount: 500, status: "paid", paidAt: new Date(2026, 9, 31) },
        // November a year ago: doesn't
        { totalAmount: 700, status: "paid", paidAt: new Date(2025, 10, 2) },
      ],
      now,
    );
    assert.equal(amount, 1000);
    assert.equal(count, 1);
  });

  it("skips paid invoices with no paid date, and anything not paid", () => {
    const { amount } = paidInMonth(
      [
        { totalAmount: 1000, status: "paid", paidAt: null },
        { totalAmount: 400, status: "sent", paidAt: null },
        // Voided after it was paid: keeps its date, but the dashboard leaves void out
        { totalAmount: 300, status: "void", paidAt: new Date(2026, 10, 2) },
      ],
      now,
    );
    assert.equal(amount, 0);
  });

  it("reads the ISO strings the API sends", () => {
    const { amount } = paidInMonth(
      [
        {
          totalAmount: 250,
          status: "paid",
          paidAt: "2026-11-02T09:30:00.000Z",
        },
      ],
      now,
    );
    assert.equal(amount, 250);
  });
});

describe("paidAtAfter", () => {
  it("stamps the date on becoming paid", () => {
    assert.equal(paidAtAfter("sent", "paid", now), now);
    assert.equal(paidAtAfter("draft", "paid", now), now);
  });

  it("clears it when a paid invoice goes back", () => {
    assert.equal(paidAtAfter("paid", "sent", now), null);
    assert.equal(paidAtAfter("paid", "overdue", now), null);
  });

  it("leaves it alone otherwise", () => {
    // Marking paid again doesn't move the date
    assert.equal(paidAtAfter("paid", "paid", now), undefined);
    // The money came in, so a voided paid invoice keeps it
    assert.equal(paidAtAfter("paid", "void", now), undefined);
    assert.equal(paidAtAfter("sent", "overdue", now), undefined);
  });
});

describe("averageOf", () => {
  it("has no average for nothing", () => {
    assert.equal(averageOf([]), null);
    assert.equal(averageOf([100, 300]), 200);
  });
});

describe("drafts never count as invoiced", () => {
  const today = "2026-11-03";
  const sent = [
    { invoiceDate: "2026-05-18", totalAmount: 1000, status: "paid" },
    { invoiceDate: "2026-11-01", totalAmount: 400, status: "sent" },
    { invoiceDate: "2026-10-02", totalAmount: 600, status: "overdue" },
    { invoiceDate: "2025-11-01", totalAmount: 500, status: "paid" },
  ];
  // The same, plus a draft this month and a void invoice
  const withDraft = [
    ...sent,
    { invoiceDate: "2026-11-02", totalAmount: 5000, status: "draft" },
    { invoiceDate: "2026-11-02", totalAmount: 900, status: "void" },
  ];

  // Every money figure the dashboard shows for 2026/27, from what it's given
  const figures = (list: typeof withDraft) => {
    const money = issued(list);
    const toDate = amountsUpTo(money, 2026, today);
    const lastYear = sumOf(
      amountsUpTo(money, 2025, "2025-11-03").map((n) => ({ totalAmount: n })),
    );
    return {
      invoiced: sumOf(inTaxYear(money, 2026)),
      thisMonth: sumOf(inMonth(money, "2026-11")),
      monthToDate: monthToDate(money, today).current,
      novemberBar: monthlyTotals(money, 2026).revenue[7],
      average: averageOf(toDate),
      yearOnYear: sumOf(toDate.map((n) => ({ totalAmount: n }))) / lastYear,
    };
  };

  it("counts sent, paid and overdue, never draft or void", () => {
    assert.deepEqual(
      ["draft", "sent", "paid", "overdue", "void"].filter(countsAsInvoiced),
      ["sent", "paid", "overdue"],
    );
  });

  it("leaves every money figure as it was without the draft", () => {
    const after = figures(withDraft);
    assert.deepEqual(after, figures(sent));
    assert.equal(after.invoiced, 2000);
    assert.equal(after.thisMonth, 400);
    assert.equal(after.novemberBar, 400);
    assert.equal(after.average, 2000 / 3);
  });

  it("still shows the draft, on its own line", () => {
    const drafts = sumOf(
      inTaxYear(withDraft, 2026).filter((inv) => inv.status === "draft"),
    );
    assert.equal(drafts, 5000);
  });
});

describe("bestMonth", () => {
  const inv = (invoiceDate: string, totalAmount: number) => ({
    invoiceDate,
    totalAmount,
  });

  it("doesn't add the two Aprils of a tax year together", () => {
    const list = [
      inv("2026-04-10", 1000),
      inv("2027-04-03", 900),
      inv("2026-09-12", 1500),
    ];
    assert.deepEqual(bestMonth(list, 2026), {
      index: 5,
      year: 2026,
      month: 8,
      revenue: 1500,
    });
  });

  it("puts 1 to 5 April in the year's last column, as the schedule does", () => {
    const list = [inv("2026-04-10", 100), inv("2027-04-03", 900)];
    const best = bestMonth(list, 2026);
    assert.deepEqual(best, { index: 11, year: 2027, month: 2, revenue: 900 });
    assert.equal(monthlyTotals(list, 2026).revenue[best.index], best.revenue);
  });
});
