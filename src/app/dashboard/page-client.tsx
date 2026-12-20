"use client";
import { useEffect, useState } from "react";

import { Add01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Breakdown } from "@/components/dashboard/Breakdown";
import {
  RecentInvoices,
  UnpaidList,
} from "@/components/dashboard/DashboardLists";
import { StatBand } from "@/components/dashboard/StatBand";
import { YearSchedule } from "@/components/dashboard/YearSchedule";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import { EmptyState } from "@/components/EmptyState";
import { LoadError } from "@/components/LoadError";
import { PageHeader } from "@/components/PageHeader";
import { SetupSteps } from "@/components/SetupSteps";
import { Button } from "@/components/ui/button";
import { Card, CardSection } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useInvoices } from "@/hooks/use-invoices";
import { useSession } from "@/lib/auth-client";
import {
  formatMonth,
  invoiceDay,
  localDay,
  monthKey,
} from "@/lib/calendar-date";
import {
  amountsUpTo,
  averageOf,
  daysSinceInvoiced,
  inCalendarMonth,
  inMonth,
  inTaxYear,
  issued,
  monthlyTotals,
  monthToDate,
  paidInMonth,
  sameDayLastYear,
  sumOf,
} from "@/lib/dashboard-figures";
import { formatFy, getFyStart, taxYearsOf } from "@/lib/tax-year";
import { getGreeting } from "@/lib/utils";
import { buildSchedule } from "@/lib/year-schedule";

// Aggregated stats need a single display currency — use the most common one
const dominantCurrency = (invoices: { currency: string }[]): string => {
  const counts = new Map<string, number>();
  let best = "GBP";
  let max = 0;
  for (const inv of invoices) {
    const n = (counts.get(inv.currency) ?? 0) + 1;
    counts.set(inv.currency, n);
    if (n > max) {
      max = n;
      best = inv.currency;
    }
  }
  return best;
};

/** The page's frame: phones start closer to the shell's header */
const PAGE =
  "mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 px-4 pt-5 pb-8 md:gap-6 md:p-6 md:py-10";

export default function Home() {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const {
    data: everyInvoice = [],
    isLoading,
    error,
    refetch,
    isFetching,
  } = useInvoices();
  // A voided invoice was replaced, so counting it would count the job twice
  const allInvoices = everyInvoice.filter((inv) => inv.status !== "void");
  // null = follow the most common currency until the user picks one
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const currentFy = getFyStart(new Date());
  const [selectedFy, setSelectedFy] = useState(currentFy);

  useEffect(() => {
    if (!session && !isPending) {
      // Redirect to sign in if not authenticated
      router.push("/auth/signin");
    }
  }, [session, isPending, router]);

  // Show loading while fetching data — auth is enforced server-side by the
  // proxy, so don't block rendering on the client session roundtrip
  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (error) {
    return (
      <div className={PAGE}>
        <Card className="gap-0 py-0">
          <LoadError
            title="Couldn't load your invoices"
            detail="Check your connection and try again."
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        </Card>
      </div>
    );
  }

  // The years with invoices, plus the current one: the same list the
  // Export menu offers
  const availableFys = taxYearsOf(allInvoices.map((inv) => inv.invoiceDate));

  // Every figure on this page is in one currency. Adding £ and $ together as
  // if they were the same unit gives a total that means nothing, and
  // converting needs a rate for each invoice's date, which we don't hold.
  const currencies = [...new Set(allInvoices.map((inv) => inv.currency))];
  const displayCurrency =
    selectedCurrency && currencies.includes(selectedCurrency)
      ? selectedCurrency
      : dominantCurrency(allInvoices);
  const invoices = allInvoices.filter(
    (inv) => inv.currency === displayCurrency,
  );

  const fyInvoices = inTaxYear(invoices, selectedFy);
  // Every money figure counts only what has gone out: a draft is shown as
  // its own line and never added into anything else
  const issuedInvoices = issued(invoices);
  const fyIssued = inTaxYear(issuedInvoices, selectedFy);

  // The recent list shows each invoice in its own currency, void ones
  // struck through, since they stay on record
  const recentInvoices = [...everyInvoice]
    .sort(
      (a, b) =>
        invoiceDay(b.invoiceDate).localeCompare(invoiceDay(a.invoiceDate)) ||
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 5);

  const totalRevenue = sumOf(fyIssued);
  const paidInvoices = fyInvoices.filter((inv) => inv.status === "paid");
  const paidRevenue = sumOf(paidInvoices);

  // The viewer's own today decides the current month and year; invoice
  // dates are calendar days, the same wherever they're read
  const now = new Date();
  const today = localDay(now);
  const isCurrentFy = selectedFy === currentFy;

  // Outstanding means sent and not yet paid. A draft hasn't been sent, so
  // nobody owes anything on it yet — it's counted separately.
  const outstandingInvoices = fyInvoices.filter(
    (inv) => inv.status === "sent" || inv.status === "overdue",
  );
  const outstandingRevenue = sumOf(outstandingInvoices);
  const draftRevenue = sumOf(
    fyInvoices.filter((inv) => inv.status === "draft"),
  );
  const overdueCount = outstandingInvoices.filter(
    (inv) => inv.status === "overdue",
  ).length;
  // Age from the invoice date: the only date we hold. There's no due date
  // or sent date, so this is "days since invoiced", not "days late".
  const ageOf = (inv: { invoiceDate: Date | string }) =>
    daysSinceInvoiced(inv.invoiceDate, today);
  const oldestOutstandingDays = outstandingInvoices.reduce(
    (max, inv) => Math.max(max, ageOf(inv)),
    0,
  );

  const currentMonthInvoices = inMonth(fyInvoices, monthKey(today));
  const currentMonthRevenue = isCurrentFy
    ? sumOf(issued(currentMonthInvoices))
    : 0;

  // Month-to-date against the same day last month
  const { current: monthToDateRevenue, previous: lastMonthToDateRevenue } =
    monthToDate(issuedInvoices, today);
  // null when last month had nothing by this point: any percentage against
  // zero is made up, so it's hidden instead
  const monthlyChange =
    isCurrentFy && lastMonthToDateRevenue > 0
      ? ((monthToDateRevenue - lastMonthToDateRevenue) /
          lastMonthToDateRevenue) *
        100
      : null;

  const monthName = now.toLocaleDateString("en-GB", { month: "long" });
  // By the day it was marked paid, which may be in a later tax year than
  // the invoice: that's why this reads all of them, not just this year's
  const paidThisMonth = paidInMonth(invoices, now);

  // Best month for past years, by calendar month
  const calendarMonthRevenue = Array.from({ length: 12 }, (_, i) =>
    sumOf(inCalendarMonth(fyIssued, i)),
  );
  const bestMonthRevenue = Math.max(0, ...calendarMonthRevenue);
  const bestMonthIndex = calendarMonthRevenue.indexOf(bestMonthRevenue);
  const bestMonthInvoices = inCalendarMonth(fyInvoices, bestMonthIndex);
  const bestMonthCalendarYear =
    bestMonthIndex < 3 ? selectedFy + 1 : selectedFy;

  // Status breakdown, scoped to the selected year
  const statusCounts = {
    draft: fyInvoices.filter((inv) => inv.status === "draft").length,
    sent: fyInvoices.filter((inv) => inv.status === "sent").length,
    paid: paidInvoices.length,
    overdue: overdueCount,
  };

  // Top jobs by revenue, scoped to the selected year
  const showRevenue = fyIssued.reduce(
    (acc, inv) => {
      const show = inv.showName || "Unknown";
      acc[show] = (acc[show] || 0) + Number(inv.totalAmount);
      return acc;
    },
    {} as Record<string, number>,
  );
  const topShows = Object.entries(showRevenue)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([show, revenue]) => ({ show, revenue }));

  const averageInvoice =
    fyIssued.length > 0 ? totalRevenue / fyIssued.length : 0;

  // Revenue by month, April to March, with the previous year as a
  // like-for-like reference
  const selectedTotals = monthlyTotals(issuedInvoices, selectedFy);
  const previousTotals = monthlyTotals(issuedInvoices, selectedFy - 1);
  const hasPreviousFy = previousTotals.count.some((n) => n > 0);

  // Year-to-date against the same point last year. Comparing a part-year to
  // a whole one always looks like a decline, so the current year is cut at
  // today and last year at today's date a year ago. The schedule's line,
  // the breakdown and the average invoice all use these, so they agree.
  const selectedToDate = amountsUpTo(
    issuedInvoices,
    selectedFy,
    isCurrentFy ? today : null,
  );
  const previousToDate = amountsUpTo(
    issuedInvoices,
    selectedFy - 1,
    isCurrentFy ? sameDayLastYear(today) : null,
  );
  const add = (amounts: number[]) => amounts.reduce((sum, n) => sum + n, 0);
  const toDateRevenue = add(selectedToDate);
  const previousToDateRevenue = add(previousToDate);
  const toDateChange =
    previousToDateRevenue > 0
      ? ((toDateRevenue - previousToDateRevenue) / previousToDateRevenue) * 100
      : null;
  const averageToDate = averageOf(selectedToDate);
  const previousAverageToDate = averageOf(previousToDate);
  const averageChange =
    averageToDate !== null && previousAverageToDate !== null
      ? averageToDate - previousAverageToDate
      : null;
  const against = isCurrentFy
    ? "this point last year"
    : formatFy(selectedFy - 1);

  // The year's jobs by client, drafts included (drawn outlined), in the
  // display currency so they agree with the revenue beneath them
  const lanes = buildSchedule(invoices, selectedFy);

  // With no invoices at all, a dashboard is a wall of zeros: show the first
  // steps instead, until there's an invoice
  const settingUp = everyInvoice.length === 0;

  return (
    <div className={PAGE}>
      {/* The nav already labels this page "Dashboard", so the heading
          carries the greeting instead of repeating it */}
      <PageHeader
        title={
          <span suppressHydrationWarning>
            {getGreeting(session?.user.name?.split(" ")[0])}
          </span>
        }
        subtitle={
          <span suppressHydrationWarning>
            {now.toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </span>
        }
        actions={
          // A new account's one next step is in the setup list, not here
          settingUp ? undefined : (
            <div className="flex w-full items-center gap-2 md:w-auto">
              <Select
                value={String(selectedFy)}
                onValueChange={(val) => setSelectedFy(Number(val))}
              >
                <SelectTrigger
                  className="h-11 min-w-0 flex-1 md:h-9 md:flex-none"
                  aria-label="Tax year"
                >
                  <SelectValue>
                    {(value: string) => (
                      <span>
                        <span className="text-muted-foreground">Tax year</span>{" "}
                        {formatFy(Number(value))}
                      </span>
                    )}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {availableFys.map((fy) => (
                    <SelectItem key={fy} value={String(fy)}>
                      {formatFy(fy)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {/* Only when there's a choice to make: most people bill in one */}
              {currencies.length > 1 && (
                <Select
                  value={displayCurrency}
                  onValueChange={(val) => val && setSelectedCurrency(val)}
                >
                  <SelectTrigger
                    className="h-11 w-24 md:h-9"
                    aria-label="Currency"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {currencies.map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Button
                className="h-11 max-sm:w-11 max-sm:px-0 md:h-9"
                nativeButton={false}
                render={
                  <Link href="/invoices/new">
                    <HugeiconsIcon icon={Add01Icon} aria-hidden="true" />
                    <span className="max-sm:sr-only">New invoice</span>
                  </Link>
                }
              />
            </div>
          )
        }
      />

      {settingUp ? (
        <SetupSteps />
      ) : (
        <>
          {/* One surface: the stat band, drafts apart, then the year */}
          <Card className="gap-0 overflow-hidden py-0">
            <StatBand
              currency={displayCurrency}
              yearWords={
                isCurrentFy ? "this year" : `in ${formatFy(selectedFy)}`
              }
              fyLabel={formatFy(selectedFy)}
              invoiced={totalRevenue}
              invoicedCount={fyIssued.length}
              invoicedThisMonth={isCurrentFy ? monthToDateRevenue : null}
              monthName={monthName}
              paid={paidRevenue}
              paidCount={paidInvoices.length}
              paidThisMonth={
                isCurrentFy && paidThisMonth.count > 0
                  ? paidThisMonth.amount
                  : null
              }
              outstanding={outstandingRevenue}
              unpaidCount={outstandingInvoices.length}
              overdueCount={overdueCount}
              oldestDays={oldestOutstandingDays}
              average={averageInvoice}
              averageChange={averageChange}
              averageAgainst={against}
              drafts={draftRevenue}
            />
            <CardSection className="border-border border-t">
              {lanes.length > 0 ? (
                <YearSchedule
                  lanes={lanes}
                  fy={selectedFy}
                  today={today}
                  currency={displayCurrency}
                  revenue={selectedTotals.revenue}
                  previous={hasPreviousFy ? previousTotals.revenue : null}
                  change={toDateChange}
                  changeAgainst={against}
                />
              ) : (
                <>
                  <h2 className="text-heading">Days billed and revenue</h2>
                  <EmptyState
                    title={`No jobs in ${formatFy(selectedFy)}`}
                    description="Each job appears here at its dates once you invoice it."
                  />
                </>
              )}
            </CardSection>
          </Card>

          {/* Second surface: recent invoices beside what's unpaid */}
          <Card className="gap-0 py-0 lg:grid lg:grid-cols-[minmax(0,1fr)_340px]">
            <CardSection>
              <RecentInvoices invoices={recentInvoices} />
            </CardSection>
            <CardSection className="lg:border-border lg:border-t-0 lg:border-l">
              <UnpaidList
                invoices={outstandingInvoices}
                daysOf={ageOf}
                fyLabel={formatFy(selectedFy)}
              />
            </CardSection>
          </Card>

          {/* Third surface: the secondary figures, demoted below the year */}
          <Card className="gap-0 py-0">
            <Breakdown
              currency={displayCurrency}
              fy={selectedFy}
              isCurrentFy={isCurrentFy}
              month={
                isCurrentFy
                  ? {
                      title: "This month",
                      subtitle: now.toLocaleDateString("en-GB", {
                        month: "long",
                        year: "numeric",
                      }),
                      revenue: currentMonthRevenue,
                      change: monthlyChange,
                      created: currentMonthInvoices.length,
                      paid: paidThisMonth.count,
                    }
                  : {
                      title: `Best month ${formatFy(selectedFy)}`,
                      subtitle: `${formatMonth(bestMonthCalendarYear, bestMonthIndex)} ${bestMonthCalendarYear}`,
                      revenue: bestMonthRevenue,
                      change: null,
                      created: bestMonthInvoices.length,
                      paid: bestMonthInvoices.filter(
                        (inv) => inv.status === "paid",
                      ).length,
                    }
              }
              toDate={{
                subtitle: isCurrentFy
                  ? `To ${now.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, vs the same point in ${formatFy(selectedFy - 1)}`
                  : `${formatFy(selectedFy)} vs ${formatFy(selectedFy - 1)}`,
                current: toDateRevenue,
                previous: previousToDateRevenue,
                change: toDateChange,
              }}
              topJobs={topShows}
              statusCounts={statusCounts}
              statusTotal={fyInvoices.length}
            />
          </Card>
        </>
      )}
    </div>
  );
}
