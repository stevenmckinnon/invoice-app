/**
 * The sentences the clients, Diary and Settings screens build from data.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  clientDeleteWarning,
  holdsForClient,
  listNames,
  releaseOutcome,
  scopeDescriptions,
  shortDate,
} from "@/lib/settings-copy";

const hold = (
  id: string,
  showName: string,
  dates: string[],
  rank = 1,
  invoiceId: string | null = null,
) => ({ id, showName, dates, rank, invoiceId });

describe("listNames", () => {
  it("joins one, two and three names", () => {
    assert.equal(listNames([]), "");
    assert.equal(listNames(["A"]), "A");
    assert.equal(listNames(["A", "B"]), "A and B");
    assert.equal(listNames(["A", "B", "C"]), "A, B and C");
  });
});

describe("clientDeleteWarning", () => {
  it("leaves the pencil sentence out when there are none", () => {
    assert.equal(clientDeleteWarning(0), "Invoices already made are kept.");
  });
  it("reads right for one and for several", () => {
    assert.equal(
      clientDeleteWarning(1),
      "Its 1 pencil will be deleted too. Invoices already made are kept.",
    );
    assert.equal(
      clientDeleteWarning(2),
      "Its 2 pencils will be deleted too. Invoices already made are kept.",
    );
  });
  it("falls back when the count isn't known", () => {
    assert.equal(
      clientDeleteWarning(null),
      "Any pencils for this client will be deleted too. Invoices already made are kept.",
    );
  });
});

describe("holdsForClient", () => {
  const holds = [
    { client: { id: "a" } },
    { client: { id: "b" } },
    { client: { id: "a" } },
  ];
  it("counts that client's holds", () => {
    assert.equal(holdsForClient(holds, "a"), 2);
    assert.equal(holdsForClient(holds, "c"), 0);
  });
  it("is unknown while the holds aren't loaded", () => {
    assert.equal(holdsForClient(undefined, "a"), null);
  });
});

describe("releaseOutcome", () => {
  const year = 2027;
  it("says the dates are free when nobody else has them", () => {
    const mine = hold("m", "Mine", ["2027-01-18", "2027-01-19"], 2);
    assert.equal(
      releaseOutcome([mine], mine, [], year),
      "Its dates (18–19 Jan) are free again.",
    );
  });
  it("names a 1st that still holds the dates (A2-29)", () => {
    const mine = hold("m", "Mine", ["2027-01-18", "2027-01-19"], 2);
    const theirs = hold("r", "Riverside Sessions (Series 2)", ["2027-01-17", "2027-01-18", "2027-01-19"], 1);
    assert.equal(
      releaseOutcome([mine, theirs], mine, [], year),
      "Riverside Sessions (Series 2) still holds 18–19 Jan.",
    );
  });
  it("says who moves up, and who still holds dates without moving", () => {
    const first = hold("f", "First", ["2027-02-01", "2027-02-02"], 1);
    const second = hold("s", "Second", ["2027-02-01"], 2);
    const job = hold("j", "Job", ["2027-02-02"], 1, "inv");
    assert.equal(
      releaseOutcome([first, second, job], first, ["s"], year),
      "Second moves up to 1st pencil. Job still holds 2 Feb.",
    );
  });
  it("uses the plural for several moving up", () => {
    const first = hold("f", "First", ["2027-02-01"], 1);
    const a = hold("a", "A", ["2027-02-01"], 2);
    const b = hold("b", "B", ["2027-02-01"], 2);
    assert.equal(
      releaseOutcome([first, a, b], first, ["a", "b"], year),
      "A and B move up to 1st pencil.",
    );
  });
});

describe("scopeDescriptions", () => {
  it("says what each scope allows, read first, and drops the unknown", () => {
    assert.deepEqual(scopeDescriptions(["invoices:write", "openid", "invoices:read"]), [
      "Read your invoices and clients",
      "Create and change draft invoices and pencils",
    ]);
    assert.deepEqual(scopeDescriptions([]), []);
  });
});

describe("shortDate", () => {
  it("reads en-GB", () => {
    assert.equal(shortDate("2026-06-09T12:00:00Z"), "9 Jun 2026");
  });
});
