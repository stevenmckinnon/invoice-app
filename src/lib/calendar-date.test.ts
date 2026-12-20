/**
 * An invoice's date is the same calendar day everywhere on earth. Invoice
 * dates arrive as midnight UTC ("2026-04-06T00:00:00.000Z"); read with local
 * getters, Los Angeles saw 5 April (and the previous tax year), and an
 * invoice dated the 1st counted in the month before.
 *
 * Every assertion here runs three times, with the process's time zone
 * switched to Los Angeles, Auckland and London (Node re-reads `TZ` when it's
 * assigned; the first check in each pass proves the switch took). The
 * answers must not change.
 */
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";

import {
  daysBetween,
  formatDay,
  invoiceDay,
  invoiceMonthKey,
} from "@/lib/calendar-date";
import {
  amountsUpTo,
  daysSinceInvoiced,
  inMonth,
  inTaxYear,
  monthlyTotals,
  monthToDate,
  sameDayLastYear,
} from "@/lib/dashboard-figures";
import { fyBounds } from "@/lib/invoice-export";
import {
  fyMonthIndexOfInvoice,
  fyStartOfInvoice,
  taxYearsOf,
} from "@/lib/tax-year";
import { formatDate } from "@/lib/utils";

// As the API sends them: midnight UTC of the calendar day
const at = (day: string) => `${day}T00:00:00.000Z`;

const inv = (day: string, totalAmount: number) => ({
  invoiceDate: at(day),
  totalAmount,
});

const ZONES = [
  // Midnight UTC is still the evening before here
  { tz: "America/Los_Angeles", midnightUtcIsLocalDate: 5 },
  // ...and already midday of the same day (NZST, +12)
  { tz: "Pacific/Auckland", midnightUtcIsLocalDate: 6 },
  { tz: "Europe/London", midnightUtcIsLocalDate: 6 },
];

const originalTz = process.env.TZ;
after(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

for (const { tz, midnightUtcIsLocalDate } of ZONES) {
  describe(`in ${tz}`, () => {
    it("is really running in that zone", () => {
      process.env.TZ = tz;
      // The trap itself: a local getter on 6 April's midnight UTC
      assert.equal(
        new Date(at("2026-04-06")).getDate(),
        midnightUtcIsLocalDate,
      );
    });

    it("reads an invoice date as its UTC calendar day", () => {
      process.env.TZ = tz;
      assert.equal(invoiceDay(at("2026-04-06")), "2026-04-06");
      assert.equal(invoiceDay(new Date(at("2026-12-31"))), "2026-12-31");
      assert.equal(invoiceDay("2027-01-01"), "2027-01-01");
      assert.equal(invoiceDay("not a date"), "");
    });

    it("displays the same date", () => {
      process.env.TZ = tz;
      assert.equal(formatDate(at("2026-04-06")), "6 Apr 2026");
      assert.equal(formatDate(at("2026-04-05")), "5 Apr 2026");
      assert.equal(formatDate(at("2026-12-01")), "1 Dec 2026");
      assert.equal(formatDate(at("2026-12-31")), "31 Dec 2026");
      // The assistant's tool cards pass plain dates
      assert.equal(formatDate("2027-01-01"), "1 Jan 2027");
      assert.equal(formatDay("2026-09-14", { month: "long" }), "September");
    });

    it("puts 6 April in the new tax year and 5 April in the old one", () => {
      process.env.TZ = tz;
      assert.equal(fyStartOfInvoice(at("2026-04-06")), 2026);
      assert.equal(fyMonthIndexOfInvoice(at("2026-04-06")), 0);
      assert.equal(fyStartOfInvoice(at("2026-04-05")), 2025);
      assert.equal(fyMonthIndexOfInvoice(at("2026-04-05")), 11);
      assert.equal(fyStartOfInvoice(at("2026-12-31")), 2026);
      assert.equal(fyStartOfInvoice(at("2027-01-01")), 2026);
    });

    it("counts the 1st in its own month", () => {
      process.env.TZ = tz;
      assert.equal(invoiceMonthKey(at("2026-12-01")), "2026-12");
      const list = [inv("2026-11-30", 100), inv("2026-12-01", 250)];
      assert.deepEqual(
        inMonth(list, "2026-12").map((i) => i.totalAmount),
        [250],
      );
      const { revenue, count } = monthlyTotals(list, 2026);
      assert.equal(revenue[8], 250); // December is the ninth month from April
      assert.equal(revenue[7], 100);
      assert.equal(count[8], 1);
    });

    it("keeps the dashboard's year and month figures", () => {
      process.env.TZ = tz;
      const list = [
        inv("2025-04-03", 300), // 2025/26 by three days
        inv("2026-04-05", 50), // the last day of 2025/26
        inv("2026-04-06", 1000), // the first day of 2026/27
        inv("2026-12-01", 200),
        inv("2026-12-20", 30),
        inv("2026-11-20", 400),
      ];
      assert.deepEqual(
        inTaxYear(list, 2026).map((i) => i.totalAmount),
        [1000, 200, 30, 400],
      );
      assert.deepEqual(
        inTaxYear(list, 2025).map((i) => i.totalAmount),
        [50],
      );
      // 2025/26's slot for 1-5 April is its last
      assert.equal(monthlyTotals(list, 2025).revenue[11], 50);

      // Up to 1 December: the 20 December invoice isn't in yet
      assert.deepEqual(amountsUpTo(list, 2026, "2026-12-01"), [1000, 200, 400]);
      assert.deepEqual(amountsUpTo(list, 2026, null), [1000, 200, 30, 400]);

      // On 20 December: this month so far, against 1-20 November
      assert.deepEqual(monthToDate(list, "2026-12-20"), {
        current: 230,
        previous: 400,
      });
      // On the 1st, only the 1st counts, against the 1st of last month
      assert.deepEqual(monthToDate(list, "2026-12-01"), {
        current: 200,
        previous: 0,
      });
      // 31 March against a February that ends on the 28th
      assert.deepEqual(
        monthToDate([inv("2027-02-28", 10), inv("2027-03-31", 5)], "2027-03-31"),
        { current: 5, previous: 10 },
      );
      // Across the new year
      assert.deepEqual(
        monthToDate([inv("2026-12-31", 70), inv("2027-01-01", 9)], "2027-01-31"),
        { current: 9, previous: 70 },
      );

      assert.equal(daysSinceInvoiced(at("2026-12-01"), "2026-12-20"), 19);
      assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1);
      assert.equal(sameDayLastYear("2026-12-20"), "2025-12-20");
    });

    it("offers the tax years the export puts the invoices in", () => {
      process.env.TZ = tz;
      const dates = [
        "2025-04-03",
        "2026-04-05",
        "2026-04-06",
        "2026-12-31",
        "2027-01-01",
      ].map(at);
      // "Now" is the viewer's own: midday on 20 December is in 2026/27 anywhere
      const years = taxYearsOf(dates, new Date(2026, 11, 20, 12));
      assert.deepEqual(years, [2026, 2025, 2024]);
      for (const date of dates) {
        const { from, to } = fyBounds(fyStartOfInvoice(date));
        const d = new Date(date);
        assert.ok(d >= from && d < to, `${date} in ${fyStartOfInvoice(date)}`);
      }
    });
  });
}
