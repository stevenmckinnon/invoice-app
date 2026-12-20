"use client";

import { useState } from "react";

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
import { buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { getInvoiceStatusConfig } from "@/lib/invoice-status";
import { cn } from "@/lib/utils";

/** Ticking "Don't ask again" on the lock warning is remembered here */
const SKIP_LOCK_KEY = "caley-skip-lock-confirm";

export const shouldConfirmLock = () => {
  try {
    return localStorage.getItem(SKIP_LOCK_KEY) !== "1";
  } catch {
    return true;
  }
};

/** The status changes that aren't routine: each takes a deliberate yes */
const COPY = {
  void: {
    title: (number: string) => `Void ${number}?`,
    body: "It stays on record but stops counting towards your totals and exports, and its PDF is no longer available. This can't be undone. To send a replacement, use Issue corrected invoice instead.",
    action: "Void invoice",
    destructive: true,
  },
  draft: {
    title: (number: string) => `Move ${number} back to draft?`,
    body: "Only do this if it never reached the client. If they have it, issue a corrected invoice instead, so your records match what they were sent.",
    action: "Move to draft",
    destructive: true,
  },
};

export type ConfirmableStatus = "void" | "draft" | "sent" | "paid" | "overdue";

const copyFor = (status: ConfirmableStatus) => {
  if (status === "void" || status === "draft") return COPY[status];
  // Leaving draft: the billing locks
  const word = getInvoiceStatusConfig(status).label.toLowerCase();
  return {
    title: () => `Mark as ${word}?`,
    body: "Its days and amounts lock. You can still change the note, and fix a mistake later by issuing a corrected invoice.",
    action: `Mark as ${word}`,
    destructive: false,
  };
};

export const ConfirmStatusDialog = ({
  status,
  invoiceNumber,
  onConfirm,
  onCancel,
  pending = false,
}: {
  /** The status waiting for a yes; null keeps the dialog closed */
  status: ConfirmableStatus | null;
  invoiceNumber: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** The change is being saved: the button can't send it twice */
  pending?: boolean;
}) => {
  const [dontAsk, setDontAsk] = useState(false);
  // The dialog stays mounted, so copy for its closing frame needs a fallback
  const copy = copyFor(status ?? "void");
  const isLock = status !== null && status !== "void" && status !== "draft";

  return (
    <AlertDialog
      open={status !== null}
      onOpenChange={(open) => {
        if (!open && !pending) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title(invoiceNumber)}</AlertDialogTitle>
          <AlertDialogDescription>{copy.body}</AlertDialogDescription>
        </AlertDialogHeader>
        {isLock && (
          <div className="flex items-center gap-2">
            <Checkbox
              id="dont-ask-lock"
              checked={dontAsk}
              onCheckedChange={(checked) => setDontAsk(checked)}
            />
            <Label htmlFor="dont-ask-lock" className="font-normal">
              Don&apos;t ask again
            </Label>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              if (pending) return;
              if (isLock && dontAsk) {
                try {
                  localStorage.setItem(SKIP_LOCK_KEY, "1");
                } catch {
                  // Asked again next time
                }
              }
              onConfirm();
            }}
            disabled={pending}
            className={cn(
              copy.destructive &&
                cn(
                  buttonVariants({ variant: "destructive" }),
                  "active:bg-destructive-hover",
                ),
            )}
          >
            {pending && <Spinner />}
            {copy.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
