import type { OperatorCaller } from "@brains/sdk/services";
import { permissionToVisibilityScope } from "@brains/sdk/internal/interface-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type {
  ToolContext,
  ServiceStudio,
} from "@brains/sdk/internal/service-runtime";
import { clipPublicMessage, SdkError } from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import { truncateText } from "@brains/utils/string-utils";
import type { z } from "@brains/utils/zod";
import type { ProviderRegistry } from "../provider-registry";
import type { QueueManager } from "../queue-manager";
import type { RetryTracker } from "../retry-tracker";
import type { PublicationQueueService } from "../publication-queue-service";
import {
  publishFailure,
  type PublishEntityExecutor,
} from "../publish-executor";
import {
  getPublicationPipelineSnapshot,
  type PublicationPipelineSnapshot,
  hasPublicationStatus,
  publicationRefusal,
} from "../pipeline-snapshot";
import type { PipelineContext } from "./pipeline-context";
import type {
  ListInputSchema,
  PublishResult,
  PublishingTargetSchema,
  StudioPublishingTarget,
  SuccessSchema,
  reorderInputSchema,
  scheduleInputSchema,
} from "./publishing-actions";
import {
  destinationLabel,
  emptyQueue,
  publishAction,
  publishingWorkspace,
  queueAction,
  queueQuerySchema,
  removeAction,
  reorderAction,
  retryAction,
  scheduleAction,
  sendAgainAction,
  unscheduleAction,
} from "./publishing-view";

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

function permits(
  context: PipelineContext,
  toolContext: ToolContext,
  entityType: string,
  action: "create" | "update" | "publish",
): boolean {
  try {
    context.permissions.assertEntityActionAllowed(
      entityType,
      action,
      toolContext,
    );
    return true;
  } catch {
    // A refusal or an unavailable permission service must hide this option.
    // The write itself checks permission again and reports a refusal to the caller.
    return false;
  }
}

function getWorkspaceEntityTypes(
  context: PipelineContext,
  providerRegistry: ProviderRegistry,
  caller: OperatorCaller,
): string[] {
  const toolContext = toToolContext(caller);
  return providerRegistry
    .getRegisteredTypes()
    .filter(
      (type) =>
        permits(context, toolContext, type, "update") ||
        permits(context, toolContext, type, "publish"),
    );
}

async function requirePublicationEntity(
  context: PipelineContext,
  deps: RegisterStudioWorkspaceDeps,
  input: StudioPublishingTarget,
  caller: OperatorCaller,
): Promise<BaseEntity> {
  // A refusal reaches the operator by its code and public message.
  if (!deps.providerRegistry.has(input.entityType)) {
    throw new SdkError("not_found", {
      publicMessage: `No publish provider registered for ${input.entityType}`,
    });
  }
  const entity = await context.entityService.getEntityRaw({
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

function requirePublic(entity: Parameters<typeof publicationRefusal>[0]): void {
  const refusal = publicationRefusal(entity);
  if (refusal) throw new SdkError("conflict", { publicMessage: refusal });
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
  requirePublic(entity);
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
    requirePublic(entity);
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
  sendAgain = false,
): Promise<{ summary: string; revision: string }> {
  const entity = await requirePublicationEntity(context, deps, input, caller);
  context.permissions.assertEntityActionAllowed(
    input.entityType,
    "publish",
    toToolContext(caller),
  );
  requirePublic(entity);
  const candidate = await deps.publishExecutor.resolveCandidate({
    entityType: input.entityType,
    id: input.entityId,
    expectedContentHash: input.expectedContentHash,
    sendAgain,
  });
  if ("error" in candidate) {
    throw new SdkError("conflict", { publicMessage: candidate.error });
  }
  const label =
    typeof candidate.entity.metadata["title"] === "string"
      ? candidate.entity.metadata["title"]
      : candidate.entity.id;
  const destination = deps.providerRegistry.get(input.entityType).name;
  if (sendAgain) {
    return {
      // Chat shows no more than the first 200 characters of a question.
      summary: `"${truncateText(label, 60)}" may already have gone out via ${destinationLabel(destination)}. Check there first: if it did, sending it again sends it twice. Send it again?`,
      revision: candidate.entity.contentHash,
    };
  }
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
  sendAgain = false,
): Promise<PublishResult> {
  const { revision } = await preparePublish(
    context,
    deps,
    input,
    caller,
    sendAgain,
  );
  const result = await deps.publishExecutor
    .publish({
      entityType: input.entityType,
      id: input.entityId,
      expectedContentHash: revision,
      sendAgain,
    })
    .catch((error: unknown) => {
      context.logger.error("A publish from Studio failed", {
        ...input,
        error: getErrorMessage(error),
      });
      throw new SdkError("conflict", {
        publicMessage: clipPublicMessage(publishFailure(error)),
        cause: error,
      });
    });
  if ("error" in result) return { success: false, error: result.error };
  await deps.publicationQueueService.complete(input.entityType, input.entityId);
  deps.retryTracker.clearRetries(input.entityId);
  return {
    success: true,
    message: result.alreadySent
      ? `${input.entityType}:${result.entity.id} had already gone out. Nothing was sent again.`
      : `Published ${input.entityType}:${result.entity.id}`,
    data: {
      entityType: input.entityType,
      entityId: result.entity.id,
      platformId: result.result.id,
      ...(result.result.url ? { url: result.result.url } : {}),
    },
  };
}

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
  sendAgain(
    caller: OperatorCaller | null,
    input: StudioPublishingTarget,
  ): Promise<PublishResult>;
  prepareSendAgain(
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
    sendAgain: (caller, input) =>
      publishNow(context, deps, input, signedIn(caller), true),
    prepareSendAgain: (caller, input) =>
      preparePublish(context, deps, input, signedIn(caller), true),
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
        load: async ({ caller, query }) => {
          const data = await handlers.list(caller, {});
          const page = { ...data, ...query.get(queueQuerySchema) };
          if (page.view || !emptyQueue(data)) return page;
          const types = data.publishableEntityTypes;
          const toolContext = toToolContext(signedIn(caller));
          // Someone who can review deliveries may not be able to write a draft.
          const canCreate = (type: string): boolean =>
            permits(context, toolContext, type, "create");
          const draftType =
            types.includes("post") && canCreate("post")
              ? "post"
              : types.find(canCreate);
          return { ...page, draftType };
        },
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
          sendAgainAction.bind(
            bindingContext,
            ({ input, caller }) => handlers.sendAgain(caller, input),
            ({ input, caller }) => handlers.prepareSendAgain(caller, input),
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
    const entity = await context.entityService.getEntityRaw({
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
