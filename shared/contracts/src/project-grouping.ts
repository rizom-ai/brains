import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

export const DEFAULT_PROJECT_GROUPING = "projects";
const request: z.ZodObject<
  Record<string, never>,
  z.core.$strict
> = z.strictObject({});
const response: z.ZodString = z
  .string()
  .max(80)
  .regex(/^[a-z][a-z0-9-]*$/);

/** Board owns this setting even when no cards currently use it. */
export const projectGroupingContract: BusContract<
  typeof request,
  typeof response,
  "request"
> = defineBusContract({
  channel: "action-board:project-grouping",
  request,
  response,
  delivery: "request",
});
