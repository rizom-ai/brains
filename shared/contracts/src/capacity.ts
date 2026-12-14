import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

type CapacityLimitSchema = z.ZodObject<
  {
    area: z.ZodString;
    limit: z.ZodString;
    value: z.ZodNumber;
    unit: z.ZodOptional<z.ZodString>;
    used: z.ZodOptional<z.ZodNumber>;
    setIn: z.ZodString;
  },
  z.core.$strict
>;

/**
 * One limit the brain runs under: what it is, its configured value, how much
 * of it is in use now when that is known, and where an operator changes it.
 */
export const capacityLimitSchema: CapacityLimitSchema = z.strictObject({
  /** What the limit belongs to, e.g. "jobs" or "form paperstage-paste" */
  area: z.string().min(1),
  /** The limit in words, e.g. "worker slots" */
  limit: z.string().min(1),
  value: z.number(),
  unit: z.string().min(1).optional(),
  used: z.number().optional(),
  /** Where to change it, e.g. "brain.yaml jobQueue.workerConcurrency" */
  setIn: z.string().min(1),
});

export type CapacityLimit = z.output<typeof capacityLimitSchema>;

type CapacityReportSchema = z.ZodObject<
  { limits: z.ZodArray<CapacityLimitSchema>; unanswered: z.ZodNumber },
  z.core.$strict
>;

/** Every limit the brain runs under, the shell's and each plugin's. */
export const capacityReportSchema: CapacityReportSchema = z.strictObject({
  limits: z.array(capacityLimitSchema),
  /** Plugins whose answer failed or fell outside the contract */
  unanswered: z.number().int().min(0),
});

export type CapacityReport = z.output<typeof capacityReportSchema>;

type CapacityRequestSchema = z.ZodObject<Record<string, never>, z.core.$strict>;
type CapacityResponseSchema = z.ZodArray<CapacityLimitSchema>;

/**
 * Collected by the shell's capacity report: each plugin answers with the
 * limits it enforces. Answered in the process serving the report; answers
 * read shared state, so no answer needs every process.
 */
export const capacityReportContract: BusContract<
  CapacityRequestSchema,
  CapacityResponseSchema,
  "collect"
> = defineBusContract({
  channel: "capacity:report",
  request: z.strictObject({}),
  response: z.array(capacityLimitSchema),
  delivery: "collect",
});
