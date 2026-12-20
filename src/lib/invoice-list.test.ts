/**
 * A void invoice is a record, not money: a corrected job must not count
 * twice in the list's total. Bulk "mark as paid" must say exactly what the
 * server will do.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  bulkPaidCopy,
  bulkPaidPlan,
  clampPage,
  listSummary,
  locksBilling,
  mainCurrency,
  undoStatus,
} from "@/lib/invoice-list";

const inv = (status: string, totalAmount: number, currency = "GBP") => ({
  id: `${status}-${totalAmount}-${currency}`,
  status,
  totalAmount,
  currency,
});

describe("listSummary", () => {
  const corrected = [
    inv("void", 1947.5),
    inv("draft", 1947.5),
    inv("paid", 1000),
    inv("sent", 3475, "USD"),
  ];

  it("leaves void out of the count and the total", () => {
    const s = listSummary(corrected, "all");
    assert.equal(s.count, 3);
    assert.equal(s.voidCount, 1);
    assert.equal(s.total, "US$3,475.00 + £2,947.50");
  });

  it("never adds currencies together", () => {
    assert.match(listSummary(corrected, "all").total!, / \+ /);
  });

  it("counts void under the Void filter, with no total", () => {
    const s = listSummary([inv("void", 1947.5)], "void");
    assert.deepEqual(s, { count: 1, voidCount: 0, total: null, totals: [] });
  });

  it("lists each currency's total apart, largest first", () => {
    assert.deepEqual(listSummary(corrected, "all").totals, [
      { currency: "USD", amount: 3475 },
      { currency: "GBP", amount: 2947.5 },
    ]);
  });

  it("gives zero, not a void amount, when only void invoices match", () => {
    const s = listSummary([inv("void", 500)], "all");
    assert.equal(s.count, 0);
    assert.equal(s.total, "£0.00");
  });
});

describe("mainCurrency", () => {
  it("is the currency most invoices are in", () => {
    assert.equal(
      mainCurrency([
        { currency: "USD" },
        { currency: "GBP" },
        { currency: "USD" },
      ]),
      "USD",
    );
    assert.equal(
      mainCurrency([
        { currency: "GBP" },
        { currency: "GBP" },
        { currency: "USD" },
      ]),
      "GBP",
    );
  });

  it("is GBP with no invoices, or on a tie with GBP", () => {
    assert.equal(mainCurrency([]), "GBP");
    assert.equal(
      mainCurrency([{ currency: "USD" }, { currency: "GBP" }]),
      "GBP",
    );
  });
});

describe("bulkPaidPlan", () => {
  it("skips paid and void, as the server does, and says so", () => {
    const plan = bulkPaidPlan([
      inv("sent", 1),
      inv("overdue", 2),
      inv("draft", 3),
      inv("paid", 4),
      inv("paid", 5),
      inv("void", 6),
    ]);
    assert.deepEqual(
      plan.changing.map((i) => i.status),
      ["sent", "overdue", "draft"],
    );
    assert.deepEqual(bulkPaidCopy(plan), {
      title: "Mark 3 invoices as paid?",
      body: "2 already paid and 1 void are skipped.",
    });
  });

  it("names paid before void whatever order they were picked in", () => {
    const plan = bulkPaidPlan([inv("void", 1), inv("paid", 2), inv("sent", 3)]);
    assert.equal(
      bulkPaidCopy(plan).body,
      "1 already paid and 1 void are skipped.",
    );
  });

  it("has no skipped line when everything changes", () => {
    const copy = bulkPaidCopy(bulkPaidPlan([inv("sent", 1)]));
    assert.deepEqual(copy, { title: "Mark 1 invoice as paid?", body: "" });
  });

  it("says when nothing would change", () => {
    const copy = bulkPaidCopy(bulkPaidPlan([inv("paid", 1)]));
    assert.equal(copy.title, "Nothing to mark as paid");
    assert.equal(copy.body, "1 already paid is skipped.");
  });
});

describe("clampPage", () => {
  it("pulls the page back when the list shrinks under it", () => {
    assert.equal(clampPage(2, 1), 1);
    assert.equal(clampPage(3, 2), 2);
  });
  it("stays on page 1 for an empty list", () => {
    assert.equal(clampPage(4, 0), 1);
  });
  it("leaves a page that still exists alone", () => {
    assert.equal(clampPage(2, 3), 2);
  });
});

describe("undoStatus", () => {
  it("offers to go back where the rules allow it", () => {
    assert.equal(undoStatus("sent", "paid"), "sent");
    assert.equal(undoStatus("draft", "sent"), "draft");
  });
  it("offers nothing where they don't", () => {
    assert.equal(undoStatus("draft", "paid"), null);
    assert.equal(undoStatus("sent", "void"), null);
    assert.equal(undoStatus("paid", "paid"), null);
  });
});

describe("locksBilling", () => {
  it("asks only when a draft leaves draft", () => {
    assert.equal(locksBilling("draft", "sent"), true);
    assert.equal(locksBilling("draft", "paid"), true);
    assert.equal(locksBilling("sent", "paid"), false);
    assert.equal(locksBilling("draft", "void"), false);
  });
});
