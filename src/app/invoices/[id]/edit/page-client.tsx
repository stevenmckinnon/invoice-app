"use client";
import { useState } from "react";

import { ArrowLeft01Icon, LockIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useParams } from "next/navigation";

import {
  InvoiceEditor,
  InvoiceEditorSkeleton,
} from "@/components/invoice-editor/InvoiceEditor";
import { Button } from "@/components/ui/button";
import { Card, CardSection } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  type InvoiceWithRelations,
  useInvoice,
  useUpdateInvoiceNotes,
} from "@/hooks/use-invoices";
import { canCorrectInvoice, isBillingLocked } from "@/lib/invoice-lifecycle";

/**
 * Day-based drafts open in the calendar editor. Billing is locked on anything
 * that has gone out, and on count-based invoices made before days were
 * recorded, which are never converted: only their notes change here, and a
 * mistake is fixed with a corrected invoice.
 */
export default function EditInvoicePage() {
  const params = useParams();
  const invoiceId = params.id as string;
  const { data: invoice, isLoading, error } = useInvoice(invoiceId);

  if (error) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 pt-4 md:px-6 md:pt-8">
        <BackLink href="/invoices" label="Invoices" />
        <Card className="mt-4 items-center px-6 py-14 text-center">
          <div role="alert">
            <h1 className="text-heading">Couldn&apos;t open this invoice</h1>
            <p className="text-foreground-2 mt-1.5 text-sm">
              {error instanceof Error ? error.message : "Invoice not found"}
            </p>
          </div>
        </Card>
      </div>
    );
  }
  if (isLoading || !invoice) return <InvoiceEditorSkeleton />;
  if (invoice.terms && !isBillingLocked(invoice.status)) {
    return <InvoiceEditor invoice={invoice} />;
  }
  return <LockedInvoice invoice={invoice} />;
}

/** An issued invoice, or one made before days were recorded: notes only */
function LockedInvoice({ invoice }: { invoice: InvoiceWithRelations }) {
  const updateNotes = useUpdateInvoiceNotes();
  const replaced = invoice.corrections?.some((c) => c.status !== "void");
  const correctable = canCorrectInvoice(invoice.status) && !replaced;
  const [notes, setNotes] = useState(invoice.notes ?? "");
  const changed = notes.trim() !== (invoice.notes ?? "").trim();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-4 pb-10 md:px-6 md:pt-8">
      <BackLink href={`/invoices/${invoice.id}`} label={invoice.showName} />
      <h1 className="text-title">Edit notes</h1>
      <p className="text-muted-foreground mt-1 text-[0.8125rem]">
        <span className="font-mono">{invoice.invoiceNumber}</span>
        {invoice.clientName ? ` · ${invoice.clientName}` : ""}
      </p>

      <Card className="mt-5 gap-0 py-0 md:mt-6">
        <CardSection tone="sub" className="flex gap-3">
          <HugeiconsIcon
            icon={LockIcon}
            className="text-foreground-2 mt-0.5 size-5 shrink-0"
          />
          <div className="space-y-3">
            <p className="text-foreground-2 text-sm text-pretty">
              {isBillingLocked(invoice.status)
                ? "This invoice has gone out, so its billing can't change."
                : "This invoice was made before days were recorded, so its billing can't change."}{" "}
              {replaced
                ? "It has already been replaced by a corrected invoice."
                : "If something on it is wrong, issue a corrected invoice."}
            </p>
            {(correctable || !isBillingLocked(invoice.status)) && (
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={
                  <Link
                    href={
                      correctable
                        ? `/invoices/new?corrects=${invoice.id}`
                        : "/invoices/new"
                    }
                    transitionTypes={["forward"]}
                  >
                    {correctable ? "Issue corrected invoice" : "New invoice"}
                  </Link>
                }
              />
            )}
          </div>
        </CardSection>

        <form
          className="surface-section space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            updateNotes.mutate({ id: invoice.id, notes });
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="invoice-notes" className="text-heading">
              Note on the invoice
            </Label>
            <p
              id="invoice-notes-help"
              className="text-muted-foreground text-[0.8125rem]"
            >
              Printed on the PDF your client receives.
              {isBillingLocked(invoice.status) &&
                " Changing this changes the PDF. If you've already sent it, send the new copy."}
            </p>
          </div>
          <Textarea
            id="invoice-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Add a note, like a PO number or payment terms"
            aria-describedby="invoice-notes-help"
            className="min-h-28"
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={!changed || updateNotes.isPending}>
              {updateNotes.isPending ? "Saving…" : "Save notes"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

/** Back to where the person came from */
function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="mb-2 -ml-2.5"
      nativeButton={false}
      render={
        <Link href={href} transitionTypes={["back"]}>
          <HugeiconsIcon icon={ArrowLeft01Icon} />
          {label}
        </Link>
      }
    />
  );
}
