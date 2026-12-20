"use client";

import { CheckmarkCircle02Icon, CircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { LoadError } from "@/components/LoadError";
import { Button } from "@/components/ui/button";
import { Card, CardSection } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useClients } from "@/hooks/use-clients";
import { useProfile } from "@/hooks/use-profile";
import { describeGaps, profileGaps } from "@/lib/profile-readiness";
import { cn } from "@/lib/utils";

type Step = {
  title: string;
  why: string;
  done: boolean;
  href: string;
  action: string;
};

/**
 * What a new account sees in place of a dashboard of zeros: the three things
 * a first invoice needs, each ticked from what's really there. The same
 * three steps as the iOS app's "Get set up" card. The dashboard shows it
 * only while there are no invoices, so the last step is never done here.
 */
export const SetupSteps = () => {
  // Fresh, so filling the profile in another tab ticks the step on return
  const profile = useProfile({ fresh: true });
  const clients = useClients();

  const failed = profile.error || clients.error;
  const loading = profile.isLoading || clients.isLoading;

  let steps: Step[] = [];
  if (!failed && !loading) {
    const gaps = profileGaps(profile.data);
    const list = clients.data ?? [];
    const priced = list.some((c) => Number(c.dayRate) > 0);
    steps = [
      {
        title: "Your details",
        why:
          gaps.length > 0 && gaps.length < 3
            ? `Still needed: ${describeGaps(gaps)}.`
            : "Your name, address and bank details go on every invoice.",
        done: gaps.length === 0,
        href: "/profile",
        action: gaps.length === 0 ? "Edit details" : "Add your details",
      },
      {
        title: "Add a client",
        why:
          list.length > 0 && !priced
            ? "Give a client a day rate. Invoices are priced from your client's day rate and per diems."
            : "Invoices are priced from your client's day rate and per diems.",
        done: priced,
        href: "/clients",
        action: priced ? "View clients" : "Add a client",
      },
      {
        title: "First invoice",
        why: "Paint the days you worked and Caley prices them.",
        done: false,
        href: "/invoices/new",
        action: "New invoice",
      },
    ];
  }
  const firstToDo = steps.findIndex((s) => !s.done);

  return (
    <Card className="gap-0 py-0">
      <CardSection>
        <h2 className="text-heading">Get set up</h2>
      </CardSection>
      {failed ? (
        <CardSection>
          <LoadError
            title="Couldn't load your setup"
            onRetry={() => {
              void profile.refetch();
              void clients.refetch();
            }}
            retrying={profile.isFetching || clients.isFetching}
          />
        </CardSection>
      ) : loading ? (
        <CardSection aria-busy="true" className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="rounded-panel h-12 w-full" />
          ))}
        </CardSection>
      ) : (
        <ol className="contents">
          {steps.map((step, i) => (
            <li
              key={step.title}
              className="surface-section border-border grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 border-t sm:grid-cols-[auto_1fr_auto]"
            >
              <HugeiconsIcon
                icon={step.done ? CheckmarkCircle02Icon : CircleIcon}
                className={cn(
                  "size-5 shrink-0",
                  step.done ? "text-success" : "text-muted-foreground",
                )}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {step.title}
                  <span className="sr-only">
                    {step.done ? ", done" : ", to do"}
                  </span>
                </p>
                <p className="text-label text-foreground-2">{step.why}</p>
              </div>
              <Button
                size="sm"
                // Under the text on a phone, beside it from sm up
                className="col-start-2 justify-self-start sm:col-start-3"
                variant={
                  i === firstToDo ? "default" : step.done ? "ghost" : "outline"
                }
                nativeButton={false}
                render={<Link href={step.href}>{step.action}</Link>}
              />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
};
