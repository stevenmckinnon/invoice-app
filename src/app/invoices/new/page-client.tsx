"use client";

import { useState } from "react";

import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import {
  InvoiceEditor,
  InvoiceEditorSkeleton,
} from "@/components/invoice-editor/InvoiceEditor";
import { LoadError } from "@/components/LoadError";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type Hold, useHolds } from "@/hooks/use-holds";
import { InvoiceLoadError, useInvoice } from "@/hooks/use-invoices";

/**
 * New invoices are built from days in the calendar editor. With `corrects`,
 * the new one starts from the issued invoice it replaces; with `hold`, from
 * the pencil it confirms. If that source can't be had, the page says so
 * rather than opening a plain new invoice, which would neither void the
 * original nor confirm the pencil.
 */
export default function NewInvoicePage({
  corrects,
  hold,
}: {
  corrects?: string;
  hold?: string;
}) {
  const original = useInvoice(corrects);
  const holds = useHolds();
  // The pencil the editor started from. Creating the invoice confirms it, and
  // the list then says so; the editor must not turn into "already confirmed"
  // while the invoice's page loads.
  const [startedFrom, setStartedFrom] = useState<Hold | null>(null);
  const usable = holds.data?.find((h) => h.id === hold && h.invoiceId === null);
  if (hold && !startedFrom && usable) setStartedFrom(usable);
  // The editor takes its starting values once, so it waits for them
  if ((corrects && original.isLoading) || (hold && !corrects && holds.isLoading)) {
    return <InvoiceEditorSkeleton />;
  }

  if (corrects) {
    if (!original.data) {
      const missing =
        original.error instanceof InvoiceLoadError &&
        original.error.status === 404;
      return (
        <SourceProblem back="/invoices" backLabel="Invoices">
          {missing ? (
            <LoadErrorWithoutRetry
              title="That invoice isn't there any more"
              detail="It may have been deleted. There's nothing to correct."
            />
          ) : (
            <LoadError
              title="Couldn't load the invoice to correct"
              detail="Nothing has changed on it. Check your connection and try again."
              onRetry={() => void original.refetch()}
              retrying={original.isFetching}
            />
          )}
        </SourceProblem>
      );
    }
    return <InvoiceEditor correcting={original.data} />;
  }

  if (hold) {
    if (startedFrom) return <InvoiceEditor fromHold={startedFrom} />;
    if (holds.error && !holds.data) {
      return (
        <SourceProblem back="/invoices/diary" backLabel="Diary">
          <LoadError
            title="Couldn't load the pencil to confirm"
            detail="Check your connection and try again."
            onRetry={() => void holds.refetch()}
            retrying={holds.isFetching}
          />
        </SourceProblem>
      );
    }
    const pencil = holds.data?.find((h) => h.id === hold);
    // Gone, or already confirmed: a second invoice would confirm nothing
    if (!pencil || pencil.invoiceId !== null) {
      return (
        <SourceProblem back="/invoices/diary" backLabel="Diary">
          <LoadErrorWithoutRetry
            title="That pencil isn't there any more"
            detail={
              pencil
                ? "It has already been confirmed, so it has an invoice."
                : "It may have been released. Pencil the job again from the Diary."
            }
          />
        </SourceProblem>
      );
    }
    return <InvoiceEditorSkeleton />;
  }

  return <InvoiceEditor />;
}

const SourceProblem = ({
  back,
  backLabel,
  children,
}: {
  back: string;
  backLabel: string;
  children: React.ReactNode;
}) => (
  <div className="mx-auto w-full max-w-3xl px-4 pt-4 md:px-6 md:pt-8">
    <Button
      variant="ghost"
      size="sm"
      className="mb-2 -ml-2.5"
      nativeButton={false}
      render={
        <Link href={back} transitionTypes={["back"]}>
          <HugeiconsIcon icon={ArrowLeft01Icon} />
          {backLabel}
        </Link>
      }
    />
    <Card className="mt-4 py-0">{children}</Card>
  </div>
);

/** A source that won't come back however often it's retried */
const LoadErrorWithoutRetry = ({
  title,
  detail,
}: {
  title: string;
  detail: string;
}) => (
  <div role="alert" className="flex flex-col items-center px-6 py-14 text-center">
    <h2 className="text-heading">{title}</h2>
    <p className="text-foreground-2 mt-1.5 max-w-sm text-sm">{detail}</p>
  </div>
);
