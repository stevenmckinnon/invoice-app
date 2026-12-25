"use client";

import { type Control, type FieldValues, type Path } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { OVERTIME_RATE_TYPES, type OvertimeRateType } from "@/lib/overtime";

/** Stored as "1.5x"; shown with a multiplication sign, as invoices show it */
const RATE_ITEMS = OVERTIME_RATE_TYPES.map((rate) => ({
  value: rate,
  label: rate.replace("x", "×"),
}));

const RateField = <T extends FieldValues>({
  control,
  name,
  label,
  fallback,
}: {
  control: Control<T>;
  name: "overtimeFirstRate" | "overtimeAfterRate";
  label: string;
  fallback: OvertimeRateType;
}) => (
  <FormField
    control={control}
    name={name as Path<T>}
    render={({ field }) => (
      <FormItem>
        <FormLabel>{label}</FormLabel>
        <Select
          items={RATE_ITEMS}
          onValueChange={field.onChange}
          value={field.value || fallback}
        >
          <FormControl>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
          </FormControl>
          <SelectContent>
            {RATE_ITEMS.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FormMessage />
      </FormItem>
    )}
  />
);

/**
 * The three fields behind a client's tiered overtime rule, shared by the create
 * dialog and the edit page so the two can't describe the same rule differently.
 *
 * The forms that host this hold the fields under these exact names; the generic
 * only exists so each can keep its own form value type.
 */
export const OvertimeTierFields = <T extends FieldValues>({
  control,
}: {
  control: Control<T>;
}) => (
  <div className="space-y-4">
    <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-3">
      <FormField
        control={control}
        name={"overtimeTierHours" as Path<T>}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Overtime tier (hours/day)</FormLabel>
            <FormControl>
              <Input
                type="number"
                step="0.5"
                inputMode="decimal"
                className="figures"
                min="0"
                placeholder="e.g. 2"
                value={field.value ?? ""}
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

      <RateField
        control={control}
        name="overtimeFirstRate"
        label="Those hours at"
        fallback="1.5x"
      />
      <RateField
        control={control}
        name="overtimeAfterRate"
        label="After that"
        fallback="2x"
      />
    </div>

    <p className="text-muted-foreground text-label text-pretty">
      The tier resets each day. Leave the hours blank to bill all overtime at
      one rate.
    </p>
  </div>
);
