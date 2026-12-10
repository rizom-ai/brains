import { z } from "@brains/sdk/entities";

/** The opportunity package's configuration. */
export const opportunityConfigSchema: z.ZodObject<{
  defaultApplicant: z.ZodDefault<z.ZodString>;
}> = z.object({
  /** Who a new opportunity is for when the request names no one. */
  defaultApplicant: z.string().min(1).default("self"),
});

export type OpportunityConfig = z.output<typeof opportunityConfigSchema>;
export type OpportunityConfigInput = z.input<typeof opportunityConfigSchema>;
