/**
 * The body `POST /api/clients` and `PUT /api/clients/[id]` take, and how it
 * is stored. One schema for both, so a rate the create form can send is one
 * the edit form can send too (PUT used to refuse a number that POST took).
 */
import { z } from "zod";

import {
  MAX_NAME_LENGTH,
  MAX_SHORT_TEXT_LENGTH,
  MAX_TIER_HOURS,
  rateField,
  requiredText,
  text,
} from "@/lib/input-limits";
import { overtimeRuleData } from "@/lib/overtime";

const optionalName = (label: string) => text(label, MAX_NAME_LENGTH).optional();

export const clientInputSchema = z.object({
  name: requiredText("Client name", MAX_NAME_LENGTH),
  addressLine1: optionalName("Address line 1"),
  addressLine2: optionalName("Address line 2"),
  city: optionalName("Town or city"),
  state: optionalName("County or state"),
  postalCode: text("Postcode", MAX_SHORT_TEXT_LENGTH).optional(),
  country: optionalName("Country"),
  attentionTo: optionalName("Attention to"),
  dayRate: rateField("Day rate"),
  perDiemWork: rateField("Work per diem"),
  perDiemTravel: rateField("Travel per diem"),
  overtimeTierHours: rateField("Overtime tier hours", MAX_TIER_HOURS),
  // The forms send "" for "no tiering", which is not a valid rate
  overtimeFirstRate: z.enum(["1.5x", "2x"]).or(z.literal("")).optional(),
  overtimeAfterRate: z.enum(["1.5x", "2x"]).or(z.literal("")).optional(),
  // How a work day that also had travel bills; omitted leaves it as it is
  travelWorkBill: z.enum(["both", "work", "travel"]).optional(),
  travelWorkPerDiem: z.enum(["travel", "work"]).optional(),
});

export type ClientInput = z.infer<typeof clientInputSchema>;

/**
 * The columns to write. A rate left out or blank is stored as no rate, as
 * the forms always did. A day rate of 0 is stored as no rate too: billing
 * can't price days at nothing (`termsFromClient` refuses a day rate of 0),
 * so "no day rate yet" is the honest reading. A per diem of 0 is kept as 0.
 */
export const clientData = (parsed: ClientInput) => ({
  name: parsed.name,
  addressLine1: parsed.addressLine1,
  addressLine2: parsed.addressLine2,
  city: parsed.city,
  state: parsed.state,
  postalCode: parsed.postalCode,
  country: parsed.country,
  attentionTo: parsed.attentionTo,
  dayRate: parsed.dayRate ? parsed.dayRate : null,
  perDiemWork: parsed.perDiemWork ?? null,
  perDiemTravel: parsed.perDiemTravel ?? null,
  ...overtimeRuleData(parsed),
  travelWorkBill: parsed.travelWorkBill,
  travelWorkPerDiem: parsed.travelWorkPerDiem,
});

/** Every consumer of a client needs its rates, so the shape is shared */
export const clientSelect = {
  id: true,
  name: true,
  addressLine1: true,
  addressLine2: true,
  city: true,
  state: true,
  postalCode: true,
  country: true,
  attentionTo: true,
  dayRate: true,
  perDiemWork: true,
  perDiemTravel: true,
  overtimeTierHours: true,
  overtimeFirstRate: true,
  overtimeAfterRate: true,
  travelWorkBill: true,
  travelWorkPerDiem: true,
  createdAt: true,
  updatedAt: true,
} as const;
