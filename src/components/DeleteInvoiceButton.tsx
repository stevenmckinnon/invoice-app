"use client";
import { useState } from "react";

import { Delete01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useDeleteInvoice } from "@/hooks/use-invoices";
import { cn } from "@/lib/utils";

interface DeleteInvoiceButtonProps {
  invoiceId: string;
  invoiceNumber?: string;
  onDeleted?: () => void;
  size?: "default" | "sm" | "lg" | "icon";
  /**
   * Control the confirmation from outside, e.g. a "Delete" item in an
   * overflow menu. With these set, no trigger button is rendered.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const DeleteInvoiceButton = ({
  invoiceId,
  invoiceNumber,
  onDeleted,
  size = "default",
  open: controlledOpen,
  onOpenChange,
}: DeleteInvoiceButtonProps) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : uncontrolledOpen;
  const setOpen = (next: boolean) =>
    controlled ? onOpenChange?.(next) : setUncontrolledOpen(next);
  const deleteInvoiceMutation = useDeleteInvoice();

  const handleDelete = () => {
    deleteInvoiceMutation.mutate(invoiceId, {
      onSuccess: () => {
        setOpen(false);
        // Call the callback if provided
        if (onDeleted) {
          onDeleted();
        }
      },
    });
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      {!controlled && (
        <AlertDialogTrigger render={<Button variant="outline" size={size} />}>
          <HugeiconsIcon icon={Delete01Icon} className="h-4 w-4" /> Delete
        </AlertDialogTrigger>
      )}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Delete {invoiceNumber ?? "this invoice"}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            It&apos;s a draft, so it&apos;s removed for good, with its days and
            expenses. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteInvoiceMutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              // Keep the dialog open while the mutation runs
              e.preventDefault();
              handleDelete();
            }}
            disabled={deleteInvoiceMutation.isPending}
            // The button's own destructive variant, which holds its contrast
            // in both themes; the press colour stays red rather than blue
            className={cn(
              buttonVariants({ variant: "destructive" }),
              "active:bg-destructive-hover",
            )}
          >
            {deleteInvoiceMutation.isPending && <Spinner />}
            Delete invoice
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
