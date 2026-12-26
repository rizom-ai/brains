import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

export const STUDIO_LIBRARY_SOURCE = "studio-library";
const request: z.ZodType<{ userId: string; personId: string; id: string }> =
  z.strictObject({
    userId: z.string().min(1),
    personId: z.string().min(1),
    id: z.uuid(),
  });
const response: z.ZodType<{
  entityType: string;
  total: number;
  dateLabel?: string | undefined;
  undated?: number | undefined;
  modes: string[];
} | null> = z
  .strictObject({
    entityType: z.string(),
    total: z.number().int().nonnegative(),
    dateLabel: z.string().optional(),
    undated: z.number().int().nonnegative().optional(),
    modes: z.array(z.string()),
  })
  .nullable();
export const studioLibraryContextContract: BusContract<
  typeof request,
  typeof response,
  "request"
> = defineBusContract({
  channel: "studio:library-context",
  request,
  response,
  delivery: "request",
});
