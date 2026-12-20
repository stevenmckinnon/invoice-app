"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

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
import { OVERTIME_RATE_TYPES } from "@/lib/overtime";

import { type Client } from "./ClientSelector";

const clientSchema = z.object({
  name: z.string().min(1, "Name is required"),
  addressLine1: z.string().optional(),
  addressLine2: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postalCode: z.string().optional(),
  country: z.string().optional(),
  attentionTo: z.string().optional(),
  dayRate: z.union([z.string(), z.number()]).optional(),
  perDiemWork: z.union([z.string(), z.number()]).optional(),
  perDiemTravel: z.union([z.string(), z.number()]).optional(),
  overtimeTierHours: z.union([z.string(), z.number()]).optional(),
  overtimeFirstRate: z.enum(OVERTIME_RATE_TYPES),
  overtimeAfterRate: z.enum(OVERTIME_RATE_TYPES),
  travelWorkBill: z.enum(["both", "work", "travel"]),
  travelWorkPerDiem: z.enum(["travel", "work"]),
});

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

  const form = useForm<z.infer<typeof clientSchema>>({
    resolver: zodResolver(clientSchema),
    defaultValues: {
      name: "",
      addressLine1: "",
      addressLine2: "",
      city: "",
      state: "",
      postalCode: "",
      country: "",
      attentionTo: "",
      dayRate: 0,
      perDiemWork: 0,
      perDiemTravel: 0,
      overtimeTierHours: "",
      overtimeFirstRate: "1.5x",
      overtimeAfterRate: "2x",
      travelWorkBill: "both",
      travelWorkPerDiem: "travel",
    },
  });

  const onSubmit = async (values: z.infer<typeof clientSchema>) => {
    // Convert string fields to appropriate types for dayRate, perDiemWork, perDiemTravel
    const payload = {
      ...values,
      dayRate: values.dayRate ? Number(values.dayRate) : undefined,
      perDiemWork: values.perDiemWork ? Number(values.perDiemWork) : undefined,
      perDiemTravel: values.perDiemTravel
        ? Number(values.perDiemTravel)
        : undefined,
      // Blank hours means no tiering — the API clears the whole rule
      overtimeTierHours: values.overtimeTierHours
        ? Number(values.overtimeTierHours)
        : undefined,
    };
    createClientMutation.mutate(payload, {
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
