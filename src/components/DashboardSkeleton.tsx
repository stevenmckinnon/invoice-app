import { Card, CardSection } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the dashboard's surfaces: the greeting and pickers, the stat band
 * with the year schedule beneath it, then recent invoices beside the unpaid
 * list, so nothing shifts when the data lands.
 */
export const DashboardSkeleton = () => (
  <div
    role="status"
    aria-label="Loading dashboard"
    className="animate-in fade-in mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 px-4 pt-5 pb-8 duration-300 motion-reduce:animate-none md:gap-6 md:p-6 md:py-10"
  >
    <div className="flex flex-col justify-between gap-4 md:min-h-16 md:flex-row md:items-end">
      <div>
        <Skeleton className="h-7 w-56 md:h-8 md:w-72" />
        <Skeleton className="mt-2 h-4 w-48" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-11 flex-1 md:h-9 md:w-36 md:flex-none" />
        <Skeleton className="h-11 w-11 md:h-9 md:w-32" />
      </div>
    </div>

    <Card className="gap-0 overflow-hidden py-0">
      <div className="grid grid-cols-3 lg:grid-cols-[1.45fr_1fr_1fr_1.05fr]">
        <div className="border-border col-span-3 border-b px-4 py-4 lg:col-span-1 lg:border-b-0 lg:px-6 lg:py-5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="mt-3 h-10 w-52 lg:h-12" />
          <Skeleton className="mt-3 h-4 w-44" />
        </div>
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={
              i === 0
                ? "border-border px-3 py-3 lg:border-l lg:px-6 lg:py-5"
                : "border-border border-l px-3 py-3 lg:px-6 lg:py-5"
            }
          >
            <Skeleton className="h-4 w-16" />
            <Skeleton className="mt-3 h-6 w-20 lg:h-7 lg:w-28" />
            <Skeleton className="mt-3 h-3 w-16 lg:w-24" />
          </div>
        ))}
      </div>
      <CardSection className="border-border border-t">
        <Skeleton className="h-5 w-44" />
        <div className="mt-5 hidden space-y-4 lg:block">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
        <div className="mt-4 space-y-3 lg:hidden">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </CardSection>
    </Card>

    <Card className="gap-0 py-0 lg:grid lg:grid-cols-[minmax(0,1fr)_340px]">
      <CardSection className="space-y-3">
        <Skeleton className="h-5 w-36" />
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </CardSection>
      <CardSection className="lg:border-border space-y-3 lg:border-t-0 lg:border-l">
        <Skeleton className="h-5 w-20" />
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </CardSection>
    </Card>
  </div>
);
