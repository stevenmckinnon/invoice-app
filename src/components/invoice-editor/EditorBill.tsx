import { DayMarks, describeDays } from "@/components/invoice/DayMarks";
import { Money } from "@/components/Money";
import { Card, CardSection } from "@/components/ui/card";
import { type StripDay, dayOfMonth, weekdayShort } from "@/lib/day-strip";
import type { Summary, SummaryLine } from "@/lib/invoice-summary";
import { cn, formatCurrency } from "@/lib/utils";

/**
 * The bill beside the calendar: the job's days as a strip, the lines it
 * bills, the total and whatever the page puts underneath (the action).
 * Presentation only. Every figure comes from the `Summary` the editor builds
 * from `billDays`, the same preview the page has always shown.
 */

const shortDay = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** "5 days, 8 to 12 Jul"; "3 days, 30 Jun to 2 Jul"; "1 day, 8 Jul" */
const jobSpan = (days: StripDay[]) => {
  const billed = days.filter((d) => d.type !== "off").length;
  if (!billed) return "";
  const first = days[0]!.date;
  const last = days.at(-1)!.date;
  const count = `${billed} ${billed === 1 ? "day" : "days"}`;
  if (first === last) return `${count}, ${shortDay(first)}`;
  const from =
    first.slice(0, 7) === last.slice(0, 7)
      ? String(dayOfMonth(first))
      : shortDay(first);
  return `${count}, ${from} to ${shortDay(last)}`;
};

/** "Work days (incl. 1 travel + work)" → ["Work days", "incl. 1 travel + work"] */
const splitNote = (description: string): [string, string | null] => {
  const match = /^(.*?) \((incl\. .*)\)$/.exec(description);
  return match ? [match[1]!, match[2]!] : [description, null];
};

/** The cells strip, for a job short enough to label its days */
const STRIP_CELLS_MAX = 14;
const STRIP_TICKS_MAX = 7;

const BillStrip = ({ days }: { days: StripDay[] }) => {
  if (days.length > STRIP_CELLS_MAX) {
    return <DayMarks days={days} size="md" />;
  }
  return (
    <div>
      <div
        role="img"
        aria-label={describeDays(days)}
        className="grid gap-[3px]"
        style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {days.map((day) => (
          <span
            key={day.date}
            className={cn(
              "relative h-6.5 rounded-[3px] first:rounded-l-tile last:rounded-r-tile",
              day.type === "work" && "bg-primary",
              day.type === "travel" && "day-travel",
              day.type === "dark" && "bg-day-dark",
              day.type === "off" && "border-input border border-dashed",
            )}
          >
            {day.overtimeHours > 0 && days.length <= STRIP_TICKS_MAX && (
              <span
                className={cn(
                  "absolute top-1/2 right-1.5 -translate-y-1/2 text-[10px] leading-none font-semibold",
                  day.type === "work"
                    ? "text-primary-foreground"
                    : "text-foreground",
                )}
              >
                +{day.overtimeHours}h
              </span>
            )}
          </span>
        ))}
      </div>
      <div
        aria-hidden="true"
        className="text-muted-foreground mt-1.5 grid gap-[3px] text-[0.75rem]"
        style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {days.map((day) => (
          <span key={day.date} className="truncate">
            {days.length <= STRIP_TICKS_MAX && `${weekdayShort(day.date)} `}
            <span className="text-foreground font-medium">
              {dayOfMonth(day.date)}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
};

const Line = ({
  label,
  how,
  amount,
  currency,
}: {
  label: string;
  how: string | null;
  amount: number;
  currency: string;
}) => (
  <li className="border-border grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 py-2.5 not-first:border-t">
    <span className="font-medium">{label}</span>
    <Money
      amount={amount}
      currency={currency}
      className="col-start-2 row-span-2 self-center"
    />
    {how && (
      <span className="text-muted-foreground col-start-1 text-[0.75rem] tabular-nums">
        {how}
      </span>
    )}
  </li>
);

export const EditorBill = ({
  summary,
  days,
  currency,
  total,
  empty,
  terms,
  children,
  actWideOnly = false,
}: {
  summary: Summary;
  /** The job as billed, gaps filled as off */
  days: StripDay[];
  currency: string;
  total: number;
  /** Why there's nothing to bill yet, or null when there is */
  empty: { title: string; detail: string } | null;
  /** The client's terms in words, under the lines */
  terms?: React.ReactNode;
  /** The action and what stands in its way */
  children?: React.ReactNode;
  /** The action's band is only for wide screens: a phone has its own bar */
  actWideOnly?: boolean;
}) => {
  const money = (n: number) => formatCurrency(n, currency);
  const times = (l: SummaryLine) =>
    `${l.qty}${l.unit ?? ""} × ${money(l.rate)}`;

  const groups = [
    summary.labour.map((l) => {
      const [label, note] = splitNote(l.description);
      const when = l.dates?.length ? shortDay(l.dates[0]!) : null;
      return { label, how: [times(l), note ?? when].filter(Boolean).join(", "), amount: l.amount };
    }),
    summary.perDiems.map((l) => {
      const [label, note] = splitNote(l.description);
      return {
        // "Travel days" on the per diem side reads as "Travel per diem"
        label: label.replace(/^(Travel|Work) days$/, "$1 per diem"),
        how: [times(l), note].filter(Boolean).join(", "),
        amount: l.amount,
      };
    }),
    [...summary.other, ...summary.expenses].map((l) => ({
      label: l.description,
      how: l.qty > 1 ? times(l) : null,
      amount: l.amount,
    })),
  ].filter((group) => group.length > 0);

  const span = jobSpan(days);

  return (
    <Card className="gap-0 py-0" role="complementary" aria-label="Bill">
      <CardSection className="pb-4">
        <div className="flex items-baseline gap-3">
          <h2 className="text-heading">Bill</h2>
          {span && (
            <span className="text-muted-foreground ml-auto text-[0.8125rem]">
              {span}
            </span>
          )}
        </div>
        {days.length > 0 && (
          <div className="mt-3">
            <BillStrip days={days} />
          </div>
        )}
      </CardSection>

      {empty ? (
        <CardSection className="py-8 text-center">
          {/* Five empty days, drawn as outlines: the strip still to fill */}
          <div aria-hidden="true" className="mb-3 inline-flex gap-[3px]">
            {Array.from({ length: 5 }, (_, i) => (
              <span
                key={i}
                className="inset-ring-input rounded-mark h-5.5 w-2.5 inset-ring-[1.5px]"
              />
            ))}
          </div>
          <p className="text-heading">{empty.title}</p>
          <p className="text-foreground-2 mx-auto mt-1 max-w-[30ch] text-[0.8125rem] text-pretty">
            {empty.detail}
          </p>
        </CardSection>
      ) : (
        <CardSection className="py-1.5">
          {groups.map((group, i) => (
            <ul
              key={i}
              className={cn(i > 0 && "border-input border-t")}
            >
              {group.map((line, j) => (
                <Line key={j} {...line} currency={currency} />
              ))}
            </ul>
          ))}
        </CardSection>
      )}

      {terms && (
        <CardSection className="text-muted-foreground py-3 text-[0.75rem] text-pretty">
          {terms}
        </CardSection>
      )}

      <CardSection
        tone="sub"
        className={cn(
          "flex items-end justify-between gap-3 py-4",
          actWideOnly && "max-lg:rounded-b-[inherit]",
        )}
      >
        <span className="text-foreground-2 pb-1 font-medium">Total</span>
        <Money amount={total} currency={currency} size="figure" />
      </CardSection>

      {children && (
        <CardSection tone="sub" className={cn("border-t-0! pt-0", actWideOnly && "max-lg:hidden")}>
          {children}
        </CardSection>
      )}
    </Card>
  );
};
