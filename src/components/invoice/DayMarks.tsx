import type { StripDay } from "@/lib/day-strip";
import { cn } from "@/lib/utils";

import { DARK_FILL, TRAVEL_HATCH } from "./day-fills";

/**
 * A job's days as a compact strip of marks, for list rows and the top of
 * the bill: work solid accent, travel hatched accent, dark graphite, and an
 * ink dot above a day with overtime. A day off in the middle of the job is a
 * small gap. Not a silent picture: it is an image whose name says the same
 * thing in words ("3 work days, 1 travel day, 1 dark day, 2h overtime").
 *
 *   import { DayMarks } from "@/components/invoice/DayMarks";
 *   import { toStripDays } from "@/lib/day-strip";
 *
 *   <DayMarks days={toStripDays(invoice.days)} />            // md, 7 by 16
 *   <DayMarks days={stripDays} size="sm" />                  // phone rows, 5 by 12
 *   <DayMarks days={stripDays} faded />                      // a void invoice
 *
 * Takes the same `StripDay[]` the DayStrip takes. Count-based invoices have
 * no days: render nothing for them (this returns null on an empty list).
 */
interface DayMarksProps {
  days: StripDay[];
  size?: "sm" | "md";
  /** Drawn at 30%, for void invoices */
  faded?: boolean;
  className?: string;
}

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** The strip in words, used as its accessible name */
export const describeDays = (days: StripDay[]): string => {
  const count = (type: StripDay["type"]) =>
    days.filter((d) => d.type === type).length;
  const work = count("work");
  const travel = count("travel");
  const dark = count("dark");
  const withTravel = days.filter((d) => d.type === "work" && d.alsoTravel)
    .length;
  const overtime = days.reduce((h, d) => h + (d.overtimeHours || 0), 0);
  return [
    work && plural(work, "work day"),
    withTravel && `${withTravel} with travel`,
    travel && plural(travel, "travel day"),
    dark && plural(dark, "dark day"),
    overtime && `${overtime}h overtime`,
  ]
    .filter(Boolean)
    .join(", ");
};

export const DayMarks = ({
  days,
  size = "md",
  faded = false,
  className,
}: DayMarksProps) => {
  if (!days.length) return null;
  const sm = size === "sm";

  return (
    <span
      role="img"
      aria-label={describeDays(days)}
      className={cn(
        "inline-flex items-end align-middle",
        sm ? "h-4.5 gap-0.5 pt-1" : "h-5.5 gap-0.5 pt-1.5",
        faded && "opacity-30",
        className,
      )}
    >
      {days.map((day) =>
        day.type === "off" ? (
          <span key={day.date} className={sm ? "w-0.5" : "w-1"} />
        ) : (
          <span
            key={day.date}
            className={cn(
              "rounded-mark relative shrink-0",
              sm ? "h-3 w-[5px]" : "h-4 w-[7px]",
              day.type === "work" && "bg-primary",
              day.type === "travel" && TRAVEL_HATCH,
              day.type === "dark" && DARK_FILL,
              day.overtimeHours > 0 &&
                cn(
                  "after:bg-foreground after:absolute after:left-1/2 after:size-[3px] after:-translate-x-1/2 after:rounded-full",
                  sm ? "after:-top-1" : "after:-top-[5px]",
                ),
            )}
          />
        ),
      )}
    </span>
  );
};
