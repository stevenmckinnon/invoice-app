"use client";
import { useState } from "react";

import {
  Add01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Calendar03Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { PencilDialog } from "@/components/diary/PencilDialog";
import { EmptyState } from "@/components/EmptyState";
import { InvoicesViewSwitch } from "@/components/InvoicesViewSwitch";
import { LoadError } from "@/components/LoadError";
import { PageHeader } from "@/components/PageHeader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardSection } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { type Hold, useHolds, useReleaseHold } from "@/hooks/use-holds";
import { monthGrid } from "@/lib/day-editor";
import { dayOfMonth } from "@/lib/day-strip";
import {
  clashesOf,
  followUpOf,
  type HoldFollowUp,
  holdRangeLabel,
  isPencilled,
  promotedByRelease,
} from "@/lib/holds";
import { releaseOutcome } from "@/lib/settings-copy";
import { cn, localDateString } from "@/lib/utils";

const monthName = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

const rankLabel = (hold: Hold) => (hold.rank === 1 ? "1st" : "2nd");

/**
 * One vocabulary for the calendar chips, the key and the list's marks:
 * confirmed is solid accent (a work day), a 1st pencil an accent outline on
 * the accent wash, a 2nd a quieter graphite outline, and a clash amber.
 * Pencils are dashed because they're not yet real.
 */
type Kind = "confirmed" | "first" | "second" | "clash";

const kindOf = (hold: Hold, clashes: boolean): Kind =>
  !isPencilled(hold)
    ? "confirmed"
    : clashes
      ? "clash"
      : hold.rank === 1
        ? "first"
        : "second";

const CHIP: Record<Kind, string> = {
  confirmed: "day-work text-primary-foreground",
  first:
    "bg-primary-tint text-primary border border-dashed border-primary-line",
  second: "text-foreground-2 border border-dashed border-muted-foreground",
  clash: "bg-warning/10 text-warning border border-dashed border-warning",
};

/** The status dot beside the word, as the invoice list draws Draft and Sent */
const DOT: Record<Kind, string> = {
  confirmed: "bg-primary",
  first: "ring-[1.5px] ring-primary ring-inset",
  second: "ring-[1.5px] ring-muted-foreground ring-inset",
  clash: "bg-warning",
};

const FOLLOW_UP: Record<HoldFollowUp, string> = {
  "passed-unconfirmed":
    "The dates have passed. Confirm it into an invoice, or release it.",
  "finished-unsent": "The job is over and its invoice is still a draft.",
};

/**
 * Pencils and the jobs they became, by month. The calendar shows the shape;
 * the list below it is where everything is done, so the grid itself has
 * nothing to tab through.
 */
export default function DiaryPage() {
  const {
    data: holds = [],
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useHolds();
  const release = useReleaseHold();
  const [picked, setPicked] = useState<{ year: number; month: number } | null>(
    null,
  );
  const [dialog, setDialog] = useState<{ open: boolean; editing?: Hold }>({
    open: false,
  });
  const [releasing, setReleasing] = useState<Hold | null>(null);

  const todayStr = localDateString();
  const clashes = clashesOf(holds);

  // Everything that hasn't finished yet, across all months: clashes first,
  // then by the first date. This is the page's answer to "what's coming up".
  const upcoming = holds
    .filter((h) => (h.dates.at(-1) ?? "") >= todayStr)
    .sort(
      (a, b) =>
        Number(clashes.has(b.id)) - Number(clashes.has(a.id)) ||
        (a.dates[0] ?? "").localeCompare(b.dates[0] ?? ""),
    );

  // Open on the month of the next date held, never on an empty grid; once
  // you've paged, stay where you put it.
  const nextDate =
    holds
      .flatMap((h) => h.dates)
      .filter((d) => d >= todayStr)
      .sort()[0] ?? todayStr;
  const cursor = picked ?? {
    year: Number(nextDate.slice(0, 4)),
    month: Number(nextDate.slice(5, 7)) - 1,
  };

  const thisMonth = `${cursor.year}-${String(cursor.month + 1).padStart(2, "0")}`;
  const grid = monthGrid(cursor.year, cursor.month);
  // Jobs already over that fall in the month on screen. The rest are above.
  const earlier = holds.filter(
    (h) =>
      (h.dates.at(-1) ?? "") < todayStr &&
      h.dates.some((d) => grid.includes(d)),
  );
  const step = (delta: number) => {
    const m = cursor.month + delta;
    setPicked({
      year: cursor.year + Math.floor(m / 12),
      month: ((m % 12) + 12) % 12,
    });
  };

  // Who moves up and who still holds the dates, so the dialog never calls
  // dates free that someone else has
  const releasingOutcome = releasing
    ? releaseOutcome(holds, releasing, promotedByRelease(holds, releasing))
    : "";

  // Jobs that are over but still need something: a pencil never confirmed,
  // or a confirmed job whose invoice is still a draft. Listed whatever the
  // month on screen, since they're the ones waiting on you.
  const followUps = new Map(
    holds.flatMap((h) => {
      const f = followUpOf(h, h.invoice?.status ?? null, todayStr);
      return f ? [[h.id, f] as const] : [];
    }),
  );
  const toSettle = holds
    .filter((h) => followUps.has(h.id))
    .sort((a, b) => (a.dates.at(-1) ?? "").localeCompare(b.dates.at(-1) ?? ""));
  const earlierShown = earlier.filter((h) => !followUps.has(h.id));

  const renderRow = (hold: Hold) => {
    const clashWith = clashes.get(hold.id);
    const kind = kindOf(hold, Boolean(clashWith));
    const followUp = followUps.get(hold.id);
    return (
      <li key={hold.id} className="grid gap-2.5 px-5 py-3.5 max-md:px-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-medium">{hold.showName}</p>
            <p className="text-muted-foreground text-label">
              {hold.client.name} · {holdRangeLabel(hold.dates)} ·{" "}
              {hold.dates.length} day
              {hold.dates.length === 1 ? "" : "s"}
            </p>
          </div>
          <span
            className={cn(
              "text-label mt-0.5 flex shrink-0 items-center gap-1.5 whitespace-nowrap",
              kind === "clash"
                ? "text-warning font-medium"
                : "text-foreground-2",
            )}
          >
            <span
              aria-hidden="true"
              className={cn("size-[7px] rounded-full", DOT[kind])}
            />
            {isPencilled(hold) ? `${rankLabel(hold)} pencil` : "Confirmed"}
          </span>
        </div>
        {clashWith && (
          <p className="text-warning text-label font-medium">
            Clashes with{" "}
            {clashWith
              .map(
                (h) => `${h.showName}${isPencilled(h) ? "" : " (confirmed)"}`,
              )
              .join(" and ")}
          </p>
        )}
        {followUp && (
          <p className="text-foreground text-label flex items-start gap-1.5">
            <span
              aria-hidden="true"
              className="bg-primary mt-[5px] size-[7px] shrink-0 rounded-full"
            />
            {FOLLOW_UP[followUp]}
          </p>
        )}
        {isPencilled(hold) ? (
          <div className="flex flex-wrap gap-2">
            {/* Each named for its job: a screen reader's list of buttons
                would otherwise read "Edit, Release, Confirm" for every row */}
            {/* Opens the editor with the dates painted; saving it confirms the job */}
            <Button
              size="sm"
              nativeButton={false}
              role={undefined}
              className="max-md:h-10"
              render={
                <Link
                  href={`/invoices/new?hold=${hold.id}`}
                  aria-label={`Confirm ${hold.showName}`}
                >
                  Confirm
                </Link>
              }
            />
            <Button
              variant="outline"
              size="sm"
              className="max-md:h-10"
              aria-label={`Edit ${hold.showName}`}
              onClick={() => setDialog({ open: true, editing: hold })}
            >
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="max-md:h-10"
              aria-label={`Release ${hold.showName}`}
              onClick={() => setReleasing(hold)}
            >
              Release
            </Button>
          </div>
        ) : (
          <div>
            <Button
              variant="outline"
              size="sm"
              className="max-md:h-10"
              nativeButton={false}
              role={undefined}
              render={
                <Link
                  href={`/invoices/${hold.invoice?.id}`}
                  transitionTypes={["forward"]}
                >
                  Open {hold.invoice?.invoiceNumber}
                  <HugeiconsIcon icon={ArrowRight01Icon} />
                </Link>
              }
            />
          </div>
        )}
      </li>
    );
  };

  const listSection = (title: string, rows: Hold[], label = title) => (
    <CardSection className="p-0!">
      <section aria-label={label}>
        <h2 className="text-heading px-5 pt-4 pb-1 max-md:px-4">{title}</h2>
        <ul className="divide-y">{rows.map(renderRow)}</ul>
      </section>
    </CardSection>
  );

  const newPencil = (
    <Button onClick={() => setDialog({ open: true })}>
      <HugeiconsIcon icon={Add01Icon} />
      New pencil
    </Button>
  );

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 p-6 py-10 md:pb-8">
      <PageHeader
        title="Diary"
        subtitle="Pencilled jobs and the ones they became. Pencils never count towards your totals."
        actions={
          <>
            <InvoicesViewSwitch current="diary" className="max-md:hidden" />
            {newPencil}
          </>
        }
      />
      <InvoicesViewSwitch current="diary" className="-mt-2 md:hidden" />

      {/* The list (what's coming up, and anything waiting on you) and the
          month as a picture. Side by side on a wide screen; on a phone the
          list comes first, since the calendar is only a picture there */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <Card className="gap-0 py-0 xl:order-last">
          {isLoading ? (
            <CardSection className="space-y-3">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </CardSection>
          ) : isError ? (
            <CardSection>
              <LoadError
                title="Couldn't load your diary"
                detail="Check your connection and try again."
                onRetry={() => void refetch()}
                retrying={isRefetching}
              />
            </CardSection>
          ) : (
            <>
              {toSettle.length > 0 && listSection("To settle", toSettle)}
              {upcoming.length > 0 ? (
                listSection("Coming up", upcoming)
              ) : (
                <CardSection>
                  <section aria-label="Coming up">
                    <EmptyState
                      icon={Calendar03Icon}
                      title="Nothing coming up"
                      description="Pencil a job when you're asked to hold dates, and confirm it into an invoice once it's yours."
                      action={
                        <Button
                          variant="outline"
                          onClick={() => setDialog({ open: true })}
                        >
                          <HugeiconsIcon icon={Add01Icon} />
                          New pencil
                        </Button>
                      }
                    />
                  </section>
                </CardSection>
              )}
              {earlierShown.length > 0 &&
                listSection(
                  `Earlier in ${monthName(cursor.year, cursor.month).split(" ")[0]}`,
                  earlierShown,
                  `Earlier jobs in ${monthName(cursor.year, cursor.month)}`,
                )}
            </>
          )}
        </Card>

        {/* After a failed load an empty month would read as a free one */}
        {!isError && (
          <Card className="gap-0 py-0">
            <CardSection>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1">
                  <h2
                    className="text-heading min-w-[8.5rem]"
                    aria-live="polite"
                  >
                    {monthName(cursor.year, cursor.month)}
                  </h2>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Previous month"
                    onClick={() => step(-1)}
                  >
                    <HugeiconsIcon icon={ArrowLeft01Icon} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Next month"
                    onClick={() => step(1)}
                  >
                    <HugeiconsIcon icon={ArrowRight01Icon} />
                  </Button>
                </div>
                <ul
                  className="text-foreground-2 text-caption flex flex-wrap items-center gap-x-4 gap-y-1.5"
                  aria-label="Key"
                >
                  {(
                    [
                      ["confirmed", "Confirmed"],
                      ["first", "1st pencil"],
                      ["second", "2nd pencil"],
                      ["clash", "Clash"],
                    ] as const
                  ).map(([kind, label]) => (
                    <li key={kind} className="flex items-center gap-1.5">
                      <span
                        className={cn("rounded-mark h-2.5 w-4", CHIP[kind])}
                        aria-hidden="true"
                      />
                      {label}
                    </li>
                  ))}
                </ul>
              </div>

              {/* The shape of the month; the list says the same in words */}
              <div aria-hidden="true">
                <div className="bg-inset inset-ring-border rounded-panel p-1.5 inset-ring sm:p-2">
                  <div className="text-muted-foreground text-caption mb-1 grid grid-cols-7 gap-1 font-medium sm:gap-1.5">
                    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                      (d) => (
                        <span key={d} className="px-1 py-0.5 sm:px-2">
                          <span className="sm:hidden">{d.charAt(0)}</span>
                          <span className="max-sm:hidden">{d}</span>
                        </span>
                      ),
                    )}
                  </div>
                  <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                    {grid.map((date) => {
                      const otherMonth = !date.startsWith(thisMonth);
                      const here = holds.filter((h) => h.dates.includes(date));
                      const today = date === todayStr;
                      return (
                        <div
                          key={date}
                          className={cn(
                            "rounded-tile min-h-16 min-w-0 overflow-hidden p-1 sm:min-h-22 sm:p-1.5",
                            otherMonth
                              ? "text-muted-foreground"
                              : "bg-tile shadow-raised",
                            today && "ring-primary ring-[1.5px]",
                          )}
                        >
                          <span
                            className={cn(
                              "text-caption block px-0.5 tabular-nums",
                              today
                                ? "text-primary font-semibold"
                                : "font-medium",
                            )}
                          >
                            {dayOfMonth(date)}
                          </span>
                          {here.map((hold) => (
                            <span
                              key={hold.id}
                              className={cn(
                                "rounded-mark sm:text-micro mt-1 block truncate px-1 py-0.5 text-[10px] leading-tight font-medium",
                                CHIP[kindOf(hold, clashes.has(hold.id))],
                              )}
                            >
                              {isPencilled(hold) && (
                                <span className="hidden 2xl:inline">
                                  {rankLabel(hold)} ·{" "}
                                </span>
                              )}
                              {hold.showName}
                            </span>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </CardSection>
          </Card>
        )}
      </div>

      <PencilDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        editing={dialog.editing}
        holds={holds}
        initialMonth={`${thisMonth}-01`}
      />

      <AlertDialog
        open={releasing !== null}
        onOpenChange={(open) => !open && setReleasing(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Release {releasing?.showName}?</AlertDialogTitle>
            <AlertDialogDescription>{releasingOutcome}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (releasing) release.mutate(releasing);
                setReleasing(null);
              }}
            >
              Release
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
