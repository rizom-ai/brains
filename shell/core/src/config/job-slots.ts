import { z } from "@brains/utils/zod";

/** Job types that run in slots of their own, and how many at once. */
export const jobSlotsSchema: z.ZodRecord<z.ZodString, z.ZodNumber> = z.record(
  z.string().min(1),
  z.number().int().min(1).max(64),
);
