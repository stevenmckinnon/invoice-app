import { ArrowDown02Icon, ArrowUp02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Money } from "@/components/Money";
import { cn, formatCurrency } from "@/lib/utils";

/**
 * The dashboard's four figures as one band: invoiced this year as the hero,
 * then paid, outstanding and the average invoice, divided by hairlines, with
 * drafts on a quiet row of their own beneath (never added into anything
 * above). All money is in ink through `Money`; colour is spent only on the
 * paid share bar and the word "overdue".
 *
 * On a phone the hero takes the full width and the other three sit in one
 * row of compact columns, so the year schedule's heading is still on the
 * first screen under the greeting and the pickers.
 */
export interface StatBandProps {
  currency: string;
  /** "this year" or "in 2025/26" */
  yearWords: string;
  fyLabel: string;
  invoiced: number;
  invoicedCount: number;
  /** Invoiced this calendar month so far; null outside the current year */
  invoicedThisMonth: number | null;
  monthName: string;
  paid: number;
  paidCount: number;
  /** Marked paid this calendar month, by paid date; null to hide */
  paidThisMonth: number | null;
  outstanding: number;
  unpaidCount: number;
  overdueCount: number;
  oldestDays: number;
  average: number;
  /** Against the same point last year (or last year whole); null to hide */
  averageChange: number | null;
  averageAgainst: string;
  drafts: number;
}

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

const Label = ({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside?: React.ReactNode;
}) => (
  <div className="text-caption lg:text-label text-foreground-2 flex items-center gap-[7px] font-medium">
    {children}
    {aside && (
      <span className="text-muted-foreground ml-auto font-normal">{aside}</span>
    )}
  </div>
);

const Note = ({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) => (
  <p
    className={cn(
      "text-caption lg:text-label text-foreground-2 mt-1.5 leading-snug lg:mt-3",
      className,
    )}
  >
    {children}
  </p>
);

/** Stat figures: 17px in the phone's compact columns, the figure size above */
const FIGURE = "max-lg:text-[1.0625rem] max-lg:leading-tight";

export const StatBand = (props: StatBandProps) => {
  const {
    currency,
    invoiced,
    paid,
    outstanding,
    average,
    averageChange,
    drafts,
  } = props;
  const share = invoiced > 0 ? Math.round((paid / invoiced) * 100) : 0;
  // Rounded to the pound: pennies either way aren't a change
  const change =
    averageChange !== null && Math.round(averageChange) !== 0
      ? averageChange
      : null;

  return (
    <>
      <div className="grid grid-cols-3 lg:grid-cols-[1.45fr_1fr_1fr_1.05fr]">
        {/* Invoiced */}
        <div className="border-border col-span-3 min-w-0 border-b px-4 py-4 lg:col-span-1 lg:border-b-0 lg:px-6 lg:py-5">
          <Label>Invoiced {props.yearWords}</Label>
          <Money
            amount={invoiced}
            currency={currency}
            size="hero"
            className="mt-1.5 block lg:mt-3"
          />
          <Note className="mt-2">
            From{" "}
            <b className="text-foreground font-medium">
              {plural(props.invoicedCount, "invoice")}
            </b>{" "}
            in tax year {props.fyLabel}
          </Note>
          {props.invoicedThisMonth !== null && props.invoicedThisMonth > 0 && (
            <p className="text-caption lg:text-label text-foreground-2 mt-1">
              <b className="text-foreground figures font-medium">
                {formatCurrency(props.invoicedThisMonth, currency)}
              </b>{" "}
              invoiced in {props.monthName}
            </p>
          )}
        </div>

        {/* Paid */}
        <div className="border-border min-w-0 px-3 py-3 lg:border-l lg:px-6 lg:py-5">
          <Label aside={invoiced > 0 ? `${share}%` : undefined}>
            <span
              className="bg-success size-[7px] shrink-0 rounded-full"
              aria-hidden="true"
            />
            Paid
          </Label>
          <Money
            amount={paid}
            currency={currency}
            size="figure"
            className={cn("mt-1.5 block lg:mt-3.5", FIGURE)}
          />
          {invoiced > 0 && (
            <div
              className="bg-border mt-2 h-[3px] overflow-hidden rounded-full lg:mt-3 lg:h-1"
              aria-hidden="true"
            >
              <div
                className="bg-success h-full rounded-full"
                style={{ width: `${share}%` }}
              />
            </div>
          )}
          <Note>
            {plural(props.paidCount, "invoice")}
            {props.paidThisMonth !== null && props.paidThisMonth > 0 && (
              <span className="block">
                <HugeiconsIcon
                  icon={ArrowUp02Icon}
                  className="mr-0.5 inline size-3 align-[-0.1em]"
                  aria-hidden="true"
                />
                <b className="text-foreground figures font-medium">
                  {formatCurrency(props.paidThisMonth, currency)}
                </b>{" "}
                paid in {props.monthName}
              </span>
            )}
          </Note>
        </div>

        {/* Outstanding */}
        <div className="border-border min-w-0 border-l px-3 py-3 lg:px-6 lg:py-5">
          <Label>
            <span
              className="bg-primary size-[7px] shrink-0 rounded-full"
              aria-hidden="true"
            />
            Outstanding
          </Label>
          <Money
            amount={outstanding}
            currency={currency}
            size="figure"
            className={cn("mt-1.5 block lg:mt-3.5", FIGURE)}
          />
          <Note>
            {props.unpaidCount} unpaid
            {props.overdueCount > 0 && (
              <>
                <span className="max-lg:hidden">, </span>
                <span className="text-destructive font-medium max-lg:block">
                  {props.overdueCount} overdue
                </span>
              </>
            )}
            {/* The unpaid list below carries each invoice's age on a phone */}
            {props.unpaidCount > 0 && (
              <span className="block max-lg:hidden">
                Oldest invoiced {plural(props.oldestDays, "day")} ago
              </span>
            )}
          </Note>
        </div>

        {/* Average */}
        <div className="border-border min-w-0 border-l px-3 py-3 lg:px-6 lg:py-5">
          <Label>Average invoice</Label>
          <Money
            amount={average}
            currency={currency}
            size="figure"
            className={cn("mt-1.5 block lg:mt-3.5", FIGURE)}
          />
          <Note>
            {change !== null ? (
              <>
                <HugeiconsIcon
                  icon={change > 0 ? ArrowUp02Icon : ArrowDown02Icon}
                  className="mr-0.5 inline size-3 align-[-0.1em]"
                  aria-hidden="true"
                />
                <b className="text-foreground figures font-medium">
                  {formatCurrency(Math.abs(change), currency, { decimals: 0 })}
                </b>{" "}
                {change > 0 ? "more" : "less"} than {props.averageAgainst}
              </>
            ) : averageChange !== null ? (
              `Same as ${props.averageAgainst}`
            ) : (
              "Per invoice"
            )}
          </Note>
        </div>
      </div>

      {drafts > 0 && (
        <div className="bg-surface-sub border-border text-caption lg:text-label text-foreground-2 flex items-center gap-3 border-t px-4 py-2.5 lg:px-6 lg:py-3">
          <span
            className="inset-ring-muted-foreground size-[7px] shrink-0 rounded-full inset-ring-[1.5px]"
            aria-hidden="true"
          />
          In drafts, not counted above
          <Money
            amount={drafts}
            currency={currency}
            muted
            className="text-label ml-auto lg:text-sm"
          />
        </div>
      )}
    </>
  );
};
