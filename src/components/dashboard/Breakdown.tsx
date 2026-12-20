import { Money } from "@/components/Money";
import { INVOICE_STATUSES } from "@/lib/invoice-status";
import { formatFy } from "@/lib/tax-year";
import { cn } from "@/lib/utils";

/**
 * The secondary figures, demoted below the year: this month (or a past
 * year's best month), the year to date against last year, top jobs and the
 * status counts. One surface, four sections divided by hairlines.
 */
export interface BreakdownProps {
  currency: string;
  fy: number;
  isCurrentFy: boolean;
  month: {
    /** "This month" or "Best month 2025/26" */
    title: string;
    /** "December 2026" */
    subtitle: string;
    revenue: number;
    /** % vs the same point last month; null to hide */
    change: number | null;
    created: number;
    paid: number;
  };
  toDate: {
    /** "To 20 Dec, vs the same point in 2025/26" */
    subtitle: string;
    current: number;
    previous: number;
    change: number | null;
  };
  topJobs: { show: string; revenue: number }[];
  statusCounts: Record<"draft" | "sent" | "paid" | "overdue", number>;
  statusTotal: number;
}

const Section = ({
  title,
  subtitle,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <section className={cn("surface-section min-w-0", className)}>
    <h3 className="text-heading">{title}</h3>
    {subtitle && (
      <p className="text-label text-muted-foreground mt-0.5">{subtitle}</p>
    )}
    <div className="mt-3">{children}</div>
  </section>
);

const percent = (n: number) =>
  `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;

export const Breakdown = ({
  currency,
  fy,
  isCurrentFy,
  month,
  toDate,
  topJobs,
  statusCounts,
  statusTotal,
}: BreakdownProps) => {
  const scale = Math.max(toDate.current, toDate.previous, 1);
  return (
    <div className="[&>section]:border-border grid lg:grid-cols-2 lg:[&>section:nth-child(2)]:border-t-0 lg:[&>section:nth-child(even)]:border-l lg:[&>section:nth-child(n+3)]:border-t">
      <Section title={month.title} subtitle={month.subtitle}>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <dt className="text-label text-foreground-2">Revenue</dt>
            <dd className="mt-1">
              <Money
                amount={month.revenue}
                currency={currency}
                size="figure"
                className="max-lg:text-[1.25rem]"
              />
              {month.change !== null && (
                <span className="text-caption text-foreground-2 block">
                  <b className="text-foreground figures font-semibold">
                    {percent(month.change)}
                  </b>{" "}
                  vs this point last month
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-label text-foreground-2">Invoices created</dt>
            <dd className="text-figure figures-figure mt-1 font-semibold max-lg:text-[1.25rem]">
              {month.created}
            </dd>
          </div>
          <div>
            <dt className="text-label text-foreground-2">Invoices paid</dt>
            <dd className="text-figure figures-figure mt-1 font-semibold max-lg:text-[1.25rem]">
              {month.paid}
            </dd>
          </div>
        </dl>
      </Section>

      <Section title="Year to date" subtitle={toDate.subtitle}>
        <ul className="space-y-3">
          {[
            { fy, revenue: toDate.current, bar: "bg-foreground" },
            { fy: fy - 1, revenue: toDate.previous, bar: "bg-bar" },
          ].map((row) => (
            <li key={row.fy}>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="text-foreground-2 font-medium">
                  {formatFy(row.fy)}
                </span>
                <Money amount={row.revenue} currency={currency} />
              </div>
              <div
                className="bg-muted h-1.5 overflow-hidden rounded-full"
                aria-hidden="true"
              >
                <div
                  className={cn("h-full rounded-full", row.bar)}
                  style={{ width: `${(row.revenue / scale) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
        <p className="text-label text-foreground-2 mt-3">
          {toDate.change !== null ? (
            <>
              <b className="text-foreground figures font-semibold">
                {percent(toDate.change)}
              </b>{" "}
              {isCurrentFy
                ? "vs this point last year"
                : `vs ${formatFy(fy - 1)}`}
            </>
          ) : isCurrentFy ? (
            `Nothing invoiced by this point in ${formatFy(fy - 1)} to compare against`
          ) : (
            `No invoices in ${formatFy(fy - 1)} to compare against`
          )}
        </p>
      </Section>

      <Section title="Top jobs">
        {topJobs.length > 0 ? (
          <ol>
            {topJobs.map((item, index) => (
              <li
                key={item.show}
                className="border-border flex items-center gap-3 border-t py-2 text-sm first:border-t-0 first:pt-0"
              >
                <span className="text-muted-foreground figures w-4 shrink-0 text-right">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">
                  {item.show}
                </span>
                <Money amount={item.revenue} currency={currency} />
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-foreground-2 text-sm">
            Revenue by job appears once an invoice is sent.
          </p>
        )}
      </Section>

      <Section title="Invoice status">
        <ul>
          {INVOICE_STATUSES.map(({ value, label, dotClass }) => (
            <li
              key={value}
              className="border-border flex items-center gap-3 border-t py-2 text-sm first:border-t-0 first:pt-0"
            >
              <span
                className={cn("size-[7px] shrink-0", dotClass)}
                aria-hidden="true"
              />
              <span className="flex-1 font-medium">{label}</span>
              <span className="text-muted-foreground figures">
                {statusCounts[value]}
              </span>
              <span className="figures w-10 text-right font-semibold">
                {statusTotal > 0
                  ? Math.round((statusCounts[value] / statusTotal) * 100)
                  : 0}
                %
              </span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
};
