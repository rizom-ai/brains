import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

// Display data only. No evidence, instructions, profile details or tool results.
export const playbookProgressSchema: z.ZodObject<{
  runId: z.ZodString;
  title: z.ZodString;
  currentState: z.ZodString;
  completed: z.ZodBoolean;
  linear: z.ZodBoolean;
  canSkip: z.ZodBoolean;
  steps: z.ZodArray<
    z.ZodObject<{
      id: z.ZodString;
      title: z.ZodString;
      optional: z.ZodBoolean;
      done: z.ZodBoolean;
      skipped: z.ZodBoolean;
    }>
  >;
}> = z.object({
  runId: z.string().min(1),
  title: z.string().min(1),
  currentState: z.string().min(1),
  completed: z.boolean(),
  linear: z.boolean(),
  canSkip: z.boolean(),
  steps: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      optional: z.boolean(),
      done: z.boolean(),
      skipped: z.boolean(),
    }),
  ),
});
export type PlaybookProgress = z.output<typeof playbookProgressSchema>;

const request: z.ZodObject<{
  conversationId: z.ZodString;
  userPermissionLevel: z.ZodEnum<{
    admin: "admin";
    trusted: "trusted";
    public: "public";
  }>;
}> = z.object({
  conversationId: z.string().min(1),
  userPermissionLevel: z.enum(["admin", "trusted", "public"]),
});
export const playbookProgressContract: BusContract<
  typeof request,
  z.ZodNullable<typeof playbookProgressSchema>,
  "request"
> = defineBusContract({
  channel: "playbooks:progress",
  delivery: "request",
  request,
  response: playbookProgressSchema.nullable(),
});
