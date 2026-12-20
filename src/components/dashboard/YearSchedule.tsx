"use client";

import { useEffect, useRef, useState } from "react";

import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { TRAVEL_HATCH } from "@/components/invoice/day-fills";
import { describeDays } from "@/components/invoice/DayMarks";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { type CalendarDay, formatDay } from "@/lib/calendar-date";
import type { StripDay } from "@/lib/day-strip";
import { getInvoiceStatusConfig } from "@/lib/invoice-status";
import { formatFy } from "@/lib/tax-year";
import { cn, formatCurrency } from "@/lib/utils";
import {
  columnStates,
  fyColumns,
  laneSummary,
  placeLabels,
  placeRuns,
  runInColumn,
  type ScheduleJob,
  type ScheduleLane,
  type ScheduleRun,
  todayMark,
} from "@/lib/year-schedule";

/**
 * The year at a glance: one row per client with each job drawn at its real
 * dates, and the revenue by month on the same twelve columns beneath. From
 * lg up it's a chart; below, the same year as twelve month rows you can tap
 * open. Either way it isn't a silent picture: the client rows are a list of
 * job links named in words (number, job, dates, days, status), the revenue
 * row is a list of month amounts, and the phone's rows open into lists of
 * links, as the Diary's calendar is backed by its list.
 *
 * Money comes in as stored totals by month (`monthlyTotals`); nothing here
 * adds anything up. Drafts are outlined, count-based jobs one neutral mark.
 */
export interface YearScheduleProps {
  lanes: ScheduleLane[];
  fy: number;
  today: CalendarDay;
  currency: string;
  /** Invoiced by month, April first (issued only) */
  revenue: number[];
  /** Last year's months, or null with no last year to compare */
  previous: number[] | null;
  /** Like-for-like change, or null when there's nothing to compare against */
  change: number | null;
  /** "this point last year", or "2025/26" for a past year */
  changeAgainst: string;
}

/** Desktop: the narrowest day, with a 1px gap, so a drawn day is 4px */
const DESKTOP = { minDayPx: 5, minRunPx: 8, gapPx: 3 };
const PHONE = { minDayPx: 5, minRunPx: 8, gapPx: 2 };
const TAG_PX_PER_CHAR = 6.2;

/** Watches an element's width; 0 until it has been measured */
const useWidth = <T extends HTMLElement>() => {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
};

const HATCH = {
  backgroundImage:
    "repeating-linear-gradient(135deg, var(--hatch) 0 1px, transparent 1px 7px)",
};
const COLUMN_RULES = {
  backgroundImage:
    "linear-gradient(to right, var(--border) 1px, transparent 1px)",
  backgroundSize: "calc(100% / 12) 100%",
  boxShadow: "inset -1px 0 0 var(--border)",
};

const statusWord = (status: string) => getInvoiceStatusConfig(status).label;

/** "13 to 18 Sept 2026", or one day */
const jobDates = (job: ScheduleJob) =>
  job.first === job.last
    ? formatDay(job.first)
    : `${formatDay(job.first, { day: "numeric", month: "short" })} to ${formatDay(job.last)}`;

const allDays = (job: ScheduleJob) => job.runs.flatMap((r) => r.days);

/** What a job's link says: everything the marks show, in words */
const jobName = (job: ScheduleJob) =>
  [
    job.invoiceNumber,
    job.job,
    job.dated ? jobDates(job) : `invoiced ${jobDates(job)}, no dated days`,
    job.dated && describeDays(allDays(job)),
    statusWord(job.status),
  ]
    .filter(Boolean)
    .join(", ");

const dayClass = (day: StripDay, draft: boolean) =>
  cn(
    "relative min-w-0 flex-1 first:rounded-l-mark last:rounded-r-mark",
    day.type === "work" &&
      (draft ? "inset-ring-[1.5px] inset-ring-primary" : "bg-primary"),
    day.type === "travel" &&
      (draft ? "inset-ring-[1.5px] inset-ring-primary-line" : TRAVEL_HATCH),
    day.type === "dark" &&
      (draft ? "inset-ring-[1.5px] inset-ring-day-dark" : "bg-day-dark"),
    day.overtimeHours > 0 &&
      "after:bg-foreground after:absolute after:-top-1.5 after:left-1/2 after:size-[3px] after:-translate-x-1/2 after:rounded-full",
  );

/** A run's marks; a count-based job is one neutral mark */
const RunMarks = ({
  days,
  draft,
  className,
}: {
  days: StripDay[];
  draft: boolean;
  className?: string;
}) => (
  <span aria-hidden="true" className={cn("flex size-full gap-px", className)}>
    {days.length === 0 ? (
      <span className="bg-muted inset-ring-muted-foreground rounded-mark flex-1 inset-ring-[1.5px]" />
    ) : (
      days.map((day) => (
        <span key={day.date} className={dayClass(day, draft)} />
      ))
    )}
  </span>
);

const JobTooltip = ({ job }: { job: ScheduleJob }) => (
  <TooltipContent>
    <p className="font-semibold">{job.job}</p>
    <p>
      {job.invoiceNumber} · {statusWord(job.status)}
    </p>
    <p>
      {job.dated ? jobDates(job) : `Invoiced ${jobDates(job)}, no dated days`}
    </p>
    {job.dated && <p>{describeDays(allDays(job))}</p>}
  </TooltipContent>
);

const LINK_FOCUS =
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";

/** The legend, shared by both layouts */
export const ScheduleLegend = ({
  drafts,
  undated,
}: {
  drafts: boolean;
  undated: boolean;
}) => (
  <ul
    className="text-caption text-foreground-2 flex flex-wrap gap-x-4 gap-y-1.5"
    aria-label="Key"
  >
    <li className="flex items-center gap-1.5">
      <span className="bg-primary rounded-mark h-3 w-2.5" aria-hidden="true" />
      Work
    </li>
    <li className="flex items-center gap-1.5">
      <span
        className={cn(TRAVEL_HATCH, "rounded-mark h-3 w-2.5")}
        aria-hidden="true"
      />
      Travel
    </li>
    <li className="flex items-center gap-1.5">
      <span className="bg-day-dark rounded-mark h-3 w-2.5" aria-hidden="true" />
      Dark
    </li>
    <li className="flex items-center gap-1.5">
      <span className="relative h-3 w-2.5" aria-hidden="true">
        <span className="bg-foreground absolute top-1 left-1/2 size-[3px] -translate-x-1/2 rounded-full" />
      </span>
      Overtime
    </li>
    {drafts && (
      <li className="flex items-center gap-1.5">
        <span
          className="inset-ring-primary rounded-mark h-3 w-2.5 inset-ring-[1.5px]"
          aria-hidden="true"
        />
        Draft
      </li>
    )}
    {undated && (
      <li className="flex items-center gap-1.5">
        <span
          className="bg-muted inset-ring-muted-foreground rounded-mark h-3 w-2.5 inset-ring-[1.5px]"
          aria-hidden="true"
        />
        No dated days
      </li>
    )}
  </ul>
);

// ---------------------------------------------------------------------------
// Desktop

const MARK_TOP = 12;
const MARK_H = 24;
const TAG_ROW_H = 13;

const DesktopLane = ({
  lane,
  fy,
  width,
  futureFrom,
}: {
  lane: ScheduleLane;
  fy: number;
  width: number;
  futureFrom: number | null;
}) => {
  const runs = lane.jobs.flatMap((job) =>
    job.runs.map((run, i) => ({ job, run, first: i === 0 })),
  );
  const keyOf = (job: ScheduleJob, run: ScheduleRun) =>
    `${job.id}:${run.first}`;
  const placed = new Map(
    placeRuns(
      runs.map(({ job, run }) => ({
        key: keyOf(job, run),
        start: run.start,
        end: run.end,
        slots: Math.max(1, run.days.length),
        bound: [run.column / 12, (run.column + 1) / 12] as [number, number],
      })),
      width,
      DESKTOP,
    ).map((p) => [p.key, p]),
  );
  const tags = placeLabels(
    runs
      .filter((r) => r.first)
      .map(({ job, run }) => {
        const box = placed.get(keyOf(job, run))!;
        return {
          key: job.id,
          center: box.x + box.w / 2,
          width: job.tag.length * TAG_PX_PER_CHAR + 2,
        };
      }),
    width,
  );
  const twoRows = [...tags.values()].some((t) => t?.row === 1);
  const height = MARK_TOP + MARK_H + 4 + TAG_ROW_H * (twoRows ? 2 : 1) + 6;
  const name = `${lane.client}: ${laneSummary(lane)}`;

  return (
    <li className="border-border grid grid-cols-[var(--label-w)_minmax(0,1fr)] border-t">
      <div className="flex min-w-0 flex-col justify-center pr-4">
        <span className="text-label line-clamp-2 font-medium">
          {lane.client}
        </span>
        <span className="text-caption text-muted-foreground">
          {laneSummary(lane)}
        </span>
      </div>
      <div className="relative" style={{ ...COLUMN_RULES, height }}>
        {/* The lane's quiet band, as far as today */}
        <div
          aria-hidden="true"
          className="bg-foreground/[0.03] absolute left-0"
          style={{
            top: MARK_TOP,
            height: MARK_H,
            right: futureFrom === null ? 0 : `${(1 - futureFrom) * 100}%`,
          }}
        />
        {futureFrom !== null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0"
            style={{ ...HATCH, left: `${futureFrom * 100}%` }}
          />
        )}
        {width > 0 && (
          <ul aria-label={`Jobs for ${name}`}>
            {runs.map(({ job, run, first }) => {
              const box = placed.get(keyOf(job, run))!;
              const tag = first ? tags.get(job.id) : null;
              return (
                <li key={keyOf(job, run)}>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Link
                          href={`/invoices/${job.id}`}
                          prefetch={false}
                          transitionTypes={["forward"]}
                          aria-label={jobName(job)}
                          // A job in two runs is one stop: the later runs
                          // repeat the first's link for the pointer only
                          tabIndex={first ? undefined : -1}
                          aria-hidden={first ? undefined : true}
                          className={cn(
                            "group rounded-mark absolute",
                            // At least 24px wide to the pointer, however thin the run
                            "before:absolute before:inset-y-0 before:left-1/2 before:w-full before:min-w-6 before:-translate-x-1/2 before:content-['']",
                            LINK_FOCUS,
                          )}
                          style={{
                            left: box.x,
                            width: box.w,
                            top: MARK_TOP,
                            height: MARK_H,
                          }}
                        />
                      }
                    >
                      <RunMarks days={run.days} draft={job.draft} />
                      {tag && (
                        <span
                          aria-hidden="true"
                          className="text-muted-foreground group-hover:text-foreground group-focus-visible:text-foreground absolute font-mono text-[10px] leading-none tracking-tight whitespace-nowrap"
                          style={{
                            left: tag.x - box.x,
                            top: MARK_H + 4 + tag.row * TAG_ROW_H,
                          }}
                        >
                          {job.tag}
                        </span>
                      )}
                    </TooltipTrigger>
                    <JobTooltip job={job} />
                  </Tooltip>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </li>
  );
};

const REVENUE_H = 156;
const VALUE_SPACE = 24;

const RevenueRow = ({
  fy,
  currency,
  revenue,
  previous,
  states,
  futureFrom,
}: {
  fy: number;
  currency: string;
  revenue: number[];
  previous: number[] | null;
  states: ReturnType<typeof columnStates>;
  futureFrom: number | null;
}) => {
  const columns = fyColumns(fy);
  const max = Math.max(
    1,
    ...revenue.filter((_, i) => states[i] !== "future"),
    ...(previous ?? []),
  );
  const barH = (value: number) =>
    Math.max(2, (value / max) * (REVENUE_H - VALUE_SPACE - 6));

  return (
    <div className="border-border grid grid-cols-[var(--label-w)_minmax(0,1fr)] border-t">
      <div className="flex flex-col justify-between pt-3 pr-4 pb-2.5">
        <span className="text-label font-medium">Revenue</span>
        <span className="text-micro text-muted-foreground space-y-1">
          {previous && (
            <span className="flex items-center gap-1.5">
              <span
                className="bg-muted-foreground h-0.5 w-3"
                aria-hidden="true"
              />
              {formatFy(fy - 1)}
            </span>
          )}
          <span className="block">By invoice date, {currency}</span>
        </span>
      </div>
      <div className="relative" style={{ ...COLUMN_RULES, height: REVENUE_H }}>
        {futureFrom !== null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0"
            style={{ ...HATCH, left: `${futureFrom * 100}%` }}
          />
        )}
        <ol
          className="absolute inset-0 grid grid-cols-12"
          aria-label={`Invoiced by month, ${formatFy(fy)}`}
        >
          {columns.map((column, i) => {
            const state = states[i];
            const value = revenue[i];
            const last = previous?.[i] ?? 0;
            return (
              <li
                key={column.index}
                className="relative flex flex-col items-center justify-end"
              >
                <span className="sr-only">
                  {column.label}:{" "}
                  {state === "future"
                    ? "still to come"
                    : `${formatCurrency(value, currency)} invoiced${state === "current" ? " so far" : ""}`}
                  {previous &&
                    `, ${formatCurrency(last, currency)} in ${formatFy(fy - 1)}`}
                </span>
                {state !== "future" && value > 0 && (
                  <span
                    aria-hidden="true"
                    // Above the bar or last year's mark, whichever is higher
                    className="text-micro figures text-foreground absolute left-1/2 -translate-x-1/2 font-semibold whitespace-nowrap"
                    style={{
                      bottom:
                        Math.max(barH(value), last > 0 ? barH(last) : 0) + 6,
                    }}
                  >
                    {formatCurrency(value, currency, { decimals: 0 })}
                  </span>
                )}
                {state !== "future" &&
                  (value > 0 ? (
                    <span
                      aria-hidden="true"
                      className="bg-bar relative w-[34%] max-w-7 rounded-t-[3px] shadow-[inset_0_2px_0_var(--foreground)]"
                      style={{
                        height: barH(value),
                        // The month in progress is hatched: so far, not final
                        ...(state === "current"
                          ? {
                              backgroundImage:
                                "repeating-linear-gradient(135deg, var(--card) 0 1.5px, transparent 1.5px 5px)",
                            }
                          : {}),
                      }}
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="bg-input h-px w-[38%]"
                    />
                  ))}
                {previous && last > 0 && (
                  <span
                    aria-hidden="true"
                    className="bg-muted-foreground absolute left-1/2 h-0.5 w-[50%] max-w-10 -translate-x-1/2"
                    style={{ bottom: barH(last) - 1 }}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};

const DesktopSchedule = ({
  lanes,
  fy,
  today,
  currency,
  revenue,
  previous,
}: YearScheduleProps) => {
  const [trackRef, width] = useWidth<HTMLDivElement>();
  const columns = fyColumns(fy);
  const mark = todayMark(today, fy);
  const states = columnStates(fy, today);
  const futureFrom = mark && mark.futureFrom < 1 ? mark.futureFrom : null;

  return (
    <div className="relative [--label-w:140px] xl:[--label-w:168px]">
      <div
        aria-hidden="true"
        className="grid grid-cols-[var(--label-w)_minmax(0,1fr)]"
      >
        <span className="text-caption text-muted-foreground self-end pr-4 pb-2 font-medium">
          {columns[0].label} {fy} to {columns[11].label} {fy + 1}
        </span>
        <div ref={trackRef} className="grid grid-cols-12">
          {columns.map((c, i) => (
            <span
              key={c.index}
              className={cn(
                "text-micro pb-2 pl-1.5 font-medium",
                states[i] === "current"
                  ? "text-foreground font-semibold"
                  : "text-muted-foreground",
              )}
            >
              {c.label}
            </span>
          ))}
        </div>
      </div>
      <ul aria-label={`Jobs by client, ${formatFy(fy)}`}>
        {lanes.map((lane) => (
          <DesktopLane
            key={lane.client}
            lane={lane}
            fy={fy}
            width={width}
            futureFrom={futureFrom}
          />
        ))}
      </ul>
      <RevenueRow
        fy={fy}
        currency={currency}
        revenue={revenue}
        previous={previous}
        states={states}
        futureFrom={futureFrom}
      />
      {mark && (
        <div
          aria-hidden="true"
          className="border-foreground pointer-events-none absolute bottom-0 z-[1] w-0 border-l-[1.5px]"
          style={{
            top: 26,
            left: `calc(var(--label-w) + (100% - var(--label-w)) * ${mark.at})`,
          }}
        >
          <span className="bg-foreground text-background absolute top-1 left-1.5 rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap">
            {formatDay(today, { day: "numeric", month: "short" })}
          </span>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Phone: the year as month rows, read top to bottom

const PHONE_MARK_H = 14;

const MonthTrack = ({
  items,
  fy,
  width,
  todayAt,
}: {
  items: { job: ScheduleJob; run: ScheduleRun }[];
  fy: number;
  width: number;
  todayAt: number | null;
}) => {
  const parts = items.map(({ job, run }) => ({
    job,
    key: `${job.id}:${run.first}`,
    ...runInColumn(run, fy),
  }));
  const placed = new Map(
    placeRuns(
      parts.map((p) => ({
        key: p.key,
        start: p.start,
        end: p.end,
        slots: Math.max(1, p.days.length),
      })),
      width,
      PHONE,
    ).map((p) => [p.key, p]),
  );
  const tags = placeLabels(
    parts.map((p) => {
      const box = placed.get(p.key)!;
      return {
        key: p.key,
        center: box.x + box.w / 2,
        width: p.job.tag.length * 5.6 + 2,
      };
    }),
    width,
    1,
  );

  return (
    <span aria-hidden="true" className="relative block h-7">
      <span
        className="bg-foreground/[0.03] absolute inset-x-0 top-1 rounded-[3px]"
        style={{ height: PHONE_MARK_H }}
      />
      {width > 0 &&
        parts.map((p) => {
          const box = placed.get(p.key)!;
          const tag = tags.get(p.key);
          return (
            <span
              key={p.key}
              className="absolute top-1"
              style={{ left: box.x, width: box.w, height: PHONE_MARK_H }}
            >
              <RunMarks days={p.days} draft={p.job.draft} />
              {tag && (
                <span
                  className="text-muted-foreground absolute font-mono text-[9.5px] leading-none whitespace-nowrap"
                  style={{ left: tag.x - box.x, top: PHONE_MARK_H + 2 }}
                >
                  {p.job.tag}
                </span>
              )}
            </span>
          );
        })}
      {todayAt !== null && (
        <span
          className="border-foreground absolute -top-1 -bottom-2 w-0 border-l-[1.5px]"
          style={{ left: `${todayAt * 100}%` }}
        />
      )}
    </span>
  );
};

const PhoneSchedule = ({
  lanes,
  fy,
  today,
  currency,
  revenue,
}: YearScheduleProps) => {
  const [trackRef, width] = useWidth<HTMLSpanElement>();
  const [open, setOpen] = useState<number | null>(null);
  const columns = fyColumns(fy);
  const states = columnStates(fy, today);
  const mark = todayMark(today, fy);
  const max = Math.max(1, ...revenue);
  const clientOf = new Map(
    lanes.flatMap((lane) => lane.jobs.map((j) => [j.id, lane.client] as const)),
  );
  const byColumn = columns.map((c) =>
    lanes
      .flatMap((lane) => lane.jobs)
      .flatMap((job) =>
        job.runs
          .filter((run) => run.column === c.index)
          .map((run) => ({ job, run })),
      )
      .sort((a, b) => a.run.start - b.run.start),
  );

  return (
    <ol aria-label={`Tax year ${formatFy(fy)} by month`}>
      {columns.map((column, i) => {
        const items = byColumn[i];
        const state = states[i];
        const value = revenue[i];
        const isOpen = open === i;
        const todayAt =
          mark && mark.column === i ? mark.at * 12 - mark.column : null;
        const panelId = `schedule-month-${i}`;
        const jobsWord = `${items.length} ${items.length === 1 ? "job" : "jobs"}`;

        const row = (
          <>
            <span
              className={cn(
                "text-label",
                state === "current"
                  ? "text-foreground font-semibold"
                  : state === "future"
                    ? "text-muted-foreground font-medium"
                    : "text-foreground-2 font-medium",
              )}
            >
              {column.label}
            </span>
            <span
              ref={i === 0 ? trackRef : undefined}
              className="block min-w-0"
            >
              {state === "future" && items.length === 0 ? (
                <span
                  aria-hidden="true"
                  className="block h-5 rounded-[3px]"
                  style={HATCH}
                />
              ) : (
                <MonthTrack
                  items={items}
                  fy={fy}
                  width={width}
                  todayAt={todayAt}
                />
              )}
            </span>
            <span className="flex flex-col items-end gap-1">
              {state === "future" ? (
                <span className="text-caption text-muted-foreground">
                  To come
                </span>
              ) : value > 0 ? (
                <>
                  <span className="text-label figures font-semibold">
                    {formatCurrency(value, currency)}
                  </span>
                  <span
                    aria-hidden="true"
                    className="bg-bar block h-[5px] rounded-[2px] shadow-[inset_-2px_0_0_var(--foreground)]"
                    style={{ width: Math.max(6, (value / max) * 72) }}
                  />
                </>
              ) : (
                <span className="text-label text-muted-foreground">
                  {formatCurrency(0, currency, { decimals: 0 })}
                </span>
              )}
            </span>
          </>
        );

        const grid =
          "grid w-full grid-cols-[2.25rem_minmax(0,1fr)_5.5rem] items-center gap-2.5 text-left";

        return (
          <li
            key={column.index}
            className="border-border border-t first:border-t-0"
          >
            {items.length > 0 ? (
              <>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpen(isOpen ? null : i)}
                  className={cn(
                    grid,
                    "hover:bg-hover rounded-control -mx-2 min-h-12 w-[calc(100%+1rem)] px-2 py-1.5 transition-colors",
                    LINK_FOCUS,
                  )}
                >
                  {row}
                  <span className="sr-only">
                    , {jobsWord}
                    {state === "current" ? ", today is in this month" : ""}
                  </span>
                </button>
                <div id={panelId} hidden={!isOpen}>
                  <ul className="pb-2">
                    {[
                      ...new Map(
                        items.map((it) => [it.job.id, it.job]),
                      ).values(),
                    ].map((job) => (
                      <li key={job.id}>
                        <Link
                          href={`/invoices/${job.id}`}
                          prefetch={false}
                          transitionTypes={["forward"]}
                          className={cn(
                            "hover:bg-hover rounded-control -mx-2 flex min-h-11 items-center gap-3 px-2 py-1.5 transition-colors",
                            LINK_FOCUS,
                          )}
                        >
                          <span className="text-caption text-foreground-2 w-14 shrink-0 font-mono">
                            {job.tag}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="text-label block truncate font-medium">
                              {job.job}
                            </span>
                            <span className="text-caption text-muted-foreground block truncate">
                              {job.dated ? jobDates(job) : "No dated days"} ·{" "}
                              {clientOf.get(job.id)}
                            </span>
                          </span>
                          <span className="text-caption text-foreground-2 shrink-0">
                            {statusWord(job.status)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : (
              <div
                className={cn(
                  grid,
                  state === "future" ? "min-h-9" : "min-h-11",
                )}
              >
                {row}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
};

export const YearSchedule = (props: YearScheduleProps) => {
  const { lanes, fy, today, change, changeAgainst } = props;
  const columns = fyColumns(fy);
  const states = columnStates(fy, today);
  const future = columns.filter((_, i) => states[i] === "future");
  const isCurrent = states.includes("current");
  const drafts = lanes.some((l) => l.jobs.some((j) => j.draft));
  const undated = lanes.some((l) => l.jobs.some((j) => !j.dated));
  const monthName = (c: (typeof columns)[number]) =>
    formatDay(`${c.year}-${String(c.month + 1).padStart(2, "0")}-01`, {
      month: "long",
    });

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2 lg:mb-4">
        <h2 className="text-heading">Days billed and revenue</h2>
        <div className="lg:ml-auto">
          <ScheduleLegend drafts={drafts} undated={undated} />
        </div>
      </div>
      <div className="hidden lg:block">
        <DesktopSchedule {...props} />
      </div>
      <div className="lg:hidden">
        <PhoneSchedule {...props} />
      </div>
      {(change !== null || (isCurrent && future.length > 0)) && (
        <div className="text-label text-foreground-2 border-border mt-1 flex flex-wrap gap-x-4 gap-y-1 border-t pt-3 lg:mt-4 lg:border-t-0 lg:pt-0">
          {change !== null && (
            <span>
              <span className="text-foreground figures font-semibold">
                {change >= 0 ? "+" : "−"}
                {Math.abs(change).toFixed(1)}%
              </span>{" "}
              vs {changeAgainst}
            </span>
          )}
          {isCurrent && future.length > 0 && (
            <span className="text-muted-foreground ml-auto hidden lg:inline">
              {future.length === 1
                ? `${monthName(future[0])} still to come`
                : `${monthName(future[0])} to ${monthName(future[future.length - 1])} still to come`}
            </span>
          )}
        </div>
      )}
    </>
  );
};
