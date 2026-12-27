import { z } from "./zod";

/** Convert a canonical non-negative integer query value before schema bounds. */
export function queryInteger(value: unknown): unknown {
  if (typeof value !== "string" || !/^\d+$/u.test(value)) return value;
  return Number(value);
}

/** Where a page of a list starts; an address that says something else starts over. */
export const queryOffsetSchema: z.ZodCatch<
  z.ZodPipe<z.core.$ZodTransform<unknown, unknown>, z.ZodNumber>
> = z.preprocess(queryInteger, z.number().int().min(0).max(100_000)).catch(0);
