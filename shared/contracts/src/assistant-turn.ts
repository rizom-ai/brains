import { z } from "@brains/utils/zod";

/** Message metadata key the host writes on a completed assistant reply. */
export const ASSISTANT_TURN_METADATA_KEY = "assistantTurn";

type RetrievedEntitySchema = z.ZodObject<
  {
    entityType: z.ZodString;
    entityId: z.ZodString;
    revision: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
>;

const retrievedEntitySchema: RetrievedEntitySchema = z.strictObject({
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  /** Exact record read, never a version inferred from a search result or tool input. */
  revision: z.string().min(1).optional(),
});

type TurnToolCallSchema = z.ZodObject<
  {
    toolName: z.ZodString;
    ok: z.ZodBoolean;
    code: z.ZodOptional<z.ZodString>;
    startedRunId: z.ZodOptional<z.ZodString>;
    checkedRunId: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
>;

/**
 * A tool the turn called and whether it answered: a refused or failed call
 * keeps its public error code. For a successful playbook start or named
 * lookup, keep only the targeted run reference, never arguments or raw results.
 */
const turnToolCallSchema: TurnToolCallSchema = z.strictObject({
  toolName: z.string().min(1),
  ok: z.boolean(),
  code: z.string().min(1).optional(),
  startedRunId: z.string().min(1).optional(),
  checkedRunId: z.string().min(1).optional(),
});

/**
 * Host-written facts about a completed assistant turn: when it started, which
 * entities its tools actually read, and which tools it called, in order.
 * Never model- or user-supplied, and absent on replies that await
 * confirmation or answer a guest. A turn recorded before turns recorded their
 * tool calls has no `toolCalls`.
 */
export const assistantTurnSchema: z.ZodObject<
  {
    startedAt: z.ZodString;
    retrieved: z.ZodArray<RetrievedEntitySchema>;
    toolCalls: z.ZodOptional<z.ZodArray<TurnToolCallSchema>>;
  },
  z.core.$strict
> = z.strictObject({
  startedAt: z.string().datetime(),
  retrieved: z.array(retrievedEntitySchema).max(50),
  toolCalls: z.array(turnToolCallSchema).max(50).optional(),
});

export type AssistantTurn = z.output<typeof assistantTurnSchema>;
