import {
  defineAction,
  defineRead,
  type ActionDefinition,
  type EntityLifecycleInput,
  type ReadDefinition,
} from "@brains/sdk/services";
import { z } from "@brains/utils/zod";
import { publicationMachine } from "../publication-machine";
import { publicationPipelineSnapshotSchema } from "../pipeline-snapshot";

export type PublishingTargetSchema = z.ZodObject<{
  entityType: z.ZodString;
  entityId: z.ZodString;
}>;

const publishingTargetSchema: PublishingTargetSchema = z.object({
  entityType: z.string().trim().min(1).max(120),
  entityId: z.string().trim().min(1).max(500),
});

// An editor submits the revision it displayed. Other callers, including
// the queue board, can act on an entry by its identity alone.
const reviewedTargetSchema: ReturnType<
  typeof publishingTargetSchema.extend<{
    expectedContentHash: z.ZodOptional<z.ZodString>;
  }>
> = publishingTargetSchema.extend({
  expectedContentHash: z.string().min(1).max(500).optional(),
});
export type StudioPublishingTarget = z.output<typeof reviewedTargetSchema>;

export const reorderInputSchema: ReturnType<
  typeof publishingTargetSchema.extend<{ position: z.ZodNumber }>
> = publishingTargetSchema.extend({
  position: z.number().int().positive(),
});
export type SuccessSchema = z.ZodObject<{ success: z.ZodLiteral<true> }>;
const successSchema: SuccessSchema = z.object({ success: z.literal(true) });

type PublishResultSchema = z.ZodUnion<
  [
    z.ZodObject<{
      success: z.ZodLiteral<true>;
      message: z.ZodString;
      data: z.ZodObject<{
        entityType: z.ZodString;
        entityId: z.ZodString;
        platformId: z.ZodString;
        url: z.ZodOptional<z.ZodString>;
      }>;
    }>,
    z.ZodObject<{ success: z.ZodLiteral<false>; error: z.ZodString }>,
  ]
>;
const publishResultSchema: PublishResultSchema = z.union([
  z.object({
    success: z.literal(true),
    message: z.string(),
    data: z.object({
      entityType: z.string(),
      entityId: z.string(),
      platformId: z.string(),
      url: z.string().optional(),
    }),
  }),
  z.object({ success: z.literal(false), error: z.string() }),
]);
export type PublishResult = z.output<typeof publishResultSchema>;

/** Operators' actions, by the publication's step each of them takes. */
const OPERATOR_ACTIONS = {
  queue: "queue",
  remove: "remove",
  retry: "retry",
  publish: "publish",
  sendAgain: "send-again",
} as const;

/** A step an operator takes, as the publication's own machine has it. */
function operatorStep(
  step: keyof typeof OPERATOR_ACTIONS,
  label: string,
): EntityLifecycleInput["steps"][number] {
  const { from, to } = publicationMachine.steps[step];
  return { action: OPERATOR_ACTIONS[step], label, from: [...from], to };
}

/**
 * A publishable entry's way out. Studio draws it on the entry, and the shell
 * refuses a step its status does not allow before the action runs, for
 * Studio and the agent alike.
 */
export const PUBLICATION_LIFECYCLE: EntityLifecycleInput = {
  initial: "draft",
  states: [
    { id: "draft", label: "Draft" },
    { id: "queued", label: "Queued", tone: "warn" },
    { id: "published", label: "Published", tone: "good" },
    { id: "failed", label: "Failed", tone: "error", aside: true },
    {
      id: "unconfirmed",
      label: "Unconfirmed: may have gone out",
      tone: "warn",
      aside: true,
    },
  ],
  steps: [
    operatorStep("queue", "Add to queue"),
    operatorStep("remove", "Remove from queue"),
    operatorStep("retry", "Retry"),
    { ...operatorStep("publish", "Publish now"), primary: true },
    operatorStep("sendAgain", "Send again"),
  ],
};

const ENTRY =
  "Takes the entry as { entityType, entityId }, such as a post or social-post by its id.";

type TargetStep<TName extends string> = ActionDefinition<
  TName,
  TName extends "queue" | "retry"
    ? typeof reviewedTargetSchema
    : PublishingTargetSchema,
  SuccessSchema
>;

export const publishingQueue: TargetStep<"queue"> = defineAction({
  name: "queue",
  description: `Add a public draft to its type's publish queue, to publish in its turn. ${ENTRY}`,
  permission: "trusted",
  lifecycle: PUBLICATION_LIFECYCLE,
  input: reviewedTargetSchema,
  output: successSchema,
});
export const publishingRemove: TargetStep<"remove"> = defineAction({
  name: "remove",
  description: `Take a queued entry out of the queue; it goes back to draft. ${ENTRY}`,
  permission: "trusted",
  lifecycle: PUBLICATION_LIFECYCLE,
  input: publishingTargetSchema,
  output: successSchema,
});
export const publishingRetry: TargetStep<"retry"> = defineAction({
  name: "retry",
  description: `Queue an entry whose publication failed again. ${ENTRY}`,
  permission: "trusted",
  lifecycle: PUBLICATION_LIFECYCLE,
  input: reviewedTargetSchema,
  output: successSchema,
});
export const publishingReorder: ActionDefinition<
  "reorder",
  typeof reorderInputSchema,
  SuccessSchema
> = defineAction({
  name: "reorder",
  description: `Move a queued entry to a 1-based position in its type's queue. ${ENTRY}`,
  permission: "trusted",
  input: reorderInputSchema,
  output: successSchema,
});
export const scheduleInputSchema: ReturnType<
  typeof publishingTargetSchema.extend<{ at: z.ZodString }>
> = publishingTargetSchema.extend({
  at: z
    .string()
    .datetime()
    .describe("When to publish, an ISO date-time to come"),
});
export const publishingSchedule: ActionDefinition<
  "schedule",
  typeof scheduleInputSchema,
  SuccessSchema
> = defineAction({
  name: "schedule",
  description: `Publish a public draft or queued entry at a set time; a draft is queued first. ${ENTRY}`,
  permission: "trusted",
  input: scheduleInputSchema,
  output: successSchema,
});
export const publishingUnschedule: TargetStep<"unschedule"> = defineAction({
  name: "unschedule",
  description: `Drop a queued entry's set time; it publishes in its turn again. ${ENTRY}`,
  permission: "trusted",
  input: publishingTargetSchema,
  output: successSchema,
});
export const publishingPublish: ActionDefinition<
  "publish",
  typeof reviewedTargetSchema,
  PublishResultSchema
> = defineAction({
  name: "publish",
  description: `Publish one public entry now to its platform (e.g. LinkedIn, Buttondown), or mark it published in this Brain. The user is asked to confirm before it publishes: when the user asks to publish, run it rather than asking for confirmation in plain text. Follow-ups like 'publish it now' target the entity just read, generated, or updated in the conversation, including a post just changed to draft. Missing publish assets such as generated OG images are reconciled during publishing; there is no separate reconciliation tool to call. ${ENTRY}`,
  permission: "trusted",
  confirmation: { kind: "prepared" },
  lifecycle: PUBLICATION_LIFECYCLE,
  input: reviewedTargetSchema,
  output: publishResultSchema,
});

/**
 * Not a step the shell holds to the lifecycle: a type may have no status for
 * what may have gone out, and its entries are sent again all the same. What
 * prepares it asks the publish on record instead.
 */
export const publishingSendAgain: ActionDefinition<
  "send-again",
  typeof reviewedTargetSchema,
  PublishResultSchema
> = defineAction({
  name: "send-again",
  description: `Send an entry again that is unconfirmed: it may already have gone out, and then people get it twice. Only for an entry whose publish was never confirmed, and only when the user asks to send it again after being told that it may already have gone out; never to get around a refused publish or retry. The user is asked to confirm. ${ENTRY}`,
  permission: "trusted",
  confirmation: { kind: "prepared" },
  input: reviewedTargetSchema,
  output: publishResultSchema,
});

export type ListInputSchema = z.ZodObject<{
  entityType: z.ZodOptional<z.ZodString>;
}>;
const listInputSchema: ListInputSchema = z.object({
  entityType: z
    .string()
    .optional()
    .describe("Only this publishable type, such as post or social-post"),
});
export const publishingList: ReadDefinition<
  "list",
  ListInputSchema,
  typeof publicationPipelineSnapshotSchema
> = defineRead({
  name: "list",
  description:
    "Read the publishing pipeline for the types the caller may publish: drafts, the publish queue in order with any set times, generation under way, failures, what may already have gone out without confirmation, and what was published.",
  permission: "trusted",
  input: listInputSchema,
  output: publicationPipelineSnapshotSchema,
});
