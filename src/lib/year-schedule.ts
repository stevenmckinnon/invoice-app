/**
 * The dashboard's year schedule: a tax year as twelve equal columns, April
 * to March, with each client's jobs drawn at their real dates and the
 * revenue by month on the same columns beneath. Pure, so the layout maths
 * is tested apart from the page; nothing here reads money (the revenue row
 * takes `monthlyTotals` from `dashboard-figures.ts`) or the clock.
 *
 * Columns follow the tax year's month slots (`fyMonthIndexOfDay`): April is
 * 6 to 30 April, March runs on to 5 April, because 1 to 5 April belongs to
 * the year that's ending. Every column is the same width whatever its days,
 * so a day's width varies a little by month: the revenue bars stand on the
 * same twelve columns and line up with the jobs above them.
 *
 * Dates are calendar days ("yyyy-mm-dd", see `calendar-date.ts`), never read
 * with local getters.
 */
import {
  type CalendarDay,
  daysBetween,
  formatMonth,
  invoiceDay,
} from "@/lib/calendar-date";
import { type StoredDay, type StripDay, toStripDays } from "@/lib/day-strip";
import { fyMonthIndexOfDay, fyStartOfDay } from "@/lib/tax-year";

const pad = (n: number) => String(n).padStart(2, "0");

export interface FyColumn {
  /** 0 = April … 11 = March */
  index: number;
  /** First and last calendar day in the column, inclusive */
  start: CalendarDay;
  end: CalendarDay;
  days: number;
  /** "Apr" */
  label: string;
  /** The calendar year and 0-based month the column is named after */
  year: number;
  month: number;
}

/** The twelve columns of tax year `fy` (the year it starts in) */
export const fyColumns = (fy: number): FyColumn[] =>
  Array.from({ length: 12 }, (_, index) => {
    const month = (index + 3) % 12;
    const year = month < 3 ? fy + 1 : fy;
    const lastOfMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const start = index === 0 ? `${fy}-04-06` : `${year}-${pad(month + 1)}-01`;
    const end =
      index === 11
        ? `${fy + 1}-04-05`
        : `${year}-${pad(month + 1)}-${pad(lastOfMonth)}`;
    return {
      index,
      start,
      end,
      days: daysBetween(start, end) + 1,
      label: formatMonth(year, month, "short"),
      year,
      month,
    };
  });

/** The column a day falls in, or null outside tax year `fy` */
export const columnOfDay = (day: CalendarDay, fy: number): number | null =>
  fyStartOfDay(day) === fy ? fyMonthIndexOfDay(day) : null;

/**
 * Where a day sits across the track, as fractions from 0 (6 April) to 1
 * (the end of 5 April): its left and right edges. Null outside the year.
 */
export const dayFraction = (
  day: CalendarDay,
  fy: number,
): { start: number; end: number } | null => {
  const index = columnOfDay(day, fy);
  if (index === null) return null;
  const column = fyColumns(fy)[index];
  const offset = daysBetween(column.start, day);
  return {
    start: (index + offset / column.days) / 12,
    end: (index + (offset + 1) / column.days) / 12,
  };
};

/**
 * Today on the schedule, when it's in the year shown: where the line goes
 * (the middle of today) and where months still to come begin (the start of
 * next month's column; 1 when today is in March).
 */
export const todayMark = (today: CalendarDay, fy: number) => {
  const at = dayFraction(today, fy);
  if (!at) return null;
  const index = columnOfDay(today, fy)!;
  return {
    at: (at.start + at.end) / 2,
    column: index,
    futureFrom: (index + 1) / 12,
  };
};

/**
 * Each column's place relative to today: a past month, the month in
 * progress, or one still to come. A past year is all past; a future year
 * all to come.
 */
export const columnStates = (
  fy: number,
  today: CalendarDay,
): Array<"past" | "current" | "future"> => {
  const todayFy = fyStartOfDay(today);
  const current = todayFy === fy ? fyMonthIndexOfDay(today) : null;
  return Array.from({ length: 12 }, (_, i) =>
    current === null
      ? fy < todayFy
        ? "past"
        : "future"
      : i < current
        ? "past"
        : i === current
          ? "current"
          : "future",
  );
};

// ---------------------------------------------------------------------------
// Jobs

export interface ScheduleInvoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: Date | string;
  showName: string;
  clientName: string | null;
  status: string;
  days: StoredDay[];
}

/** One unbroken stretch of a job's days, drawn as one run of marks */
export interface ScheduleRun {
  /** Every date from first to last, days off filled; empty if undated */
  days: StripDay[];
  first: CalendarDay;
  last: CalendarDay;
  /** Left and right edges across the track, 0 to 1 */
  start: number;
  end: number;
  /** The column the run starts in */
  column: number;
}

export interface ScheduleJob {
  id: string;
  invoiceNumber: string;
  /** The short tag drawn under the marks: "2607" for "INV-2607" */
  tag: string;
  job: string;
  status: string;
  /** Not sent yet: drawn outlined, never counted as money */
  draft: boolean;
  /**
   * False for a count-based invoice (no dated days): drawn as one neutral
   * mark at its invoice date so the client's row isn't missing it
   */
  dated: boolean;
  runs: ScheduleRun[];
  /** Dated days in the year (stored rows, not days off) */
  dayCount: number;
  first: CalendarDay;
  last: CalendarDay;
}

export interface ScheduleLane {
  client: string;
  jobs: ScheduleJob[];
  dayCount: number;
}

/** A gap longer than this many days off splits a job into two runs */
export const MAX_GAP_DAYS = 2;

export const NO_CLIENT = "No client";

/** "INV-2607" → "2607"; a number with no digits at its end stays whole */
export const shortTag = (invoiceNumber: string) =>
  invoiceNumber.match(/(\d+)\s*$/)?.[1] ?? invoiceNumber.slice(0, 8);

/** Split a job's days (gaps filled as "off") at long stretches of days off */
export const splitRuns = (days: StripDay[]): StripDay[][] => {
  const runs: StripDay[][] = [];
  let current: StripDay[] = [];
  let off: StripDay[] = [];
  for (const day of days) {
    if (day.type === "off") {
      off.push(day);
      continue;
    }
    if (current.length && off.length > MAX_GAP_DAYS) {
      runs.push(current);
      current = [];
    } else if (current.length) {
      current.push(...off);
    }
    off = [];
    current.push(day);
  }
  if (current.length) runs.push(current);
  return runs;
};

/** Where a stretch of days in the year sits on the drawing */
const span = (first: CalendarDay, last: CalendarDay, fy: number) => ({
  start: dayFraction(first, fy)!.start,
  end: dayFraction(last, fy)!.end,
  column: columnOfDay(first, fy)!,
});

const toRun = (days: StripDay[], fy: number): ScheduleRun => {
  const first = days[0].date;
  const last = days[days.length - 1].date;
  return { days, first, last, ...span(first, last, fy) };
};

/**
 * The year's jobs, one lane per client. An invoice belongs to the year of
 * its invoice date, as every figure on the dashboard does; days that fall
 * outside the year are left off the drawing. Void invoices aren't drawn at
 * all (they were replaced); drafts are, marked as drafts. Pencils never
 * reach this: they aren't invoices. Callers pass one currency.
 */
export const buildSchedule = (
  invoices: ScheduleInvoice[],
  fy: number,
): ScheduleLane[] => {
  const lanes = new Map<string, ScheduleJob[]>();

  for (const inv of invoices) {
    if (inv.status === "void") continue;
    const date = invoiceDay(inv.invoiceDate);
    if (!date || fyStartOfDay(date) !== fy) continue;

    const inYear = inv.days.filter((d) => fyStartOfDay(d.date) === fy);
    const runs = inYear.length
      ? splitRuns(toStripDays(inYear)).map((days) => toRun(days, fy))
      : [
          {
            days: [],
            first: date,
            last: date,
            ...span(date, date, fy),
          },
        ];

    const job: ScheduleJob = {
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      tag: shortTag(inv.invoiceNumber),
      job: inv.showName,
      status: inv.status,
      draft: inv.status === "draft",
      dated: inYear.length > 0,
      runs,
      dayCount: inYear.length,
      first: runs[0].first,
      last: runs[runs.length - 1].last,
    };
    const client = inv.clientName?.trim() || NO_CLIENT;
    lanes.set(client, [...(lanes.get(client) ?? []), job]);
  }

  return [...lanes.entries()]
    .map(([client, jobs]) => ({
      client,
      jobs: jobs.sort(
        (a, b) =>
          a.first.localeCompare(b.first) ||
          a.invoiceNumber.localeCompare(b.invoiceNumber),
      ),
      dayCount: jobs.reduce((n, j) => n + j.dayCount, 0),
    }))
    .sort(
      (a, b) =>
        b.jobs.length - a.jobs.length ||
        b.dayCount - a.dayCount ||
        a.client.localeCompare(b.client),
    );
};

/** "6 jobs, 23 days"; days left out when none are dated */
export const laneSummary = (lane: ScheduleLane) => {
  const jobs = `${lane.jobs.length} ${lane.jobs.length === 1 ? "job" : "jobs"}`;
  return lane.dayCount > 0
    ? `${jobs}, ${lane.dayCount} ${lane.dayCount === 1 ? "day" : "days"}`
    : jobs;
};

// ---------------------------------------------------------------------------
// Placing runs in pixels

export interface RunBox {
  key: string;
  /** Natural left and right edges, 0 to 1 across the track */
  start: number;
  end: number;
  /** Slots drawn in the run (days off included) */
  slots: number;
  /** The run would rather stay inside this span (its month), 0 to 1 */
  bound?: [number, number];
}

export interface PlacedRun {
  key: string;
  x: number;
  w: number;
}

export interface PlaceOptions {
  /** The narrowest a day may be drawn */
  minDayPx: number;
  /** The narrowest any run may be, so a single day still reads */
  minRunPx: number;
  /** Space kept between neighbouring runs */
  gapPx: number;
}

/**
 * Lays one lane's runs out in pixels without overlaps. Each run is at least
 * `minDayPx` a day (and `minRunPx` overall); a run that has to widen grows
 * inside its own month where it can, so it stays over the right column, and
 * a run that would touch its neighbour is pushed along rather than drawn on
 * top of it. If that pushes the last run past the end of the track, runs
 * are pulled back from the right. Order on the track is the order of
 * natural start.
 */
export const placeRuns = (
  runs: RunBox[],
  width: number,
  { minDayPx, minRunPx, gapPx }: PlaceOptions,
): PlacedRun[] => {
  const placed = [...runs]
    .sort((a, b) => a.start - b.start || a.key.localeCompare(b.key))
    .map((run) => {
      const natural = (run.end - run.start) * width;
      const w = Math.max(natural, run.slots * minDayPx, minRunPx);
      let x = run.start * width;
      if (run.bound) {
        const left = run.bound[0] * width;
        const right = run.bound[1] * width;
        if (x + w > right) x = Math.max(left, right - w);
      }
      return { key: run.key, x, w };
    });

  // Push right past each neighbour
  for (let i = 1; i < placed.length; i++) {
    const prev = placed[i - 1];
    placed[i].x = Math.max(placed[i].x, prev.x + prev.w + gapPx);
  }
  // Pull back from the end of the track
  let limit = width;
  for (let i = placed.length - 1; i >= 0; i--) {
    if (placed[i].x + placed[i].w > limit) placed[i].x = limit - placed[i].w;
    limit = placed[i].x - gapPx;
  }
  // Only a track too crowded for every run can push one off the start
  for (const run of placed) run.x = Math.max(0, run.x);

  return placed;
};

export interface LabelBox {
  key: string;
  /** Where the label would like to centre, in px */
  center: number;
  width: number;
}

/**
 * Places tags under the runs on up to `rows` lines: each takes the first
 * line where it clears the tag before it, centred under its run but kept on
 * the track. A tag with no room on any line is null and isn't drawn; the
 * run's link still names it, and so does the list for screen readers.
 */
export const placeLabels = (
  labels: LabelBox[],
  trackWidth: number,
  rows = 2,
  gapPx = 4,
): Map<string, { x: number; row: number } | null> => {
  const ends = Array<number>(rows).fill(-Infinity);
  const result = new Map<string, { x: number; row: number } | null>();
  for (const label of [...labels].sort((a, b) => a.center - b.center)) {
    const x = Math.min(
      Math.max(0, label.center - label.width / 2),
      Math.max(0, trackWidth - label.width),
    );
    const row = ends.findIndex((end) => x >= end + gapPx);
    if (row === -1) {
      result.set(label.key, null);
    } else {
      ends[row] = x + label.width;
      result.set(label.key, { x, row });
    }
  }
  return result;
};

/**
 * A run's place inside one month, for the phone's month rows: 0 to 1 across
 * that month. A run that carries on into the next month is cut at the end
 * of this one (the job's link and dates say where it really ends).
 */
export const runInColumn = (run: ScheduleRun, fy: number) => {
  const left = run.column / 12;
  return {
    start: (run.start - left) * 12,
    end: Math.min(1, (run.end - left) * 12),
    days: run.days.filter((d) => columnOfDay(d.date, fy) === run.column),
  };
};
