"use client";

import { type Control, type FieldValues, type Path } from "react-hook-form";

import { CountryPicker } from "@/components/CountryPicker";
import { RequiredMark } from "@/components/FormSection";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";

type AddressKey =
  "addressLine1" | "addressLine2" | "city" | "state" | "postalCode" | "country";

/**
 * One address block, worded for the UK, for a client and for your own
 * details alike. The host form holds the fields under these exact names; the
 * generic only lets each keep its own value type. `required` marks the
 * fields your own details must have (line 1, town, postcode, country).
 */
export const AddressFields = <T extends FieldValues>({
  control,
  required = false,
}: {
  control: Control<T>;
  required?: boolean;
}) => {
  const mark = required ? <RequiredMark /> : null;
  const text = (
    name: AddressKey,
    label: React.ReactNode,
    autoComplete: string,
  ) => (
    <FormField
      control={control}
      name={name as Path<T>}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              autoComplete={autoComplete}
              {...field}
              value={field.value ?? ""}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <div className="space-y-4">
      {text("addressLine1", <>Address line 1{mark}</>, "address-line1")}
      {text("addressLine2", "Address line 2", "address-line2")}
      {/* items-start: an error under one field mustn't push its neighbour down */}
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        {text("city", <>Town or city{mark}</>, "address-level2")}
        {text("state", "County or state (optional)", "address-level1")}
      </div>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        {text("postalCode", <>Postcode{mark}</>, "postal-code")}
        <FormField
          control={control}
          name={"country" as Path<T>}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Country{mark}</FormLabel>
              <FormControl>
                <CountryPicker
                  value={field.value || ""}
                  onChange={field.onChange}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
};
