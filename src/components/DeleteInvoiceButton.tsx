"use client";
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
import { Spinner } from "@/components/ui/spinner";
import { useDeleteInvoice } from "@/hooks/use-invoices";
import { cn } from "@/lib/utils";

interface DeleteInvoiceButtonProps {
  invoiceId: string;
  invoiceNumber?: string;
  onDeleted?: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const DeleteInvoiceButton = ({
  invoiceId,
  invoiceNumber,
  onDeleted,
  open,
  onOpenChange,
}: DeleteInvoiceButtonProps) => {
  const deleteInvoiceMutation = useDeleteInvoice();

  const handleDelete = () => {
    deleteInvoiceMutation.mutate(invoiceId, {
      onSuccess: () => {
        onOpenChange(false);
        // Call the callback if provided
        if (onDeleted) {
          onDeleted();
        }
      },
    });
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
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
