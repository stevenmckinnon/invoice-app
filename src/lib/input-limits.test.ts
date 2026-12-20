/**
 * The shared field rules: a client's rate is a number or nothing, never a
 * string quietly saved as "no rate" (A3-10); dates are real calendar days
 * (A3-11); a currency is one `Intl.NumberFormat` can format (A3-15).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { z } from "zod";

import { clientData, clientInputSchema } from "@/lib/client-input";
import {
  invoiceDateInput,
  isCalendarDate,
  isCurrencyCode,
  rateField,
} from "@/lib/input-limits";

const rate = z.object({ dayRate: rateField("Day rate") });
const parseRate = (value: unknown) => rate.safeParse({ dayRate: value });

describe("rateField", () => {
  it("takes a number, or a numeric string with spaces around it", () => {
    for (const [input, expected] of [
      [450, 450],
      ["450", 450],
      [" 450.00 ", 450],
      ["0.5", 0.5],
      [0, 0],
      ["100000", 100000],
    ] as const) {
      const parsed = parseRate(input);
      assert.ok(parsed.success, String(input));
      assert.equal(parsed.data.dayRate, expected, String(input));
    }
  });

  it('reads "" and null as no rate, and leaves an absent one absent', () => {
    assert.equal(parseRate("").data?.dayRate, null);
    assert.equal(parseRate("   ").data?.dayRate, null);
    assert.equal(parseRate(null).data?.dayRate, null);
    assert.equal(rate.parse({}).dayRate, undefined);
  });

  it("refuses anything else, naming the field", () => {
    for (const [input, message] of [
      ["£450", "Day rate must be a number."],
      ["1,234", "Day rate must be a number."],
      ["abc", "Day rate must be a number."],
      ["1e30", "Day rate must be a number."],
      [true, "Day rate must be a number."],
      [Number.NaN, "Day rate must be a number."],
      ["-500", "Day rate can't be negative."],
      [-1, "Day rate can't be negative."],
      [100_000.01, "Day rate must be 100,000 or less."],
      ["250000", "Day rate must be 100,000 or less."],
    ] as const) {
      const parsed = parseRate(input);
      assert.ok(!parsed.success, String(input));
      assert.equal(parsed.error.issues[0].message, message, String(input));
    }
  });
});

describe("client input", () => {
  it("is one schema for create and update, so a number works on both", () => {
    const parsed = clientInputSchema.parse({
      name: "Acme",
      dayRate: 500,
      perDiemWork: "25",
      perDiemTravel: "0",
      overtimeTierHours: "2",
      overtimeFirstRate: "1.5x",
      overtimeAfterRate: "2x",
    });
    const data = clientData(parsed);

    assert.equal(data.dayRate, 500);
    assert.equal(data.perDiemWork, 25);
    // A per diem of 0 is kept as 0
    assert.equal(data.perDiemTravel, 0);
    assert.deepEqual(
      [data.overtimeTierHours, data.overtimeFirstRate, data.overtimeAfterRate],
      [2, "1.5x", "2x"],
    );
  });

  it("stores a day rate of 0 as no rate, since billing can't price at nothing", () => {
    assert.equal(
      clientData(clientInputSchema.parse({ name: "A", dayRate: 0 })).dayRate,
      null,
    );
    assert.equal(
      clientData(clientInputSchema.parse({ name: "A", dayRate: "" })).dayRate,
      null,
    );
  });

  it("refuses tier hours that aren't hours", () => {
    const parsed = clientInputSchema.safeParse({
      name: "A",
      overtimeTierHours: "abc",
    });
    assert.ok(!parsed.success);
    assert.equal(
      parsed.error.issues[0].message,
      "Overtime tier hours must be a number.",
    );
    assert.ok(
      !clientInputSchema.safeParse({ name: "A", overtimeTierHours: 30 })
        .success,
    );
  });

  it("limits the name's length", () => {
    const parsed = clientInputSchema.safeParse({ name: "x".repeat(201) });
    assert.ok(!parsed.success);
    assert.equal(
      parsed.error.issues[0].message,
      "Client name must be 200 characters or fewer.",
    );
  });
});

describe("dates", () => {
  it("accepts real days and refuses ones that don't exist", () => {
    assert.ok(isCalendarDate("2026-02-28"));
    assert.ok(isCalendarDate("2028-02-29"));
    for (const value of [
      "2026-02-31",
      "2026-02-29",
      "2026-13-01",
      "2026-8-14",
      "14/08/2026",
      "",
    ]) {
      assert.ok(!isCalendarDate(value), value);
    }
  });

  it("takes an invoice date with or without a time, if the day is real", () => {
    const schema = invoiceDateInput();
    assert.ok(schema.safeParse("2026-08-14").success);
    assert.ok(schema.safeParse("2026-08-14T00:00:00.000Z").success);
    assert.ok(!schema.safeParse("2026-02-31").success);
    assert.ok(!schema.safeParse("2026-02-31T00:00:00.000Z").success);
    assert.ok(!schema.safeParse("2026-08-14 and then").success);
    assert.ok(!schema.safeParse("not a date").success);
  });
});

describe("isCurrencyCode", () => {
  it("accepts codes Intl can format", () => {
    for (const code of ["GBP", "EUR", "USD", "CAD", "AUD", "JPY", "PLN"]) {
      assert.ok(isCurrencyCode(code), code);
    }
  });

  it("refuses anything else", () => {
    for (const code of ["gbp", "£", "pounds", "GB", "GBPX", "XYZ", ""]) {
      assert.ok(!isCurrencyCode(code), code);
    }
  });
});
