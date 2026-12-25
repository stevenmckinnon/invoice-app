"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  Airplane01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { TRAVEL_HATCH } from "@/components/invoice/day-fills";
import { Button } from "@/components/ui/button";
import type { InvoiceTerms } from "@/lib/billing";
import {
  BRUSHES,
  type Brush,
  type Painted,
  applyStroke,
  matchesBrush,
  monthGrid,
} from "@/lib/day-editor";
import { calendarKeyTarget, radioKeyTarget } from "@/lib/day-keyboard";
import { type StripDay, dayOfMonth, longDate } from "@/lib/day-strip";
import { cn, localDateString } from "@/lib/utils";

const monthName = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/** The travel hatch on a tile: stripes over the tile, with an accent edge */
const TRAVEL_TILE =
  "bg-tile bg-[repeating-linear-gradient(135deg,var(--primary-line)_0_1.5px,var(--primary-tint)_1.5px_5px)] text-primary inset-ring inset-ring-primary-line";

/**
 * Each kind of day as a tile. Shadows compose with the selection ring, so
 * none of these may set box-shadow outside Tailwind's shadow and ring layers.
 */
const TILE = {
  empty:
    "bg-tile text-foreground shadow-raised hover:shadow-[0_0_0_1px_var(--input),0_2px_4px_rgb(60_40_20/0.08)]",
  outside: "text-muted-foreground font-normal hover:bg-tile/60",
  work: "bg-primary text-primary-foreground shadow-[inset_0_1px_0_oklch(1_0_0/0.15),0_0_0_1px_var(--primary-press)]",
  travel: TRAVEL_TILE,
  dark: "bg-day-dark text-day-dark-foreground shadow-[inset_0_1px_0_oklch(1_0_0/0.08),0_0_0_1px_color-mix(in_oklch,var(--day-dark)_82%,black)]",
  // A gap inside the job: an outline, not a fill, since it isn't billed
  off: "text-muted-foreground border-input border border-dashed",
} as const;

const BrushSwatch = ({ brush }: { brush: Brush }) => (
  <span
    aria-hidden="true"
    className={cn(
      "rounded-mark h-3 w-2.5 shrink-0",
      brush === "work" && "bg-primary",
      brush === "travel" && TRAVEL_HATCH,
      brush === "dark" && "bg-day-dark",
      brush === "off" && "border-muted-foreground border border-dashed",
      brush === "worktravel" && "bg-primary flex overflow-hidden",
    )}
  >
    {/* A travel sliver on a work day, as on the strip */}
    {brush === "worktravel" && (
      <span className="bg-card w-[45%]">
        <span className={cn("block size-full", TRAVEL_HATCH)} />
      </span>
    )}
  </span>
);

/** What each brush paints, in plain words, by the client's own rule where
 *  it has one. Words only: the bill comes from `billDays`. */
const brushHelp = (
  brush: Brush,
  travelWork: InvoiceTerms["travelWork"] = { bill: "both", perDiem: "travel" },
) => {
  switch (brush) {
    case "work":
      return "A working day, billed at your day rate with the work per diem.";
    case "worktravel": {
      const as =
        travelWork.bill === "both"
          ? "a work day and a travel day"
          : `a ${travelWork.bill} day`;
      return `Worked and travelled the same day: billed as ${as}, with the ${travelWork.perDiem} per diem.`;
    }
    case "travel":
      return "A travel day, billed at your day rate with the travel per diem.";
    case "dark":
      return "A paid day with no work, billed at your day rate with the travel per diem.";
    case "off":
      return "A day off inside the job. It isn't billed.";
  }
};

/**
 * Paint a job's days onto a month. Tap or drag with a brush. Tapping a day
 * the brush already matches only selects it (its panel removes it); a drag
 * that starts on one clears every day of that kind it crosses. Painting
 * outside the job extends it; gaps inside become days off.
 */
export const DayCalendar = ({
  painted,
  setPainted,
  days,
  selected,
  onSelect,
  initialMonth,
  revealMonth,
  travelWork,
}: {
  painted: Painted;
  setPainted: React.Dispatch<React.SetStateAction<Painted>>;
  /** The job as billed: gaps filled as off, directions resolved */
  days: StripDay[];
  selected: string | null;
  onSelect: (date: string) => void;
  /** yyyy-mm-dd: which month to open on */
  initialMonth: string;
  /** yyyy-mm-dd: a date changed from outside (the assistant); its month is
   *  brought into view so the change is seen happening */
  revealMonth?: string | null;
  /** The client's rule for a work day with travel, for the brush's help line */
  travelWork?: InvoiceTerms["travelWork"];
}) => {
  const [cursor, setCursor] = useState(() => ({
    year: Number(initialMonth.slice(0, 4)),
    month: Number(initialMonth.slice(5, 7)) - 1,
  }));
  // Adjusted while rendering rather than in an effect, so the month changes
  // in the same frame the painted days do
  const [revealed, setRevealed] = useState(revealMonth);
  if (revealMonth !== revealed) {
    setRevealed(revealMonth);
    if (revealMonth) {
      setCursor({
        year: Number(revealMonth.slice(0, 4)),
        month: Number(revealMonth.slice(5, 7)) - 1,
      });
    }
  }
  const [brush, setBrush] = useState<Brush>("work");
  const brushRefs = useRef<Partial<Record<Brush, HTMLButtonElement | null>>>({});
  // The one day Tab lands on; arrow keys move it. Without this every day of
  // the month is its own Tab stop, 30 to get past
  const [focusDate, setFocusDate] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const painting = useRef(false);
  // Decided once per gesture by the day it starts on and held for the whole
  // drag, so one stroke never flickers days on and off
  const strokeErases = useRef(false);
  // A press on a day the brush already matches only selects it: you tap a day
  // to edit its overtime, and a tap that deleted it would be a trap (painting
  // selects the day, so "tap the selected day to clear it" erased the day you
  // had just painted). It becomes an erase if the finger moves on to another day.
  const pendingErase = useRef<string | null>(null);

  // Selecting by pointer moves the Tab stop to that day as well, so a stale
  // keyboard position never wins over the day you just clicked
  const select = (date: string) => {
    setFocusDate(date);
    onSelect(date);
  };

  const paint = useCallback(
    (date: string) =>
      setPainted((prev) =>
        applyStroke(prev, date, brush, strokeErases.current),
      ),
    [brush, setPainted],
  );

  // Touch pointers are captured by the element they start on, so the cell
  // under the finger is found by position, not by pointerenter
  const onGridPointerMove = (e: React.PointerEvent) => {
    if (!painting.current) return;
    const cell = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-date]");
    const date = cell?.dataset.date;
    if (!date) return;
    if (pendingErase.current) {
      if (date === pendingErase.current) return;
      paint(pendingErase.current);
      pendingErase.current = null;
    }
    paint(date);
    select(date);
  };

  useEffect(() => {
    const stop = () => {
      painting.current = false;
      pendingErase.current = null;
    };
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, []);

  // After an arrow key moves the roving stop (and maybe the month), put the
  // focus on its button once it has been drawn
  useEffect(() => {
    const date = pendingFocus.current;
    if (!date) return;
    pendingFocus.current = null;
    gridRef.current
      ?.querySelector<HTMLElement>(`[data-date="${date}"]`)
      ?.focus();
  }, [cursor.year, cursor.month, focusDate]);

  const byDate = new Map(days.map((day) => [day.date, day]));
  const today = localDateString();
  const grid = monthGrid(cursor.year, cursor.month);
  const thisMonth = `${cursor.year}-${String(cursor.month + 1).padStart(2, "0")}`;
  // Tab lands on the day you were last on, else the selected one, else the
  // first day of the job in view, else the 1st
  const tabDate =
    (focusDate && grid.includes(focusDate) && focusDate) ||
    (selected && grid.includes(selected) && selected) ||
    grid.find((date) => date.startsWith(thisMonth) && byDate.has(date)) ||
    `${thisMonth}-01`;

  const onDayKeyDown = (e: React.KeyboardEvent, date: string) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const target = calendarKeyTarget(date, e.key);
    if (!target) return;
    // Moving never paints: Space and Enter do that, as before
    e.preventDefault();
    pendingFocus.current = target;
    setFocusDate(target);
    const paging = e.key === "PageUp" || e.key === "PageDown";
    if (paging || !grid.includes(target)) {
      setCursor({
        year: Number(target.slice(0, 4)),
        month: Number(target.slice(5, 7)) - 1,
      });
    }
  };

  const onBrushKeyDown = (e: React.KeyboardEvent) => {
    const index = BRUSHES.findIndex((option) => option.id === brush);
    const next = radioKeyTarget(BRUSHES.length, index, e.key);
    if (next === null) return;
    e.preventDefault();
    const option = BRUSHES[next]!;
    setBrush(option.id);
    brushRefs.current[option.id]?.focus();
  };

  const step = (delta: number) =>
    setCursor(({ year, month }) => {
      const m = month + delta;
      return { year: year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 };
    });

  return (
    <div aria-label="Days" role="region">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div
          role="radiogroup"
          aria-label="Paint days as"
          aria-describedby="brush-help"
          onKeyDown={onBrushKeyDown}
          className="bg-muted flex w-full gap-0.5 rounded-control p-0.5 sm:inline-flex sm:w-auto"
        >
          {BRUSHES.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={brush === option.id}
              // A radio group is one Tab stop; arrow keys choose within it
              tabIndex={brush === option.id ? 0 : -1}
              ref={(el) => {
                brushRefs.current[option.id] = el;
              }}
              onClick={() => setBrush(option.id)}
              className={cn(
                "flex h-9.5 min-w-0 flex-auto items-center justify-center gap-1.5 rounded-[6px] px-1.5 text-[0.8125rem] font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-120 motion-reduce:transition-none sm:h-8 sm:flex-none sm:px-2.5",
                brush === option.id
                  ? "bg-card text-foreground shadow-raised"
                  : "text-foreground-2 hover:text-foreground",
              )}
            >
              <BrushSwatch brush={option.id} />
              {option.short ? (
                <>
                  <span className="sm:hidden">{option.short}</span>
                  <span className="hidden sm:inline">{option.label}</span>
                </>
              ) : (
                option.label
              )}
            </button>
          ))}
        </div>
        <div className="flex w-full items-center justify-between gap-1 sm:ml-auto sm:w-auto sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="max-sm:h-10 max-sm:w-11"
            aria-label="Previous month"
            onClick={() => step(-1)}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} />
          </Button>
          <h2
            className="text-heading min-w-[8.5rem] text-center"
            aria-live="polite"
          >
            {monthName(cursor.year, cursor.month)}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="max-sm:h-10 max-sm:w-11"
            aria-label="Next month"
            onClick={() => step(1)}
          >
            <HugeiconsIcon icon={ArrowRight01Icon} />
          </Button>
        </div>
      </div>

      {/* The tiles sit in a recessed well, so the raised days read as things
          to press. 4px of padding and gap on a phone keeps seven across at
          44px or more on a 375px screen */}
      <div className="bg-inset inset-ring-border mt-2 rounded-panel p-1 inset-ring sm:mt-4 sm:p-2.5">
        <div
          className="text-muted-foreground mb-1 grid grid-cols-7 gap-1 text-[0.75rem] font-medium sm:mb-1.5 sm:gap-1.5"
          aria-hidden="true"
        >
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            // Left-aligned with the date numbers on desktop; centred on a
            // phone, where the tiles carry only the number
            <span key={d} className="text-center sm:px-2 sm:text-left">
              {d}
            </span>
          ))}
        </div>

        {/* touch-none so a drag paints instead of scrolling the page */}
        <div
          ref={gridRef}
          role="group"
          aria-label="Calendar days"
          aria-describedby="calendar-help"
          className="grid touch-none grid-cols-7 gap-1 select-none sm:gap-1.5"
          onPointerMove={onGridPointerMove}
        >
          {grid.map((date) => {
            const entry = painted.get(date);
            const day = byDate.get(date);
            const type = day?.type;
            const travel = day?.alsoTravel;
            const isSelected = date === selected;
            const otherMonth = !date.startsWith(thisMonth);
            const isToday = date === today;
            // A plane beside the number: which way a travel day goes, or that
            // a work day also had travel. Flipped for the journey home
            const plane =
              type === "travel" ? day?.direction : type === "work" ? travel : undefined;
            const label =
              type === "work"
                ? travel === "out"
                  ? "Flew in"
                  : travel === "home"
                    ? "Flew home"
                    : "Work"
                : type === "travel"
                  ? "Travel"
                  : type === "dark"
                    ? "Dark"
                    : type === "off"
                      ? "Off"
                      : null;

            return (
              <button
                key={date}
                type="button"
                data-date={date}
                tabIndex={date === tabDate ? 0 : -1}
                onFocus={() => setFocusDate(date)}
                onKeyDown={(e) => onDayKeyDown(e, date)}
                aria-pressed={isSelected}
                aria-label={`${longDate(date)}: ${
                  type
                    ? type === "off"
                      ? "off"
                      : `${type} day`
                    : "not in the job"
                }${day?.overtimeHours ? `, ${day.overtimeHours}h overtime` : ""}${
                  travel === "out"
                    ? ", flew in that morning"
                    : travel === "home"
                      ? ", flew home after wrap"
                      : ""
                }${isToday ? ", today" : ""}`}
                onPointerDown={(e) => {
                  // Keeps the focus ring off for pointer use; click handles keys
                  e.preventDefault();
                  // …which also keeps focus in the overtime box, so leave it
                  // here: it saves what was typed when it loses focus
                  if (document.activeElement instanceof HTMLInputElement) {
                    document.activeElement.blur();
                  }
                  painting.current = true;
                  const matches = matchesBrush(entry, brush);
                  strokeErases.current = matches;
                  // Tap a matching day to select it; never to clear it
                  if (matches) pendingErase.current = date;
                  else paint(date);
                  select(date);
                }}
                onClick={(e) => {
                  // Pointer taps were handled on pointerdown; acting on their
                  // click too would undo them. Keyboard clicks (Enter/Space)
                  // report detail 0, and follow the same paint-or-select rule.
                  if (e.detail !== 0) return;
                  const matches = matchesBrush(entry, brush);
                  strokeErases.current = matches;
                  if (!matches) paint(date);
                  select(date);
                }}
                className={cn(
                  "rounded-tile relative flex h-11 min-w-0 flex-col items-start justify-between p-1.5 text-left text-[0.875rem] font-medium transition-[box-shadow] duration-120 motion-reduce:transition-none sm:h-16 sm:px-2 sm:py-[7px] sm:text-[0.8125rem]",
                  // Focus is the accent, outside the selection's ink ring, so
                  // a focused day and a selected one never look alike
                  "focus-visible:outline-ring focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-4",
                  TILE[type ?? (otherMonth ? "outside" : "empty")],
                  isSelected &&
                    "ring-foreground ring-offset-inset z-[1] ring-2 ring-offset-2",
                )}
              >
                <span
                  className={cn(
                    "flex items-center gap-0.5 leading-none",
                    // Words never sit on the hatch: they get a plain chip
                    type === "travel" && "bg-tile -ml-1 rounded-[3px] px-1 py-0.5",
                  )}
                >
                  <span
                    className={cn(
                      "tabular-nums",
                      isToday &&
                        "underline decoration-2 underline-offset-[3px]",
                    )}
                  >
                    {dayOfMonth(date)}
                  </span>
                  {plane && (
                    <HugeiconsIcon
                      icon={Airplane01Icon}
                      className={cn(
                        "size-3 sm:size-3.5",
                        plane === "home" && "-scale-x-100",
                      )}
                      aria-hidden="true"
                    />
                  )}
                </span>
                {label && (
                  <span
                    className={cn(
                      "hidden text-[0.75rem] leading-none font-medium sm:block",
                      type === "travel" &&
                        "bg-tile -ml-1 rounded-[3px] px-1 py-0.5",
                    )}
                    aria-hidden="true"
                  >
                    {label}
                  </span>
                )}
                {day?.overtimeHours ? (
                  // A chip in the tile's own ink, so it reads on any fill
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute right-1 bottom-1 rounded-[4px] px-[3px] text-[9px] leading-[14px] font-semibold tabular-nums sm:top-1.5 sm:right-1.5 sm:bottom-auto sm:px-[5px] sm:text-[10px] sm:leading-4",
                      type === "work"
                        ? "bg-primary-foreground text-primary"
                        : "bg-foreground text-background",
                    )}
                  >
                    +{day.overtimeHours}h
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="text-muted-foreground mt-3 space-y-1 text-[0.75rem] text-pretty">
        <p id="brush-help">
          <span className="text-foreground font-medium">
            {BRUSHES.find((option) => option.id === brush)?.label}:
          </span>{" "}
          {brushHelp(brush, travelWork)}
        </p>
        <p id="calendar-help">
          <span className="pointer-coarse:hidden">
            Click or drag to paint days. Click a painted day for overtime.
          </span>
          <span className="hidden pointer-coarse:inline">
            Tap or drag to paint days. Tap a painted day for overtime.
          </span>
          <span className="sr-only">
            {" "}
            Dragging from a painted day clears every day of that kind it crosses.
            With a keyboard, the arrow keys move a day or a week, Home and End go
            to the ends of the week, Page Up and Page Down change month, and Space
            or Enter paints the day you are on.
          </span>
        </p>
      </div>
    </div>
  );
};
