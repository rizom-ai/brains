import { defineBusContract, type BusContract } from "@brains/contracts";
import { z } from "@brains/sdk/services";

export const PLAYBOOKS_LIFECYCLE_STARTERS = "playbooks:lifecycle-starters";

const lifecycleStartersRequestSchema: z.ZodObject<
  {
    lifecycle: z.ZodOptional<z.ZodString>;
    interfaceType: z.ZodString;
    userPermissionLevel: z.ZodEnum<{
      admin: "admin";
      trusted: "trusted";
      public: "public";
    }>;
  },
  z.core.$strict
> = z
  .object({
    lifecycle: z.string().min(1).optional(),
    interfaceType: z.string().min(1),
    userPermissionLevel: z.enum(["admin", "trusted", "public"]),
  })
  .strict();

const playbookStarterSchema: z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  description: z.ZodOptional<z.ZodString>;
  playbookId: z.ZodString;
  lifecycle: z.ZodString;
  starterPrompt: z.ZodString;
}> = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  playbookId: z.string(),
  lifecycle: z.string(),
  starterPrompt: z.string(),
});

const lifecycleStartersResponseSchema: z.ZodObject<{
  starters: z.ZodArray<typeof playbookStarterSchema>;
}> = z.object({ starters: z.array(playbookStarterSchema) });

/**
 * The starters a lifecycle offers a caller, on the channel the class
 * answered: `playbooks:lifecycle-starters`.
 */
export const lifecycleStartersContract: BusContract<
  typeof lifecycleStartersRequestSchema,
  typeof lifecycleStartersResponseSchema,
  "request"
> = defineBusContract({
  channel: PLAYBOOKS_LIFECYCLE_STARTERS,
  request: lifecycleStartersRequestSchema,
  response: lifecycleStartersResponseSchema,
  delivery: "request",
});
