import { actorRefSchema } from "@brains/contracts";
import { baseEntityParserSchema } from "@brains/sdk/internal/entity-runtime";
import { fillCapturedAt, flattenStoredPerson } from "./stored-shape";
import { z } from "@brains/utils/zod";

type MemoryTimeRangeSchema = z.ZodObject<{
  start: z.ZodString;
  end: z.ZodString;
}>;

/** The span of a conversation that a memory was captured from. */
export const memoryTimeRangeSchema: MemoryTimeRangeSchema = z.object({
  start: z.string().datetime(),
  end: z.string().datetime(),
});

export const memoryActorReferenceSchema: z.ZodObject<{
  identity: typeof actorRefSchema;
  identityAliases: z.ZodOptional<z.ZodArray<typeof actorRefSchema>>;
  displayName: z.ZodOptional<z.ZodString>;
}> = z.object({
  identity: actorRefSchema,
  identityAliases: z.array(actorRefSchema).optional(),
  displayName: z.string().optional(),
});

export type MemoryActorReference = z.output<typeof memoryActorReferenceSchema>;

/** An actor's canonical id, as `actorRefKey` writes it: `user:usr_…`, `external:ext_…`. */
const actorIdSchema: z.ZodString = z
  .string()
  .regex(/^(user|external|agent|service):.+$/);

type ActionItemAssigneeSchema = z.ZodObject<{
  name: z.ZodString;
  id: z.ZodOptional<z.ZodString>;
  aliases: z.ZodOptional<z.ZodArray<z.ZodString>>;
}>;

/** Who a card is for: a name, and their actor id when the brain knows it. */
export const actionItemAssigneeSchema: ActionItemAssigneeSchema = z.object({
  name: z.string().min(1),
  id: actorIdSchema.optional(),
  /** Other ids the same person was seen under. */
  aliases: z.array(actorIdSchema).optional(),
});

type ActionItemRequesterSchema = z.ZodObject<{
  name: z.ZodOptional<z.ZodString>;
  id: z.ZodString;
  aliases: z.ZodOptional<z.ZodArray<z.ZodString>>;
}>;

/** Who asked for a card: always a known actor, named when the name is known. */
export const actionItemRequesterSchema: ActionItemRequesterSchema = z.object({
  name: z.string().min(1).optional(),
  id: actorIdSchema,
  aliases: z.array(actorIdSchema).optional(),
});

export type ActionItemAssignee = z.output<typeof actionItemAssigneeSchema>;
export type ActionItemRequester = z.output<typeof actionItemRequesterSchema>;

const storedAssigneeSchema: z.ZodPreprocess<typeof actionItemAssigneeSchema> =
  z.preprocess(flattenStoredPerson, actionItemAssigneeSchema);

const storedRequesterSchema: z.ZodPreprocess<typeof actionItemRequesterSchema> =
  z.preprocess(flattenStoredPerson, actionItemRequesterSchema);

type ActionItemStatusSchema = z.ZodEnum<{
  open: "open";
  doing: "doing";
  blocked: "blocked";
  done: "done";
  dropped: "dropped";
}>;

/** To do, doing, blocked and done are board columns; dropped leaves the board. */
export const actionItemStatusSchema: ActionItemStatusSchema = z.enum([
  "open",
  "doing",
  "blocked",
  "done",
  "dropped",
]);

type ActionItemSourceRefSchema = z.ZodObject<{
  sourceId: z.ZodString;
  entityType: z.ZodString;
  entityId: z.ZodString;
}>;

/** The source entry behind a tracked item or a manually added board card. */
export const actionItemSourceRefSchema: ActionItemSourceRefSchema = z.object({
  sourceId: z.string().min(1),
  entityType: z.string().min(1),
  entityId: z.string().min(1),
});

type ActionItemMetadataSchema = z.ZodObject<{
  /** Absent on items projected before origins were recorded: a conversation. */
  origin: z.ZodOptional<
    z.ZodEnum<{
      conversation: "conversation";
      inbox: "inbox";
      board: "board";
    }>
  >;
  conversationId: z.ZodOptional<z.ZodString>;
  interfaceType: z.ZodOptional<z.ZodString>;
  channelId: z.ZodOptional<z.ZodString>;
  channelName: z.ZodOptional<z.ZodString>;
  sourceRef: z.ZodOptional<ActionItemSourceRefSchema>;
  capturedAt: z.ZodISODateTime;
  status: ActionItemStatusSchema;
  assignedTo: z.ZodOptional<z.ZodArray<typeof actionItemAssigneeSchema>>;
  requestedBy: z.ZodOptional<z.ZodArray<typeof actionItemRequesterSchema>>;
  dueDate: z.ZodOptional<z.ZodISODate>;
  commitment: z.ZodOptional<z.ZodBoolean>;
  dependsOn: z.ZodOptional<z.ZodArray<z.ZodString>>;
  milestone: z.ZodOptional<z.ZodString>;
  projectedBodyHash: z.ZodOptional<z.ZodString>;
  projectedAssigneeHash: z.ZodOptional<z.ZodString>;
  projectedDueDate: z.ZodOptional<z.ZodISODate>;
}>;

const CONVERSATION_FIELDS = [
  "conversationId",
  "interfaceType",
  "channelId",
] as const;

/**
 * A conversation item carries its conversation; an Inbox item, its source. A
 * card added on the board needs neither.
 */
function requireOriginFields(
  metadata: Record<string, unknown>,
  context: z.RefinementCtx,
): void {
  if (metadata["origin"] === "board") return;
  const required =
    metadata["origin"] === "inbox"
      ? (["sourceRef"] as const)
      : CONVERSATION_FIELDS;
  for (const field of required) {
    if (metadata[field] === undefined) {
      context.addIssue({
        code: "custom",
        path: [field],
        message:
          metadata["origin"] === "inbox"
            ? `An action item tracked from the Inbox needs ${field}`
            : `An action item from a conversation needs ${field}`,
      });
    }
  }
}

/** Where a card came from: facts Studio shows, never fields it edits. */
const provenance = { studioWidget: "provenance" } as const;
/** Ids the origin is routed by; unreadable chat-app ids, so never shown. */
const routing = { studioWidget: "hidden" } as const;

const reference = z
  .string()
  .min(1)
  .max(500)
  .refine((id) => id.trim() === id);
const planningFields = {
  commitment: z.boolean().optional(),
  dependsOn: z
    .array(reference)
    .max(50)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Choose each dependency once.",
    )
    .optional(),
  milestone: reference.optional(),
};
const originShape = {
  origin: z
    .enum(["conversation", "inbox", "board"])
    .optional()
    .meta(provenance),
  conversationId: z.string().optional().meta(routing),
  interfaceType: z.string().optional().meta(provenance),
  channelId: z.string().optional().meta(routing),
  channelName: z.string().optional().meta(provenance),
  sourceRef: actionItemSourceRefSchema.optional().meta(provenance),
  capturedAt: z.iso.datetime().meta(provenance),
};

export const actionItemMetadataSchema: ActionItemMetadataSchema = z
  .object({
    ...originShape,
    ...planningFields,
    status: actionItemStatusSchema,
    // Studio assigns from the brain's members and shows people by name.
    assignedTo: z
      .array(actionItemAssigneeSchema)
      .optional()
      .meta({ studioWidget: "members" }),
    requestedBy: z
      .array(actionItemRequesterSchema)
      .optional()
      .meta({ studioWidget: "people" }),
    /** When the work is due, when someone named a date; most cards have none. */
    dueDate: z.iso.date().optional(),
    /** Body hash when the projector wrote the item; a different body is the board's. */
    projectedBodyHash: z.string().optional().meta({ studioWidget: "hidden" }),
    /** Owner hash when a finder wrote the item; a different owner is the board's. */
    projectedAssigneeHash: z
      .string()
      .optional()
      .meta({ studioWidget: "hidden" }),
    /** Due date when a finder wrote the item; a different one is the board's. */
    projectedDueDate: z.iso.date().optional().meta({ studioWidget: "hidden" }),
  })
  .superRefine(requireOriginFields);

/** Action item metadata as stored, including items written before the trim. */
export const actionItemStoredMetadataSchema: z.ZodPreprocess<
  z.ZodObject<
    Omit<ActionItemMetadataSchema["shape"], "assignedTo" | "requestedBy"> & {
      assignedTo: z.ZodOptional<z.ZodArray<typeof storedAssigneeSchema>>;
      requestedBy: z.ZodOptional<z.ZodArray<typeof storedRequesterSchema>>;
    }
  >
> = z.preprocess(
  fillCapturedAt,
  z
    .object({
      ...originShape,
      ...planningFields,
      status: actionItemStatusSchema,
      assignedTo: z.array(storedAssigneeSchema).optional(),
      requestedBy: z.array(storedRequesterSchema).optional(),
      dueDate: z.iso.date().optional(),
      projectedBodyHash: z.string().optional().meta({ studioWidget: "hidden" }),
      projectedAssigneeHash: z
        .string()
        .optional()
        .meta({ studioWidget: "hidden" }),
      projectedDueDate: z.iso
        .date()
        .optional()
        .meta({ studioWidget: "hidden" }),
    })
    .superRefine(requireOriginFields),
);

/** Action item entity metadata, as parsed from stored records. */
export type ActionItemMetadata = z.output<
  typeof actionItemStoredMetadataSchema
>;
export type ActionItemStatus = ActionItemMetadata["status"];
export type ActionItemSourceRef = z.output<typeof actionItemSourceRefSchema>;

export type ActionItemOrigin =
  | {
      kind: "conversation";
      conversationId: string;
      interfaceType: string;
      channelId: string;
      channelName?: string;
      /** When the conversation it came from ended. */
      capturedAt: string;
    }
  | { kind: "inbox"; sourceRef: ActionItemSourceRef; capturedAt: string }
  /** Added on the board by hand; `capturedAt` is when. */
  | { kind: "board"; capturedAt: string; sourceRef?: ActionItemSourceRef };

/** Where an action item came from; the schema guarantees one complete answer. */
export function actionItemOrigin(
  metadata: Pick<
    ActionItemMetadata,
    | "origin"
    | "conversationId"
    | "interfaceType"
    | "channelId"
    | "channelName"
    | "sourceRef"
    | "capturedAt"
  >,
): ActionItemOrigin {
  if (metadata.origin === "board") {
    return {
      kind: "board",
      capturedAt: metadata.capturedAt,
      ...(metadata.sourceRef ? { sourceRef: metadata.sourceRef } : {}),
    };
  }
  if (metadata.origin === "inbox" && metadata.sourceRef) {
    return {
      kind: "inbox",
      sourceRef: metadata.sourceRef,
      capturedAt: metadata.capturedAt,
    };
  }
  if (
    metadata.conversationId !== undefined &&
    metadata.interfaceType !== undefined &&
    metadata.channelId !== undefined
  ) {
    return {
      kind: "conversation",
      conversationId: metadata.conversationId,
      interfaceType: metadata.interfaceType,
      channelId: metadata.channelId,
      ...(metadata.channelName ? { channelName: metadata.channelName } : {}),
      capturedAt: metadata.capturedAt,
    };
  }
  throw new Error("Action item metadata names no complete origin");
}

export const actionItemSchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<"action-item">;
    metadata: typeof actionItemStoredMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal("action-item"),
  metadata: actionItemStoredMetadataSchema,
});

export type ActionItemEntity = z.output<typeof actionItemSchema>;
