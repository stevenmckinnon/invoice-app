"use client";

import { useRef, useState } from "react";

import { MinusSignIcon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import type { InvoiceTerms, TravelDirection } from "@/lib/billing";
import type { PaintedDay, Painted } from "@/lib/day-editor";
import {
  OT_MAX,
  OT_STEP,
  parseOvertime,
  radioKeyTarget,
} from "@/lib/day-keyboard";
import { type StripDay, longDate } from "@/lib/day-strip";
import { cn } from "@/lib/utils";

const Segmented = <T extends string | undefined>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) => {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  // None of the options may match (an unresolved direction): Tab still has to land somewhere
  const current = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="bg-muted flex w-full gap-0.5 rounded-control p-0.5 sm:inline-flex sm:w-auto"
      onKeyDown={(e) => {
        const next = radioKeyTarget(options.length, current, e.key);
        if (next === null) return;
        // A radio group is one Tab stop and the arrows choose within it
        e.preventDefault();
        onChange(options[next]!.value);
        buttons.current[next]?.focus();
      }}
    >
      {options.map((option, index) => (
        <button
          key={option.label}
          ref={(el) => {
            buttons.current[index] = el;
          }}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          tabIndex={index === current ? 0 : -1}
          onClick={() => onChange(option.value)}
          className={cn(
            "h-9.5 flex-auto rounded-[6px] px-2.5 text-[0.8125rem] font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-120 motion-reduce:transition-none sm:h-8 sm:flex-none",
            value === option.value
              ? "bg-card text-foreground shadow-raised"
              : "text-foreground-2 hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
};

/**
 * Detail for the day last tapped: travel on a work day, a travel day's
 * direction when the guess is wrong, and overtime with how it'll split.
 */
export const DayDetails = ({
  date,
  painted,
  setPainted,
  day,
  terms,
}: {
  date: string;
  painted: Painted;
  setPainted: React.Dispatch<React.SetStateAction<Painted>>;
  /** The day as billed, if it's in the job */
  day?: StripDay;
  terms: InvoiceTerms | null;
}) => {
  const entry = painted.get(date);
  const update = (patch: Partial<PaintedDay>) =>
    setPainted((prev) => {
      const current = prev.get(date);
      if (!current) return prev;
      const next = new Map(prev);
      next.set(date, { ...current, ...patch });
      return next;
    });
  const remove = () =>
    setPainted((prev) => {
      const next = new Map(prev);
      next.delete(date);
      return next;
    });

  const hours = entry?.overtimeHours ?? 0;
  // What's in the box while it's being typed; null otherwise, so the box
  // follows the stepper and the day you've selected
  const [draft, setDraft] = useState<string | null>(null);
  const commitDraft = () => {
    if (draft === null) return;
    const typed = parseOvertime(draft);
    // Not a number: go back to what it was rather than guess
    if (typed !== null) update({ overtimeHours: typed });
    setDraft(null);
  };
  // Split as billDays will: the tier's first rate up to its hours, then its
  // second; no tier, all of it at 1.5x
  const tier = terms?.overtimeTier ?? null;
  const first = tier ? Math.min(hours, tier.tierHours) : hours;
  const after = hours - first;
  const rate = (r: string) => r.replace("x", "×");
  const bill = terms?.travelWork.bill;

  const kind = !entry
    ? null
    : entry.type === "off"
      ? "day off"
      : `${entry.type} day`;
  const removeButton = entry && (
    // The one way a tap removes a day: tapping it on the calendar only
    // selects it, so opening a day for its overtime can't erase it
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="text-foreground-2 -mr-2 shrink-0"
      onClick={remove}
    >
      Remove day
    </Button>
  );

  return (
    <section aria-label="Selected day">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[0.9375rem] font-semibold">
            {longDate(date)}
            {kind ? `, ${kind}` : ""}
          </h2>
          <p className="text-muted-foreground mt-0.5 text-[0.8125rem] text-pretty">
            {!entry || entry.type === "off"
              ? day
                ? "A day off inside the job: not billed. Paint it to bill it."
                : "Not part of this job. Paint it to add it."
              : entry.type === "dark"
                ? "Dark day: billed at the day rate, with the travel per diem."
                : entry.type === "travel"
                  ? entry.direction
                    ? "Set by hand."
                    : `Worked out as travelling ${day?.direction ?? "out"} from the days around it.`
                  : hours
                    ? tier && after
                      ? `${first}h at ${rate(tier.firstRate)} and ${after}h at ${rate(tier.afterRate)}: the rate changes after ${tier.tierHours}h.`
                      : `${hours}h at ${rate(tier?.firstRate ?? "1.5x")}.`
                    : "Overtime: hours past a 10-hour day."}
          </p>
        </div>

        {entry?.type === "work" ? (
          // Type the hours, or step by half hours; the box takes Up and
          // Down too
          <div
            role="group"
            aria-label="Overtime"
            className="bg-card shadow-control inline-flex h-11 shrink-0 items-stretch rounded-control sm:h-10"
          >
            <button
              type="button"
              aria-label="Half an hour less"
              disabled={hours <= 0}
              onClick={() =>
                update({ overtimeHours: Math.max(0, hours - OT_STEP) })
              }
              className="text-foreground-2 hover:bg-hover hover:text-foreground grid w-11 place-items-center rounded-l-control transition-colors duration-120 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none sm:w-10"
            >
              <HugeiconsIcon icon={MinusSignIcon} className="size-4" />
            </button>
            <label className="border-border flex w-16 items-center justify-center gap-0.5 border-x focus-within:shadow-[inset_0_0_0_2px_var(--ring)]">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={OT_MAX}
                step={OT_STEP}
                aria-label="Overtime hours"
                value={draft ?? String(hours)}
                onChange={(e) => {
                  setDraft(e.target.value);
                  // Live, so the total follows the arrow keys and typing; an
                  // empty box waits for blur, so it can be cleared and retyped
                  const typed = parseOvertime(e.target.value);
                  if (typed !== null && e.target.value.trim() !== "") {
                    update({ overtimeHours: typed });
                  }
                }}
                onBlur={commitDraft}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitDraft();
                  } else if (e.key === "Escape" && draft !== null) {
                    e.stopPropagation();
                    setDraft(null);
                  }
                }}
                className="field-sizing-content min-w-[1ch] max-w-[4ch] [appearance:textfield] bg-transparent text-right text-base font-semibold tabular-nums outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span className="text-foreground-2 text-base font-semibold" aria-hidden="true">
                h
              </span>
            </label>
            <button
              type="button"
              aria-label="Half an hour more"
              disabled={hours >= OT_MAX}
              onClick={() => update({ overtimeHours: hours + OT_STEP })}
              className="text-foreground-2 hover:bg-hover hover:text-foreground grid w-11 place-items-center rounded-r-control transition-colors duration-120 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none sm:w-10"
            >
              <HugeiconsIcon icon={PlusSignIcon} className="size-4" />
            </button>
          </div>
        ) : (
          entry?.type !== "travel" && removeButton
        )}
      </div>

      {entry?.type === "travel" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Segmented<TravelDirection | undefined>
            label="Travel direction"
            options={[
              { value: undefined, label: "Automatic" },
              { value: "out", label: "Travelling out" },
              { value: "home", label: "Travelling home" },
            ]}
            value={entry.direction}
            onChange={(direction) => update({ direction })}
          />
          {removeButton}
        </div>
      )}

      {entry?.type === "work" && (
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <p className="text-foreground-2 mb-1.5 text-[0.75rem] font-medium">
              Travel on this day
            </p>
            <Segmented<TravelDirection | "auto" | undefined>
              label="Travel on this day"
              options={[
                { value: undefined, label: "None" },
                { value: "out", label: "Flew in" },
                { value: "home", label: "Flew home" },
              ]}
              // An automatic direction shows as whichever it resolved to
              value={
                entry.alsoTravel === "auto" ? day?.alsoTravel : entry.alsoTravel
              }
              onChange={(alsoTravel) => update({ alsoTravel })}
            />
            <p className="text-muted-foreground mt-1.5 text-[0.75rem] text-pretty">
              {entry.alsoTravel
                ? `Bills as ${
                    bill === "both"
                      ? "a work day and a travel day"
                      : `a ${bill ?? "work"} day`
                  }, with the ${terms?.travelWork.perDiem ?? "travel"} per diem.${
                    entry.alsoTravel === "auto"
                      ? " Direction worked out from the days around it."
                      : ""
                  }`
                : "Flew in before call, or home after wrap? Mark it here."}
            </p>
          </div>
          {removeButton}
        </div>
      )}
    </section>
  );
};
