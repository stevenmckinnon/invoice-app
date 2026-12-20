"use client";

import { type Control, type FieldValues, type Path } from "react-hook-form";

import { AddressFields } from "@/components/AddressFields";
import { FormSection, RequiredMark } from "@/components/FormSection";
import { OvertimeTierFields } from "@/components/OvertimeTierFields";
import { TravelWorkFields } from "@/components/TravelWorkFields";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";

/**
 * A client's fields as hairlined sections (details, address, rates,
 * overtime, travel and work), shared by the create dialog and the edit page
 * so the two can't drift. The host form holds the fields under these exact
 * names and supplies the surface: `<Card className="gap-0 py-0">` on a page,
 * the dialog's own body in a dialog. Presentation only.
 */
export const ClientFormFields = <T extends FieldValues>({
  control,
  layout = "aside",
}: {
  control: Control<T>;
  layout?: "aside" | "stacked";
}) => {
  const money = (name: string, label: string) => (
    <FormField
      control={control}
      name={name as Path<T>}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type="number"
              step="0.01"
              inputMode="decimal"
              className="figures"
              value={field.value || ""}
              onChange={field.onChange}
              onBlur={field.onBlur}
              name={field.name}
              ref={field.ref}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <>
      <FormSection title="Details" layout={layout}>
        {/* items-start: an error under one field mustn't push its neighbour down */}
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <FormField
            control={control}
            name={"name" as Path<T>}
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Client name
                  <RequiredMark />
                </FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name={"attentionTo" as Path<T>}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Attention to</FormLabel>
                <FormControl>
                  <Input {...field} value={field.value ?? ""} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </FormSection>

      <FormSection title="Address" layout={layout}>
        <AddressFields control={control} />
      </FormSection>

      <FormSection
        title="Rates"
        description="The same for every job with this client."
        layout={layout}
      >
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-3">
          {money("dayRate", "Day rate (£)")}
          {money("perDiemWork", "Work per diem (£ a day)")}
          {money("perDiemTravel", "Travel per diem (£ a day)")}
        </div>
      </FormSection>

      <FormSection title="Overtime" layout={layout}>
        <OvertimeTierFields control={control} />
      </FormSection>

      <FormSection title="Work and travel on one day" layout={layout}>
        <TravelWorkFields control={control} />
      </FormSection>
    </>
  );
};
