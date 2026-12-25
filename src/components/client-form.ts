import { z } from "zod";

import { OVERTIME_RATE_TYPES } from "@/lib/overtime";

/**
 * The client form's values, for the create dialog and the edit page. Rates
 * are the text as typed: the API reads them, and blank means no rate.
 */
export const clientSchema = z.object({
  name: z.string().min(1, "Name is required"),
  addressLine1: z.string().optional(),
  addressLine2: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postalCode: z.string().optional(),
  country: z.string().optional(),
  attentionTo: z.string().optional(),
  dayRate: z.string().optional(),
  perDiemWork: z.string().optional(),
  perDiemTravel: z.string().optional(),
  overtimeTierHours: z.string().optional(),
  overtimeFirstRate: z.enum(OVERTIME_RATE_TYPES),
  overtimeAfterRate: z.enum(OVERTIME_RATE_TYPES),
  travelWorkBill: z.enum(["both", "work", "travel"]),
  travelWorkPerDiem: z.enum(["travel", "work"]),
});

export type ClientFormValues = z.infer<typeof clientSchema>;

export const EMPTY_CLIENT: ClientFormValues = {
  name: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  postalCode: "",
  country: "",
  attentionTo: "",
  dayRate: "",
  perDiemWork: "",
  perDiemTravel: "",
  overtimeTierHours: "",
  overtimeFirstRate: "1.5x",
  overtimeAfterRate: "2x",
  travelWorkBill: "both",
  travelWorkPerDiem: "travel",
};
