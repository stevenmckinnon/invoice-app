"use client";

import { use, useEffect, useRef } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";

import {
  type ClientFormValues,
  EMPTY_CLIENT,
  clientSchema,
} from "@/components/client-form";
import { ClientFormFields } from "@/components/ClientFormFields";
import { LoadError } from "@/components/LoadError";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardSection } from "@/components/ui/card";
import { Form } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { useClients, useUpdateClient } from "@/hooks/use-clients";
import type { OvertimeRateType } from "@/lib/overtime";

const rateType = (value: unknown): OvertimeRateType | null =>
  value === "1.5x" || value === "2x" ? value : null;

/** The column every state of this page shares, so nothing jumps on load */
const COLUMN =
  "mx-auto grid w-full max-w-4xl grid-cols-1 gap-6 p-6 py-10 md:pb-8";

export default function EditClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: clientId } = use(params);
  const router = useRouter();
  const {
    data: clients,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useClients();
  const updateClient = useUpdateClient();
  const client = clients?.find((c) => c.id === clientId);

  const form = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: EMPTY_CLIENT,
  });

  // Filled once from the loaded client; a background refetch never
  // overwrites what's being typed
  const filledFor = useRef<string | null>(null);
  useEffect(() => {
    if (!client || filledFor.current === client.id) return;
    filledFor.current = client.id;
    form.reset({
      name: client.name || "",
      addressLine1: client.addressLine1 || "",
      addressLine2: client.addressLine2 || "",
      city: client.city || "",
      state: client.state || "",
      postalCode: client.postalCode || "",
      country: client.country || "",
      attentionTo: client.attentionTo || "",
      dayRate: client.dayRate ? String(client.dayRate) : "",
      perDiemWork: client.perDiemWork ? String(client.perDiemWork) : "",
      perDiemTravel: client.perDiemTravel ? String(client.perDiemTravel) : "",
      overtimeTierHours: client.overtimeTierHours
        ? String(client.overtimeTierHours)
        : "",
      // Fall back to the common 1.5x-then-2x shape so the selects
      // read sensibly for a client with no rule set yet
      overtimeFirstRate: rateType(client.overtimeFirstRate) ?? "1.5x",
      overtimeAfterRate: rateType(client.overtimeAfterRate) ?? "2x",
      travelWorkBill: client.travelWorkBill ?? "both",
      travelWorkPerDiem: client.travelWorkPerDiem ?? "travel",
    });
  }, [client, form]);

  const onSubmit = (values: ClientFormValues) => {
    // The cache is updated on success, so the next invoice for this client
    // prices at these rates without a reload (see useUpdateClient)
    updateClient.mutate(
      { id: clientId, ...values },
      { onSuccess: () => router.push("/clients") },
    );
  };

  if (isLoading) {
    return (
      <div className={COLUMN}>
        <div className="flex items-end md:min-h-16">
          <Skeleton className="h-8 w-56" />
        </div>
        <Card className="gap-0 py-0">
          {[1, 2, 3].map((i) => (
            <CardSection
              key={i}
              className="grid gap-4 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-8"
            >
              <Skeleton className="h-5 w-24" />
              <div className="space-y-4">
                <Skeleton className="h-9.5 w-full" />
                <Skeleton className="h-9.5 w-full" />
              </div>
            </CardSection>
          ))}
        </Card>
      </div>
    );
  }

  if (isError || !client) {
    return (
      <div className={COLUMN}>
        <PageHeader title="Client" backHref="/clients" />
        <Card className="gap-0 py-0">
          <CardSection>
            {isError ? (
              <LoadError
                title="Couldn't load this client"
                detail="Check your connection and try again."
                onRetry={() => void refetch()}
                retrying={isRefetching}
              />
            ) : (
              <div role="status" className="px-4 py-10 text-center">
                <h2 className="text-heading">Client not found</h2>
                <p className="text-foreground-2 mx-auto mt-1 max-w-[34ch] text-sm text-pretty">
                  It may have been deleted. Your other clients are on the
                  Clients page.
                </p>
              </div>
            )}
          </CardSection>
        </Card>
      </div>
    );
  }

  return (
    <div className={COLUMN}>
      <PageHeader title={client.name} backHref="/clients" />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <Card className="gap-0 py-0">
            <ClientFormFields control={form.control} />
            <CardSection
              tone="sub"
              className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"
            >
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push("/clients")}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={updateClient.isPending}>
                {updateClient.isPending ? "Saving…" : "Save changes"}
              </Button>
            </CardSection>
          </Card>
        </form>
      </Form>
    </div>
  );
}
