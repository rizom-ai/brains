import { entityTypeLabel } from "@brains/utils/string-utils";
import {
  defineStudioWorkspace,
  defineEntityCatalog,
  defineAction,
  defineRead,
  workspaceActionOf,
  type ActionDefinition,
  type EntityLifecycleInput,
  type OperatorCaller,
  type ReadDefinition,
  type OperatorViewBlock,
} from "@brains/sdk/services";
import { permissionToVisibilityScope } from "@brains/sdk/internal/interface-runtime";
import type {
  ContentVisibility,
  ToolContext,
  ServiceStudio,
} from "@brains/sdk/internal/service-runtime";
import { SdkError } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { ProviderRegistry } from "../provider-registry";
import type { QueueManager } from "../queue-manager";
import type { RetryTracker } from "../retry-tracker";
import type { PublicationQueueService } from "../publication-queue-service";
import type { PublishEntityExecutor } from "../publish-executor";
import {
  getPublicationPipelineSnapshot,
  type PublicationPipelineSnapshot,
  hasPublicationStatus,
  publicationAccessMessage,
  publicationPipelineSnapshotSchema,
} from "../pipeline-snapshot";
import type { PipelineContext } from "./pipeline-context";

type PublishingTargetSchema = z.ZodObject<{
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
type StudioPublishingTarget = z.output<typeof reviewedTargetSchema>;

const reorderInputSchema: ReturnType<
  typeof publishingTargetSchema.extend<{ position: z.ZodNumber }>
> = publishingTargetSchema.extend({
  position: z.number().int().positive(),
});
type SuccessSchema = z.ZodObject<{ success: z.ZodLiteral<true> }>;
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

/**
 * A publishable entry's way out. Studio draws it on the entry, and the shell
 * refuses a step its status does not allow before the action runs, for
 * Studio and the agent alike.
 */
const PUBLICATION_LIFECYCLE: EntityLifecycleInput = {
  initial: "draft",
  states: [
    { id: "draft", label: "Draft" },
    { id: "queued", label: "Queued", tone: "warn" },
    { id: "published", label: "Published", tone: "good" },
    { id: "failed", label: "Failed", tone: "error", aside: true },
  ],
  steps: [
    { action: "queue", label: "Add to queue", from: ["draft"], to: "queued" },
    {
      action: "remove",
      label: "Remove from queue",
      from: ["queued"],
      to: "draft",
    },
    { action: "retry", label: "Retry", from: ["failed"], to: "queued" },
    {
      action: "publish",
      label: "Publish now",
      from: ["draft", "queued", "failed"],
      to: "published",
      primary: true,
    },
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
const scheduleInputSchema: ReturnType<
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

type ListInputSchema = z.ZodObject<{ entityType: z.ZodOptional<z.ZodString> }>;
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
    "Read the publishing pipeline for the types the caller may publish: drafts, the publish queue in order with any set times, generation under way, failures, and what was published.",
  permission: "trusted",
  input: listInputSchema,
  output: publicationPipelineSnapshotSchema,
});

const queueAction = workspaceActionOf(publishingQueue, {
  label: "Add to queue",
});
const removeAction = workspaceActionOf(publishingRemove, {
  label: "Remove from queue",
});
const retryAction = workspaceActionOf(publishingRetry, {
  label: "Retry publication",
});
const reorderAction = workspaceActionOf(publishingReorder, {
  label: "Reorder",
});
const scheduleAction = workspaceActionOf(publishingSchedule, {
  label: "Schedule",
});
const unscheduleAction = workspaceActionOf(publishingUnschedule, {
  label: "Publish in turn",
});
const publishAction = workspaceActionOf(publishingPublish, {
  label: "Publish now",
});

const publishableEntities = defineEntityCatalog({
  id: "publishable-entities",
  label: "Publishable entities",
});

export interface RegisterStudioWorkspaceDeps {
  providerRegistry: ProviderRegistry;
  queueManager: QueueManager;
  publicationQueueService: PublicationQueueService;
  retryTracker: RetryTracker;
  publishExecutor: PublishEntityExecutor;
}

function toToolContext(caller: OperatorCaller): ToolContext {
  return {
    interfaceType: caller.conversation?.interfaceType ?? "studio",
    actor: caller.ref,
    userPermissionLevel: caller.permission,
  };
}

function getWorkspaceEntityTypes(
  context: PipelineContext,
  providerRegistry: ProviderRegistry,
  caller: OperatorCaller,
): string[] {
  const toolContext = toToolContext(caller);
  return providerRegistry.getRegisteredTypes().filter((entityType) => {
    const workspaceActions: Array<"update" | "publish"> = ["update", "publish"];
    for (const action of workspaceActions) {
      try {
        context.permissions.assertEntityActionAllowed(
          entityType,
          action,
          toolContext,
        );
        return true;
      } catch {
        // Try the other workspace capability.
      }
    }
    return false;
  });
}

async function requirePublicationEntity(
  context: PipelineContext,
  deps: RegisterStudioWorkspaceDeps,
  input: StudioPublishingTarget,
  caller: OperatorCaller,
): Promise<{
  metadata: Record<string, unknown>;
  visibility: ContentVisibility;
}> {
  // A refusal reaches the operator by its code and public message.
  if (!deps.providerRegistry.has(input.entityType)) {
    throw new SdkError("not_found", {
      publicMessage: `No publish provider registered for ${input.entityType}`,
    });
  }
  const entity = await context.entityService.getEntity({
    entityType: input.entityType,
    id: input.entityId,
    visibilityScope: permissionToVisibilityScope(caller.permission),
  });
  if (!entity) {
    throw new SdkError("not_found", {
      publicMessage: `Entity not found: ${input.entityType}:${input.entityId}`,
    });
  }
  return entity;
}

function requirePublic(visibility: ContentVisibility): void {
  if (visibility !== "public")
    throw new SdkError("conflict", {
      publicMessage: publicationAccessMessage(visibility),
    });
}

/**
 * Publish an entry at a chosen time, queuing a draft first; without a time
 * it goes back to publishing in its turn.
 */
async function scheduleEntry(
  context: PipelineContext,
  deps: RegisterStudioWorkspaceDeps,
  input: StudioPublishingTarget & { at?: string | undefined },
  caller: OperatorCaller,
): Promise<{ success: true }> {
  const entity = await requirePublicationEntity(context, deps, input, caller);
  const toolContext = toToolContext(caller);
  context.permissions.assertEntityActionAllowed(
    input.entityType,
    "publish",
    toolContext,
  );
  requirePublic(entity.visibility);
  const status = entity.metadata["status"];
  if (status !== "queued" && !(input.at && status === "draft"))
    throw new SdkError("conflict", {
      publicMessage: "Only drafts and queued entries can be scheduled",
    });
  if (input.at !== undefined && Date.parse(input.at) <= Date.now())
    throw new SdkError("invalid_input", {
      publicMessage: "Pick a time still to come",
    });
  await deps.publicationQueueService.schedule(
    input.entityType,
    input.entityId,
    input.at,
    { ...toolContext, authorization: "user" },
  );
  return { success: true };
}

async function mutateQueue(
  context: PipelineContext,
  deps: RegisterStudioWorkspaceDeps,
  action: "queue" | "remove" | "retry" | "reorder",
  input: StudioPublishingTarget & { position?: number | undefined },
  caller: OperatorCaller,
): Promise<{ success: true }> {
  const entity = await requirePublicationEntity(context, deps, input, caller);
  const toolContext = toToolContext(caller);
  const permissionAction =
    action === "queue" || action === "retry" ? "publish" : "update";
  context.permissions.assertEntityActionAllowed(
    input.entityType,
    permissionAction,
    toolContext,
  );
  // The shell has already held queue, remove and retry to the lifecycle.
  if (action === "queue" || action === "retry") {
    requirePublic(entity.visibility);
    await deps.publicationQueueService.enqueue(
      input.entityType,
      input.entityId,
      { ...toolContext, authorization: "user" },
      input.expectedContentHash,
    );
    return { success: true };
  }
  if (action === "remove") {
    await deps.publicationQueueService.remove(input.entityType, input.entityId);
    return { success: true };
  }
  if (entity.metadata["status"] !== "queued" || input.position === undefined) {
    throw new Error("Only queued entities can be reordered");
  }
  await deps.publicationQueueService.reorder(
    input.entityType,
    input.entityId,
    await toAbsoluteQueuePosition(
      context,
      deps.queueManager,
      input.entityType,
      caller,
      input.position,
    ),
  );
  return { success: true };
}

async function preparePublish(
  context: PipelineContext,
  deps: RegisterStudioWorkspaceDeps,
  input: StudioPublishingTarget,
  caller: OperatorCaller,
): Promise<{ summary: string; revision: string }> {
  const entity = await requirePublicationEntity(context, deps, input, caller);
  context.permissions.assertEntityActionAllowed(
    input.entityType,
    "publish",
    toToolContext(caller),
  );
  requirePublic(entity.visibility);
  const candidate = await deps.publishExecutor.resolveCandidate({
    entityType: input.entityType,
    id: input.entityId,
    expectedContentHash: input.expectedContentHash,
  });
  if ("error" in candidate) {
    throw new SdkError("conflict", { publicMessage: candidate.error });
  }
  const label =
    typeof candidate.entity.metadata["title"] === "string"
      ? candidate.entity.metadata["title"]
      : candidate.entity.id;
  const destination = deps.providerRegistry.get(input.entityType).name;
  return {
    summary:
      destination === "internal"
        ? `Mark "${label}" as published in this Brain? If you have a website, check Site to see when the change goes live.`
        : `Publish "${label}" publicly via ${destinationLabel(destination)} now?`,
    revision: candidate.entity.contentHash,
  };
}

async function publishNow(
  context: PipelineContext,
  deps: RegisterStudioWorkspaceDeps,
  input: StudioPublishingTarget,
  caller: OperatorCaller,
): Promise<PublishResult> {
  const { revision } = await preparePublish(context, deps, input, caller);
  const result = await deps.publishExecutor.publish({
    entityType: input.entityType,
    id: input.entityId,
    expectedContentHash: revision,
  });
  if ("error" in result) return { success: false, error: result.error };
  await deps.publicationQueueService.complete(input.entityType, input.entityId);
  deps.retryTracker.clearRetries(input.entityId);
  return {
    success: true,
    message: `Published ${input.entityType}:${result.entity.id}`,
    data: {
      entityType: input.entityType,
      entityId: result.entity.id,
      platformId: result.result.id,
      ...(result.result.url ? { url: result.result.url } : {}),
    },
  };
}

interface PublishingTargetLink {
  readonly catalog: typeof publishableEntities;
  readonly entityType: string;
  readonly id: string;
}

function destinationLabel(destination: string): string {
  return destination === "internal" ? "This Brain" : destination;
}

function targetLink(
  entityType: string,
  entityId: string,
): PublishingTargetLink {
  return { catalog: publishableEntities, entityType, id: entityId };
}

const publishingWorkspace = defineStudioWorkspace({
  id: "publishing",
  label: "Publishing",
  priority: 40,
  permission: "trusted",
  section: "publish",
  entityCatalog: publishableEntities,
  lifecycle: PUBLICATION_LIFECYCLE,
  // The agent reads and works Publishing through content-pipeline_list and _act.
  agent: false,
  data: publicationPipelineSnapshotSchema,
  actions: [
    queueAction,
    removeAction,
    retryAction,
    reorderAction,
    publishAction,
    scheduleAction,
    unscheduleAction,
  ],
  view: ({ data }) => {
    const typeLabel = (entityType: string): string =>
      data.typeLabels[entityType] ?? entityTypeLabel(entityType);
    type PublishingAction =
      | typeof queueAction
      | typeof scheduleAction
      | typeof unscheduleAction
      | typeof removeAction
      | typeof retryAction
      | typeof reorderAction
      | typeof publishAction;
    type PublishingBlock = OperatorViewBlock<PublishingAction>;
    const target = (item: {
      entityType: string;
      entityId: string;
    }): { entityType: string; entityId: string } => ({
      entityType: item.entityType,
      entityId: item.entityId,
    });
    // Picking a time: a moment in the browser's own time, sent as an instant.
    const scheduleItem = (
      item: { entityType: string; entityId: string },
      label: string,
    ): {
      action: typeof scheduleAction;
      label: string;
      input: { entityType: string; entityId: string };
      form: {
        submitLabel: string;
        fields: { at: { label: string; control: "datetime"; hint: string } };
      };
    } => ({
      action: scheduleAction,
      label,
      input: target(item),
      form: {
        submitLabel: "Schedule",
        fields: {
          at: {
            label: "Publish at (local time)",
            control: "datetime",
            hint: "Choose a time to schedule. The next queue run could be immediate.",
          },
        },
      },
    });
    const inTurn = data.queue.filter((item) => !item.scheduledFor);
    const scheduled = data.queue
      .filter((item) => item.scheduledFor)
      .sort((a, b) =>
        (a.scheduledFor ?? "").localeCompare(b.scheduledFor ?? ""),
      );
    const failed: Extract<
      PublishingBlock,
      { type: "matrix" }
    >["cells"][number] = {
      id: "failed",
      label: "Failed",
      tone: data.failures.length > 0 ? "error" : undefined,
      empty: "Nothing failed.",
      items: data.failures.map((failure) => ({
        id: `failure-${failure.entityType}-${failure.entityId}`,
        title: failure.title,
        description: failure.blocked ?? failure.error,
        metadata: [
          typeLabel(failure.entityType),
          `Retries: ${failure.retryCount}`,
        ],
        tone: "error",
        link: targetLink(failure.entityType, failure.entityId),
        actions: failure.blocked
          ? []
          : [
              {
                action: retryAction,
                input: target(failure),
                dropTarget: "queued",
              },
            ],
      })),
    };
    // The matrix stacks on phones. Keep unresolved deliveries above history,
    // but don't put an empty column ahead of drafts.
    const needsRetry = data.failures.length > 0;
    // One board from draft to out the door: a card moves on by its button,
    // or by dragging it to the column its move leads to.
    const board: PublishingBlock = {
      type: "matrix",
      id: "publishing-board",
      columns: 4,
      cells: [
        ...(needsRetry ? [failed] : []),
        {
          id: "drafts",
          label: "Drafts",
          empty: "No drafts.",
          items: data.drafts.map((draft) => {
            const reason = [
              draft.blocked,
              draft.missing.length
                ? `Needs ${joinedWords(draft.missing)}`
                : undefined,
            ]
              .filter(Boolean)
              .join(" ");
            return {
              id: `draft-${draft.entityType}-${draft.entityId}`,
              title: draft.title,
              ...(reason
                ? { description: reason }
                : { actionsLabel: "Schedule or queue" }),
              metadata: [
                typeLabel(draft.entityType),
                destinationLabel(draft.destination),
              ],
              link: targetLink(draft.entityType, draft.entityId),
              actions: reason
                ? []
                : [
                    scheduleItem(draft, "Schedule…"),
                    {
                      action: queueAction,
                      label: "Queue for next run",
                      input: target(draft),
                      dropTarget: "queued",
                    },
                  ],
            };
          }),
        },
        {
          id: "queued",
          label: "Queued",
          empty: "Nothing is queued.",
          items: inTurn.map((item) => {
            const destination = inTurn.filter(
              (candidate) => candidate.entityType === item.entityType,
            );
            const position = destination.indexOf(item) + 1;
            return {
              id: `queue-${item.entityType}-${item.position}`,
              title: item.title,
              metadata: [
                typeLabel(item.entityType),
                destinationLabel(item.destination),
                `Position ${position}`,
              ],
              link: targetLink(item.entityType, item.entityId),
              ...(item.blocked && { description: item.blocked }),
              actionsLabel: "Queue options",
              actions: [
                {
                  action: reorderAction,
                  label: "Move up",
                  input: {
                    ...target(item),
                    position: Math.max(1, position - 1),
                  },
                  disabled: position <= 1,
                },
                {
                  action: reorderAction,
                  label: "Move down",
                  input: { ...target(item), position: position + 1 },
                  disabled: position >= destination.length,
                },
                ...(!item.blocked ? [scheduleItem(item, "Schedule…")] : []),
                {
                  action: removeAction,
                  label: "Back to drafts",
                  input: target(item),
                  dropTarget: "drafts",
                },
              ],
            };
          }),
        },
        {
          id: "scheduled",
          label: "Scheduled",
          empty: "Nothing is scheduled.",
          items: scheduled.map((item) => ({
            id: `scheduled-${item.entityType}-${item.entityId}`,
            title: item.title,
            // The instant last, so the reader sees it in their own time.
            metadata: [
              typeLabel(item.entityType),
              destinationLabel(item.destination),
              item.scheduledFor ?? "",
            ],
            link: targetLink(item.entityType, item.entityId),
            ...(item.blocked && { description: item.blocked }),
            actionsLabel: "Schedule options",
            actions: [
              ...(item.blocked
                ? []
                : [
                    scheduleItem(item, "Change time"),
                    {
                      action: unscheduleAction,
                      label: "Queue for next run",
                      input: target(item),
                    },
                  ]),
              {
                action: removeAction,
                label: "Back to drafts",
                input: target(item),
              },
            ],
          })),
        },
        {
          id: "published",
          label: "Published",
          empty: "Nothing published yet.",
          items: data.published.map((entry) => ({
            id: `published-${entry.entityType}-${entry.entityId}`,
            title: entry.title,
            metadata: [
              typeLabel(entry.entityType),
              destinationLabel(entry.destination),
              ...(entry.publishedAt ? [shortDate(entry.publishedAt)] : []),
            ],
            link: targetLink(entry.entityType, entry.entityId),
          })),
        },
        ...(needsRetry ? [] : [failed]),
      ],
    };
    const preparing: PublishingBlock[] =
      data.generating.length > 0
        ? [
            {
              type: "card",
              id: "publishing-preparing",
              presentation: "disclosure",
              label:
                data.generating.length === 1
                  ? "One entry is being prepared"
                  : `${data.generating.length} entries are being prepared`,
              blocks: [
                {
                  type: "list",
                  id: "generating",
                  empty: "Nothing is being prepared.",
                  items: data.generating.map((job, index) => {
                    const [entityType, ...entityId] = job.target.split("/");
                    return {
                      id: `generating-${index + 1}`,
                      title: job.label,
                      metadata: [job.target, job.status],
                      ...(entityType && entityId.length > 0
                        ? { link: targetLink(entityType, entityId.join("/")) }
                        : {}),
                    };
                  }),
                },
              ],
            },
          ]
        : [];
    return {
      kicker: "Publication operations",
      title: "Publishing",
      status: needsRetry
        ? {
            label: `${data.summary.failed} failed · ${data.summary.published} published`,
            tone: "error",
          }
        : { label: `${data.summary.published} published`, tone: "neutral" },
      blocks: [...preparing, board, calendarOf(data, typeLabel)],
    };
  },
});

function signedIn(caller: OperatorCaller | null): OperatorCaller {
  if (!caller)
    throw new SdkError("permission_denied", {
      publicMessage: "Publishing requires authentication",
    });
  return caller;
}

type TargetInput = z.output<PublishingTargetSchema>;

/** What Studio's buttons and the agent's act tool run, one place for both. */
export interface PublishingHandlers {
  list(
    caller: OperatorCaller | null,
    input: z.output<ListInputSchema>,
  ): Promise<PublicationPipelineSnapshot>;
  queue(
    caller: OperatorCaller | null,
    input: StudioPublishingTarget,
  ): Promise<Success>;
  remove(caller: OperatorCaller | null, input: TargetInput): Promise<Success>;
  retry(
    caller: OperatorCaller | null,
    input: StudioPublishingTarget,
  ): Promise<Success>;
  reorder(
    caller: OperatorCaller | null,
    input: z.output<typeof reorderInputSchema>,
  ): Promise<Success>;
  schedule(
    caller: OperatorCaller | null,
    input: z.output<typeof scheduleInputSchema>,
  ): Promise<Success>;
  unschedule(
    caller: OperatorCaller | null,
    input: TargetInput,
  ): Promise<Success>;
  publish(
    caller: OperatorCaller | null,
    input: StudioPublishingTarget,
  ): Promise<PublishResult>;
  preparePublish(
    caller: OperatorCaller | null,
    input: StudioPublishingTarget,
  ): Promise<{ summary: string; revision: string }>;
}
type Success = z.output<SuccessSchema>;

export function createPublishingHandlers(
  context: PipelineContext,
  deps: RegisterStudioWorkspaceDeps,
): PublishingHandlers {
  return {
    list: (caller, input): Promise<PublicationPipelineSnapshot> => {
      const signed = signedIn(caller);
      const types = getWorkspaceEntityTypes(
        context,
        deps.providerRegistry,
        signed,
      );
      return getPublicationPipelineSnapshot(
        context,
        deps.providerRegistry,
        deps.queueManager,
        deps.retryTracker,
        {
          visibilityScope: permissionToVisibilityScope(signed.permission),
          entityTypes: input.entityType
            ? types.filter((type) => type === input.entityType)
            : types,
        },
      );
    },
    queue: (caller, input) =>
      mutateQueue(context, deps, "queue", input, signedIn(caller)),
    remove: (caller, input) =>
      mutateQueue(context, deps, "remove", input, signedIn(caller)),
    retry: (caller, input) =>
      mutateQueue(context, deps, "retry", input, signedIn(caller)),
    reorder: (caller, input) =>
      mutateQueue(context, deps, "reorder", input, signedIn(caller)),
    schedule: (caller, input) =>
      scheduleEntry(context, deps, input, signedIn(caller)),
    unschedule: (caller, input) =>
      scheduleEntry(context, deps, input, signedIn(caller)),
    publish: (caller, input) =>
      publishNow(context, deps, input, signedIn(caller)),
    preparePublish: (caller, input) =>
      preparePublish(context, deps, input, signedIn(caller)),
  };
}

/** Register Publishing when Studio is present; absence is intentionally a no-op. */
export async function registerStudioWorkspace(
  studio: ServiceStudio,
  context: PipelineContext,
  deps: RegisterStudioWorkspaceDeps,
  handlers: PublishingHandlers = createPublishingHandlers(context, deps),
): Promise<string | undefined> {
  if (!studio.isAvailable()) return undefined;
  const registration = studio.source({
    definition: publishingWorkspace,
    bind: (bindingContext) =>
      publishingWorkspace.bind(bindingContext, {
        authorize: ({ caller }) =>
          caller !== null &&
          getWorkspaceEntityTypes(context, deps.providerRegistry, caller)
            .length > 0,
        listEntityTypes: ({ caller }) =>
          caller
            ? getWorkspaceEntityTypes(context, deps.providerRegistry, caller)
            : [],
        load: ({ caller }) => handlers.list(caller, {}),
        actions: [
          queueAction.bind(bindingContext, ({ input, caller }) =>
            handlers.queue(caller, input),
          ),
          removeAction.bind(bindingContext, ({ input, caller }) =>
            handlers.remove(caller, input),
          ),
          retryAction.bind(bindingContext, ({ input, caller }) =>
            handlers.retry(caller, input),
          ),
          reorderAction.bind(bindingContext, ({ input, caller }) =>
            handlers.reorder(caller, input),
          ),
          scheduleAction.bind(bindingContext, ({ input, caller }) =>
            handlers.schedule(caller, input),
          ),
          unscheduleAction.bind(bindingContext, ({ input, caller }) =>
            handlers.unschedule(caller, input),
          ),
          publishAction.bind(
            bindingContext,
            ({ input, caller }) => handlers.publish(caller, input),
            ({ input, caller }) => handlers.preparePublish(caller, input),
          ),
        ],
      }),
  });
  return studio.register(registration);
}

/** Map a caller-visible queue slot back to the provider's absolute slot. */
async function toAbsoluteQueuePosition(
  context: PipelineContext,
  queueManager: QueueManager,
  entityType: string,
  caller: OperatorCaller,
  viewPosition: number,
): Promise<number> {
  const viewEntries = [];
  for (const entry of await queueManager.list(entityType)) {
    if (entry.publishAt) continue; // Scheduled has its own column, not a queue slot.
    const entity = await context.entityService.getEntity({
      entityType,
      id: entry.entityId,
      visibilityScope: permissionToVisibilityScope(caller.permission),
    });
    if (entity && hasPublicationStatus(entity.metadata["status"])) {
      viewEntries.push(entry);
    }
  }
  const clamped = Math.min(Math.max(viewPosition, 1), viewEntries.length);
  return viewEntries[clamped - 1]?.position ?? viewPosition;
}

/** "excerpt and author" */
function joinedWords(words: readonly string[]): string {
  return words.length <= 1
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;
}

/** "10 Jul": when it went out, read the same everywhere. */
function shortDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      });
}

/**
 * What went out and what is set to go, in time order: the scheduled ahead,
 * the published behind, each with its moment in the reader's own time.
 */
function calendarOf(
  data: Pick<PublicationPipelineSnapshot, "queue" | "published">,
  typeLabel: (entityType: string) => string,
): {
  type: "card";
  id: string;
  label: string;
  blocks: [CalendarList];
} {
  return {
    type: "card",
    id: "publishing-calendar-card",
    label: "Calendar",
    blocks: [calendarList(data, typeLabel)],
  };
}

interface CalendarList {
  type: "list";
  id: string;
  presentation: "activity";
  empty: string;
  items: {
    id: string;
    title: string;
    metadata: string[];
    badges: { label: string; tone: "neutral" | "good" }[];
    link: PublishingTargetLink;
  }[];
}

function calendarList(
  data: Pick<PublicationPipelineSnapshot, "queue" | "published">,
  typeLabel: (entityType: string) => string,
): CalendarList {
  const entries = [
    ...data.queue.flatMap((item) =>
      item.scheduledFor
        ? [
            {
              at: item.scheduledFor,
              item,
              state: "Scheduled" as const,
            },
          ]
        : [],
    ),
    ...data.published.flatMap((item) =>
      item.publishedAt
        ? [{ at: item.publishedAt, item, state: "Published" as const }]
        : [],
    ),
  ].sort((a, b) => a.at.localeCompare(b.at));
  return {
    type: "list",
    id: "publishing-calendar",
    presentation: "activity",
    empty: "Nothing is scheduled, and nothing has gone out yet.",
    items: entries.map(({ at, item, state }) => ({
      id: `calendar-${item.entityType}-${item.entityId}`,
      title: item.title,
      // The instant last, so the reader sees it in their own time.
      metadata: [
        typeLabel(item.entityType),
        destinationLabel(item.destination),
        at,
      ],
      badges: [
        { label: state, tone: state === "Published" ? "good" : "neutral" },
      ],
      link: targetLink(item.entityType, item.entityId),
    })),
  };
}
