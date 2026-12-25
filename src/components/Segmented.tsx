"use client";

import { useRef } from "react";

import { radioKeyTarget } from "@/lib/day-keyboard";
import { cn } from "@/lib/utils";

const SIZES = {
  /** Beside other controls in the editor: full width on a phone */
  compact: {
    track:
      "bg-muted rounded-control flex w-full gap-0.5 p-0.5 sm:inline-flex sm:w-auto",
    option:
      "h-9.5 flex-auto rounded-[6px] px-2.5 text-[0.8125rem] sm:h-8 sm:flex-none",
    on: "bg-card text-foreground shadow-raised",
  },
  /** On its own in a form: 38px options, so the track makes a 44px target */
  touch: {
    track:
      "bg-muted inset-ring-border flex w-fit max-w-full gap-0.5 rounded-[10px] p-[3px] inset-ring",
    option:
      "focus-visible:ring-ring rounded-control h-[38px] px-3.5 text-sm outline-none focus-visible:ring-2",
    on: "bg-card dark:bg-tile text-foreground shadow-raised",
  },
};

/**
 * A choice between a few options, side by side. A radio group is one Tab
 * stop, and the arrows choose within it.
 */
export const Segmented = <T extends string | number | undefined>({
  options,
  value,
  onChange,
  size = "compact",
  ...label
}: {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  size?: keyof typeof SIZES;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) => {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  // None of the options may match (an unresolved direction): Tab still has to land somewhere
  const current = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const styles = SIZES[size];

  return (
    <div
      role="radiogroup"
      {...label}
      className={styles.track}
      onKeyDown={(e) => {
        const next = radioKeyTarget(options.length, current, e.key);
        if (next === null) return;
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
            "font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-120 motion-reduce:transition-none",
            styles.option,
            value === option.value
              ? styles.on
              : "text-foreground-2 hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
};
