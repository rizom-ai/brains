import { z } from "@brains/sdk/services";
import { lifecycleConfigSchema } from "./lib/lifecycle-starters";

export const playbooksConfigSchema: z.ZodObject<
  {
    lifecycle: z.ZodDefault<
      z.ZodRecord<z.ZodString, typeof lifecycleConfigSchema>
    >;
    triggers: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodBoolean>>;
  },
  z.core.$strict
> = z
  .object({
    lifecycle: z.record(z.string(), lifecycleConfigSchema).default({}),
    triggers: z.record(z.string(), z.boolean()).default({}),
  })
  .strict();

export type PlaybooksConfig = z.output<typeof playbooksConfigSchema>;
export type PlaybooksConfigInput = z.input<typeof playbooksConfigSchema>;
