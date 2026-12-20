import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Painted } from "@/lib/day-editor";
import {
  type DraftFields,
  draftDiffers,
  draftKey,
  moneyInput,
  parseDraft,
  serialiseDraft,
} from "@/lib/editor-draft";

const base = (over: Partial<DraftFields> = {}): DraftFields => ({
  clientId: "c1",
  showName: "Spring tour",
  invoiceDate: "2026-12-01",
  invoiceNumber: "INV-2610",
  notes: "",
  painted: new Map([
    ["2026-12-01", { type: "work" }],
    ["2026-12-02", { type: "work", overtimeHours: 2 }],
  ]) as Painted,
  expenses: [],
  ...over,
});

describe("whether the working invoice has changed", () => {
  it("is unchanged when it's what the editor opened with", () => {
    assert.equal(draftDiffers(base(), base()), false);
  });

  it("notices each field a person can change", () => {
    const changes: Partial<DraftFields>[] = [
      { clientId: "c2" },
      { showName: "Autumn tour" },
      { invoiceDate: "2026-12-02" },
      { invoiceNumber: "INV-9" },
      { notes: "PO 123" },
      { attentionTo: "Accounts" },
      { painted: new Map([["2026-12-01", { type: "work" }]]) },
      {
        painted: new Map([
          ["2026-12-01", { type: "work" }],
          ["2026-12-02", { type: "work", overtimeHours: 3 }],
        ]),
      },
      { expenses: [{ description: "Taxi", quantity: 1, unitPrice: "12" }] },
    ];
    for (const change of changes) {
      assert.equal(draftDiffers(base(), base(change)), true, JSON.stringify(change));
    }
  });

  it("ignores whitespace and blank expense rows", () => {
    assert.equal(
      draftDiffers(
        base(),
        base({
          showName: " Spring tour ",
          notes: "  ",
          expenses: [{ description: "  ", quantity: 1, unitPrice: "" }],
        }),
      ),
      false,
    );
  });

  it("reads an amount by its value, so 12.5 and 12.50 are the same", () => {
    const expense = (unitPrice: string) =>
      base({ expenses: [{ description: "Taxi", quantity: 1, unitPrice }] });
    assert.equal(draftDiffers(expense("12.5"), expense("12.50")), false);
  });

  it("is unchanged after a day is painted and taken off again", () => {
    const painted = new Map(base().painted);
    painted.set("2026-12-03", { type: "travel" });
    painted.delete("2026-12-03");
    assert.equal(draftDiffers(base(), base({ painted })), false);
  });
});

describe("the draft a tab keeps", () => {
  it("round-trips the working fields", () => {
    const fields = base({
      attentionTo: "Accounts",
      notes: "PO 123",
      expenses: [{ description: "Taxi", quantity: 2, unitPrice: "12.5" }],
      painted: new Map([
        ["2026-12-01", { type: "work", alsoTravel: "out" }],
        ["2026-12-02", { type: "dark" }],
      ]),
    });
    const back = parseDraft(serialiseDraft(fields, { keepNumber: true }));
    assert.deepEqual(back, fields);
  });

  it("leaves out a number the person didn't type", () => {
    const back = parseDraft(serialiseDraft(base(), { keepNumber: false }));
    assert.equal(back?.invoiceNumber, "");
  });

  it("refuses anything it didn't write", () => {
    assert.equal(parseDraft(null), null);
    assert.equal(parseDraft("not json"), null);
    assert.equal(parseDraft(JSON.stringify({ v: 99 })), null);
    const good = JSON.parse(serialiseDraft(base(), { keepNumber: true }));
    assert.equal(
      parseDraft(JSON.stringify({ ...good, days: [["2026-12-01", { type: "holiday" }]] })),
      null,
    );
    assert.equal(
      parseDraft(JSON.stringify({ ...good, invoiceDate: "1 Dec" })),
      null,
    );
  });

  it("keys each kind of start apart", () => {
    const keys = [
      draftKey({}),
      draftKey({ correctsId: "a" }),
      draftKey({ holdId: "a" }),
      draftKey({ invoiceId: "a" }),
      draftKey({ invoiceId: "b" }),
    ];
    assert.equal(new Set(keys).size, keys.length);
  });
});

describe("amounts written as money", () => {
  it("writes two decimals", () => {
    assert.equal(moneyInput("38.5"), "38.50");
    assert.equal(moneyInput("38"), "38.00");
    assert.equal(moneyInput("38."), "38.00");
    assert.equal(moneyInput(".5"), "0.50");
    assert.equal(moneyInput("38.50"), "38.50");
  });

  it("never changes the value", () => {
    assert.equal(moneyInput("38.567"), "38.567");
    assert.equal(moneyInput(""), "");
    assert.equal(moneyInput("."), ".");
  });
});
