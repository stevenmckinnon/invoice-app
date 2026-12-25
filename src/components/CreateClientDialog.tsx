"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import {
  type ClientFormValues,
  EMPTY_CLIENT,
  clientSchema,
} from "@/components/client-form";
import { ClientFormFields } from "@/components/ClientFormFields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { useCreateClient } from "@/hooks/use-clients";

import { type Client } from "./ClientSelector";

interface CreateClientDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClientCreated: (client: Client) => void;
}

export const CreateClientDialog = ({
  open,
  onOpenChange,
  onClientCreated,
}: CreateClientDialogProps) => {
  const createClientMutation = useCreateClient();

  const form = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: EMPTY_CLIENT,
  });

  const onSubmit = (values: ClientFormValues) => {
    createClientMutation.mutate(values, {
      onSuccess: (client) => {
        onClientCreated(client);
        form.reset();
        onOpenChange(false);
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Header and footer stay put; only the sections scroll. The sections
          are the same hairlined groups as the edit page, stacked */}
      <DialogContent className="flex max-h-[min(85dvh,52rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl sm:p-0">
        <DialogHeader className="border-b px-5 py-4 pr-12 sm:px-6">
          <DialogTitle>New client</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <ClientFormFields control={form.control} layout="stacked" />
            </div>
            <DialogFooter className="bg-surface-sub rounded-b-[inherit] border-t px-5 py-3 sm:px-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  form.reset();
                  onOpenChange(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createClientMutation.isPending}>
                {createClientMutation.isPending ? "Adding…" : "Add client"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};
