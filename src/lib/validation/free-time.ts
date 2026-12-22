import { z } from "./zod";
import { requiredText } from "@/lib/validation/common";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Conditions of a free-time subscription (#386); hours are in the masseur's zone. */
export const freeTimeSubscriptionSchema = z
  .object({
    masseurId: requiredText(64),
    dateFrom: day,
    dateTo: day,
    fromHour: z.number().int().min(0).max(23),
    toHour: z.number().int().min(1).max(24),
    homeVisit: z.boolean().default(false),
  })
  .refine((value) => value.fromHour < value.toHour, { message: "invalid_time_range" })
  .refine((value) => value.dateFrom <= value.dateTo, { message: "invalid_date_range" });

export type FreeTimeSubscriptionInput = z.infer<typeof freeTimeSubscriptionSchema>;
