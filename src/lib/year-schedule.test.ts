/**
 * The year schedule's layout: tax-year columns (1 to 5 April belong to the
 * year ending), a day's place across the track, runs that never overlap,
 * and revenue columns that line up with the jobs above them.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { monthlyTotals } from "@/lib/dashboard-figures";
import type { StoredDay } from "@/lib/day-strip";
import { toStripDays } from "@/lib/day-strip";
import { fyMonthIndexOfInvoice } from "@/lib/tax-year";
import {
  buildSchedule,
  columnOfDay,
  columnStates,
  dayFraction,
  fyColumns,
  laneSummary,
  MAX_GAP_DAYS,
  placeLabels,
  placeRuns,
  runInColumn,
  type ScheduleInvoice,
  shortTag,
  splitRuns,
  todayMark,
} from "@/lib/year-schedule";

const work = (date: string, overtimeHours = 0): StoredDay => ({
  date,
  type: "work",
  overtimeHours,
});

const invoice = (
  over: Partial<ScheduleInvoice> & { id: string },
): ScheduleInvoice => ({
  invoiceNumber: `INV-${over.id}`,
  invoiceDate: "2026-09-14T00:00:00.000Z",
  showName: "Job",
  clientName: "WWE",
  status: "sent",
  days: [],
  ...over,
});

describe("fyColumns", () => {
  const columns = fyColumns(2026);

  it("runs April to March, twelve columns", () => {
    assert.equal(columns.length, 12);
    assert.deepEqual(
      columns.map((c) => c.label),
      [
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sept",
        "Oct",
        "Nov",
        "Dec",
        "Jan",
        "Feb",
        "Mar",
      ],
    );
  });

  it("starts April on the 6th and runs March on to 5 April", () => {
    assert.equal(columns[0].start, "2026-04-06");
    assert.equal(columns[0].days, 25);
    assert.equal(columns[11].start, "2027-03-01");
    assert.equal(columns[11].end, "2027-04-05");
    assert.equal(columns[11].days, 36);
  });

  it("covers every day of the year once", () => {
    assert.equal(
      columns.reduce((n, c) => n + c.days, 0),
      365,
    );
    // A leap February
    assert.equal(fyColumns(2027)[10].days, 29);
  });
});

describe("columnOfDay and dayFraction", () => {
  it("puts 1 to 5 April in the ending year's March column", () => {
    assert.equal(columnOfDay("2027-04-05", 2026), 11);
    assert.equal(columnOfDay("2027-04-05", 2027), null);
    assert.equal(columnOfDay("2027-04-06", 2027), 0);
    assert.equal(columnOfDay("2026-04-05", 2026), null);
  });

  it("starts the year at 0 and ends it at 1", () => {
    assert.equal(dayFraction("2026-04-06", 2026)!.start, 0);
    assert.ok(Math.abs(dayFraction("2027-04-05", 2026)!.end - 1) < 1e-12);
  });

  it("puts the first of a month on its column's edge", () => {
    assert.equal(dayFraction("2026-09-01", 2026)!.start, 5 / 12);
    assert.equal(dayFraction("2026-08-31", 2026)!.end, 5 / 12);
  });

  it("is null outside the year", () => {
    assert.equal(dayFraction("2026-04-05", 2026), null);
  });
});

describe("todayMark and columnStates", () => {
  it("marks today and hatches from next month", () => {
    const mark = todayMark("2026-12-20", 2026)!;
    assert.equal(mark.column, 8);
    assert.equal(mark.futureFrom, 9 / 12);
    assert.ok(mark.at > 8 / 12 && mark.at < 9 / 12);
  });

  it("has no line for another year", () => {
    assert.equal(todayMark("2026-12-20", 2025), null);
  });

  it("on 3 April today is still in the ending year's last column", () => {
    assert.equal(todayMark("2027-04-03", 2026)!.column, 11);
    assert.equal(todayMark("2027-04-03", 2027), null);
  });

  it("knows past, current and future months", () => {
    const states = columnStates(2026, "2026-12-20");
    assert.deepEqual(states.slice(7, 10), ["past", "current", "future"]);
    assert.ok(columnStates(2025, "2026-12-20").every((s) => s === "past"));
    assert.ok(columnStates(2027, "2026-12-20").every((s) => s === "future"));
  });
});

describe("month totals line up with the columns", () => {
  it("adds each invoice into the column its date sits in", () => {
    const dates = ["2026-04-06", "2026-09-14", "2027-04-03", "2027-03-31"];
    const totals = monthlyTotals(
      dates.map((d) => ({
        invoiceDate: `${d}T00:00:00.000Z`,
        totalAmount: 100,
      })),
      2026,
    );
    for (const d of dates) {
      assert.equal(columnOfDay(d, 2026), fyMonthIndexOfInvoice(d));
    }
    assert.equal(totals.revenue[0], 100);
    assert.equal(totals.revenue[5], 100);
    // 31 March and 3 April share the March column
    assert.equal(totals.revenue[11], 200);
  });
});

describe("splitRuns", () => {
  it("keeps a short break inside one run", () => {
    const days = toStripDays([work("2026-09-01"), work("2026-09-03")]);
    assert.equal(splitRuns(days).length, 1);
    assert.equal(splitRuns(days)[0].length, 3);
  });

  it("splits at a break longer than the limit", () => {
    const gap = MAX_GAP_DAYS + 2; // days apart, so MAX_GAP_DAYS + 1 off
    const second = `2026-09-${String(1 + gap).padStart(2, "0")}`;
    const runs = splitRuns(toStripDays([work("2026-09-01"), work(second)]));
    assert.equal(runs.length, 2);
    assert.ok(runs.every((r) => r.every((d) => d.type !== "off")));
  });
});

describe("buildSchedule", () => {
  const year = buildSchedule(
    [
      invoice({
        id: "2607",
        showName: "Triplemania 34",
        days: [
          { date: "2026-09-13", type: "travel", overtimeHours: 0 },
          work("2026-09-14"),
          work("2026-09-15", 2),
          { date: "2026-09-16", type: "dark", overtimeHours: 0 },
        ],
      }),
      invoice({ id: "2601", invoiceDate: "2026-05-10T00:00:00.000Z" }),
      invoice({ id: "2609", status: "draft", days: [work("2026-12-01")] }),
      invoice({ id: "2608", status: "void", days: [work("2026-12-01")] }),
      // Last year's, by invoice date
      invoice({ id: "2501", invoiceDate: "2026-04-03T00:00:00.000Z" }),
      invoice({ id: "3001", clientName: null }),
    ],
    2026,
  );

  it("is one lane per client, busiest first", () => {
    assert.deepEqual(
      year.map((l) => l.client),
      ["WWE", "No client"],
    );
  });

  it("leaves void invoices and other years off", () => {
    const ids = year.flatMap((l) => l.jobs.map((j) => j.id));
    assert.ok(!ids.includes("2608"));
    assert.ok(!ids.includes("2501"));
  });

  it("marks drafts and count-based invoices", () => {
    const jobs = new Map(year[0].jobs.map((j) => [j.id, j]));
    assert.equal(jobs.get("2609")!.draft, true);
    assert.equal(jobs.get("2601")!.dated, false);
    // A count-based invoice is one mark at its invoice date
    assert.equal(jobs.get("2601")!.runs[0].first, "2026-05-10");
    assert.equal(jobs.get("2601")!.runs[0].days.length, 0);
  });

  it("orders jobs by date and counts dated days", () => {
    assert.deepEqual(
      year[0].jobs.map((j) => j.id),
      ["2601", "2607", "2609"],
    );
    assert.equal(year[0].dayCount, 5);
    assert.equal(laneSummary(year[0]), "3 jobs, 5 days");
    assert.equal(laneSummary(year[1]), "1 job");
  });

  it("clips days outside the year", () => {
    const [lane] = buildSchedule(
      [
        invoice({
          id: "1",
          invoiceDate: "2027-04-05T00:00:00.000Z",
          days: [work("2027-04-04"), work("2027-04-05"), work("2027-04-06")],
        }),
      ],
      2026,
    );
    assert.equal(lane.jobs[0].dayCount, 2);
    assert.equal(lane.jobs[0].last, "2027-04-05");
  });
});

describe("placeRuns", () => {
  const options = { minDayPx: 4, minRunPx: 8, gapPx: 2 };

  it("gives every day at least the minimum width", () => {
    const [run] = placeRuns(
      [{ key: "a", start: 0.5, end: 0.5 + 3 / 365, slots: 3 }],
      600,
      options,
    );
    assert.ok(run.w >= 12);
    assert.equal(run.x, 300);
  });

  it("never lets neighbours overlap", () => {
    const placed = placeRuns(
      [
        { key: "a", start: 0.4, end: 0.41, slots: 6 },
        { key: "b", start: 0.405, end: 0.415, slots: 4 },
        { key: "c", start: 0.406, end: 0.42, slots: 4 },
      ],
      800,
      options,
    );
    for (let i = 1; i < placed.length; i++) {
      assert.ok(placed[i].x >= placed[i - 1].x + placed[i - 1].w + 2);
    }
  });

  it("widens within its month before spilling over the edge", () => {
    const [run] = placeRuns(
      [{ key: "a", start: 0.49, end: 0.5, slots: 10, bound: [5 / 12, 6 / 12] }],
      1200,
      options,
    );
    // 40px wide, ending at the month's edge (600px), not past it
    assert.equal(run.w, 40);
    assert.equal(run.x + run.w, 600);
  });

  it("pulls runs back inside the end of the track", () => {
    const placed = placeRuns(
      [
        { key: "a", start: 0.99, end: 0.995, slots: 5 },
        { key: "b", start: 0.995, end: 1, slots: 5 },
      ],
      400,
      options,
    );
    const last = placed[placed.length - 1];
    assert.ok(last.x + last.w <= 400);
    assert.ok(placed[1].x >= placed[0].x + placed[0].w + 2);
  });
});

describe("placeLabels", () => {
  it("drops a clashing tag to the second line, then hides it", () => {
    const placed = placeLabels(
      [
        { key: "a", center: 100, width: 30 },
        { key: "b", center: 110, width: 30 },
        { key: "c", center: 112, width: 30 },
      ],
      600,
    );
    assert.equal(placed.get("a")!.row, 0);
    assert.equal(placed.get("b")!.row, 1);
    assert.equal(placed.get("c"), null);
  });

  it("keeps tags on the track", () => {
    const placed = placeLabels([{ key: "a", center: 595, width: 30 }], 600);
    assert.equal(placed.get("a")!.x, 570);
  });
});

describe("runInColumn", () => {
  it("cuts a run that crosses into the next month at its end", () => {
    const [lane] = buildSchedule(
      [
        invoice({
          id: "1",
          days: [work("2026-09-29"), work("2026-09-30"), work("2026-10-01")],
        }),
      ],
      2026,
    );
    const part = runInColumn(lane.jobs[0].runs[0], 2026);
    assert.equal(part.end, 1);
    assert.equal(part.days.length, 2);
    assert.ok(Math.abs(part.start - 28 / 30) < 1e-9);
  });
});

describe("shortTag", () => {
  it("keeps the number's digits", () => {
    assert.equal(shortTag("INV-2607"), "2607");
    assert.equal(shortTag("Caley"), "Caley");
  });
});
