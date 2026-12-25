import { useEffect, useRef, useState } from "react";

import {
  type CalendarMonth,
  dayParts,
  shiftMonth,
} from "@/lib/calendar-date";
import { monthGrid } from "@/lib/day-editor";
import { calendarKeyTarget } from "@/lib/day-keyboard";

/**
 * The month a calendar shows and the day its one Tab stop is on, for the
 * day editor and the pencil's date picker. The arrows move a day or a week,
 * Page Up and Page Down change month; moving never paints or picks. Days
 * are buttons with `data-date` inside `gridRef`.
 */
export const useCalendarCursor = (initialMonth: string) => {
  const [cursor, setCursor] = useState<CalendarMonth>(() =>
    dayParts(initialMonth),
  );
  const [focusDate, setFocusDate] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string | null>(null);

  // After a key moves the Tab stop (and maybe the month), put the focus on
  // its button once it has been drawn
  useEffect(() => {
    const date = pendingFocus.current;
    if (!date) return;
    pendingFocus.current = null;
    gridRef.current
      ?.querySelector<HTMLElement>(`[data-date="${date}"]`)
      ?.focus();
  }, [cursor.year, cursor.month, focusDate]);

  const grid = monthGrid(cursor.year, cursor.month);

  const onDayKeyDown = (e: React.KeyboardEvent, date: string) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const target = calendarKeyTarget(date, e.key);
    if (!target) return;
    e.preventDefault();
    pendingFocus.current = target;
    setFocusDate(target);
    const paging = e.key === "PageUp" || e.key === "PageDown";
    if (paging || !grid.includes(target)) setCursor(dayParts(target));
  };

  return {
    cursor,
    /** Brings a date's month into view */
    showMonthOf: (date: string) => setCursor(dayParts(date)),
    step: (months: number) => setCursor((prev) => shiftMonth(prev, months)),
    grid,
    /** "yyyy-mm" of the month shown */
    thisMonth: `${cursor.year}-${String(cursor.month + 1).padStart(2, "0")}`,
    /** The day last focused, while it's on the grid */
    focused: focusDate && grid.includes(focusDate) ? focusDate : null,
    setFocusDate,
    gridRef,
    onDayKeyDown,
  };
};
