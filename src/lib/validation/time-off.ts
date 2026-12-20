import { z } from "./zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const base = { preview: z.boolean().default(false), id: z.string().min(1).max(40).optional() };

export const timeOffSchema = z.discriminatedUnion("mode", [
  z.object({ ...base, mode: z.literal("days"), fromDate: date, toDate: date }),
  z.object({
    ...base,
    mode: z.literal("hours"),
    fromDate: date,
    fromHour: z.number().int().min(0).max(23),
    toHour: z.number().int().min(1).max(24),
  }),
]);
