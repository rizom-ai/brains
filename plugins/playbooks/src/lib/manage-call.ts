/** One playbook_manage call: what it takes, who makes it, how it is answered. */

import { z } from "@brains/sdk/services";
import type { CallerLevel } from "./run-resolver";
import type { PlaybookStatusResponse } from "./status";

export const playbookManageInputSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<
      {
        action: z.ZodLiteral<"status">;
        runId: z.ZodOptional<z.ZodString>;
        playbookId: z.ZodOptional<z.ZodString>;
        lifecycle: z.ZodOptional<z.ZodString>;
      },
      z.core.$strip
    >,
    z.ZodObject<
      {
        action: z.ZodLiteral<"start">;
        playbookId: z.ZodString;
        repeatAfter: z.ZodOptional<z.ZodString>;
        lifecycle: z.ZodOptional<z.ZodString>;
      },
      z.core.$strip
    >,
    z.ZodObject<
      {
        action: z.ZodLiteral<"send-event">;
        runId: z.ZodOptional<z.ZodString>;
        event: z.ZodString;
        fromState: z.ZodOptional<z.ZodString>;
        context: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
      },
      z.core.$strip
    >,
  ],
  "action"
> = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("status"),
    runId: z.string().min(1).optional(),
    playbookId: z.string().min(1).optional(),
    lifecycle: z.string().min(1).optional(),
  }),
  z.object({
    action: z.literal("start"),
    playbookId: z.string().min(1),
    repeatAfter: z.string().min(1).optional(),
    lifecycle: z.string().min(1).optional(),
  }),
  z.object({
    action: z.literal("send-event"),
    runId: z.string().min(1).optional(),
    event: z.string().min(1),
    fromState: z.string().min(1).optional(),
    context: z.record(z.string(), z.unknown()).optional(),
  }),
]);

/** A playbook_manage call's outcome, as the class's handlers answered it. */
export type ManageResult =
  | { success: true; data: PlaybookStatusResponse }
  | {
      success: false;
      error: string;
      code?: "invalid_input" | "permission_denied";
    };

/** The call as the host vouches for it: where it was made, and who reads the answer. */
export interface ManageCaller {
  conversationId?: string | undefined;
  level: CallerLevel;
}
