import { parseConversationMessageMetadata } from "@brains/conversation-service";
import { canWriteGroups, sameGroups } from "@brains/contracts";
import type {
  BaseEntity,
  CreateExecutionContext,
  CreateInput,
  EntityMutationEventContext,
} from "@brains/entity-service";
import {
  actingPermissionLevel,
  type Tool,
  type ToolContext,
  type ToolResponse,
} from "@brains/mcp-service";
import { getErrorMessage } from "@brains/utils/error";
import type { z } from "@brains/utils/zod";
import { entityActionRefusal } from "./entity-action-policy";
import type { SystemServices } from "./types";
import { isRecord } from "@brains/utils/is-record";
import { permissionToVisibilityScope } from "@brains/entity-service";
import { PermissionService } from "@brains/templates";

const PLUGIN_ID = "system";

/** A guard's outcome: the value it let through, or the response refusing it. */
export type Guarded<T> =
  { kind: "error"; result: ToolResponse } | { kind: "ok"; value: T };

/**
 * The answer to a lookup that found nothing. Someone who may see more than
 * the shared place they ask from is offered to do it in private, in the same
 * words whether or not there is anything to find there.
 */
export function notFoundHere(error: string, context: ToolContext): string {
  const shown = context.userPermissionLevel ?? "public";
  return PermissionService.hasPermission(shown, actingPermissionLevel(context))
    ? error
    : `${error}. Only what everyone in this conversation may see was looked at. Say so, and offer to do it privately instead.`;
}

/**
 * Why this caller may not leave a record kept for the groups `next` names,
 * or nothing. Naming one opens the record to its members, so only an Admin
 * changes them; and a public record is kept for no group.
 */
export function groupsRefusal(
  acting: Parameters<typeof canWriteGroups>[0],
  stored: readonly string[] | undefined,
  next: Pick<BaseEntity, "visibility" | "groups">,
): string | undefined {
  if (!canWriteGroups(acting, stored, next.groups))
    return "Only an Admin changes the groups a record is kept for.";
  return next.visibility === "public" &&
    next.groups?.length &&
    !sameGroups(stored, next.groups)
    ? "A public record is not kept for groups. Set visibility to restricted, or remove the groups."
    : undefined;
}

/** A guard's refusal, as the tool response it returns. */
export function guardRefusal(result: ToolResponse): {
  kind: "error";
  result: ToolResponse;
} {
  return { kind: "error", result };
}

/** A guard's refusal with this error, and the code a caller can match on. */
export function guardError(
  error: string,
  code?: string,
): { kind: "error"; result: ToolResponse } {
  return guardRefusal({
    success: false,
    error,
    ...(code !== undefined && { code }),
  });
}

/**
 * Like createTool but allows ToolResponse (incl. confirmations) as return type.
 * Used for system tools that need confirmation flows.
 */
export function createSystemTool<TSchema extends z.ZodObject<z.ZodRawShape>>(
  name: string,
  description: string,
  inputSchema: TSchema,
  handler: (
    input: z.output<TSchema>,
    context: ToolContext,
  ) => Promise<ToolResponse>,
  options: {
    localDescription?: string;
    visibility?: Tool["visibility"];
    sideEffects?: Tool["sideEffects"];
    changesByItself?: Tool["changesByItself"];
    keepsToPlace?: true;
    agentTool?: Tool["agentTool"];
    outputSchema: NonNullable<Tool["outputSchema"]>;
  },
): Tool {
  const {
    visibility = "admin",
    sideEffects,
    changesByItself,
    keepsToPlace,
    agentTool,
  } = options;
  return {
    name: `${PLUGIN_ID}_${name}`,
    description,
    ...(options.localDescription && {
      localDescription: options.localDescription,
    }),
    inputSchema: inputSchema.shape,
    outputSchema: options.outputSchema,
    handler: async (input, context): Promise<ToolResponse> => {
      const parseResult = inputSchema.safeParse(input);
      if (!parseResult.success) {
        return {
          success: false,
          error: `Invalid input: ${parseResult.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ")}`,
        };
      }
      try {
        return await handler(parseResult.data, context);
      } catch (error) {
        return { success: false, error: getErrorMessage(error) };
      }
    },
    visibility,
    ...(sideEffects ? { sideEffects } : {}),
    ...(changesByItself && { changesByItself }),
    ...(keepsToPlace && { keepsToPlace }),
    ...(agentTool !== undefined && { agentTool }),
  };
}

export {
  createConfirmationGate,
  type ConfirmationGate,
} from "@brains/mcp-service";

/** The caller context a plugin's create check, interceptor or upload saver sees. */
export function createExecutionContextFrom(
  toolContext: ToolContext,
): CreateExecutionContext {
  return {
    interfaceType: toolContext.interfaceType,
    actor: toolContext.actor,
    userPermissionLevel: toolContext.userPermissionLevel ?? "public",
    ...(toolContext.actorPermissionLevel && {
      actorPermissionLevel: toolContext.actorPermissionLevel,
    }),
    ...(toolContext.conversationId && {
      conversationId: toolContext.conversationId,
    }),
    ...(toolContext.channelId && { channelId: toolContext.channelId }),
    ...(toolContext.channelName && { channelName: toolContext.channelName }),
    ...(toolContext.readers && { readers: toolContext.readers }),
  };
}

export type CreateInterceptorOutcome =
  | { kind: "handled"; result: ToolResponse }
  | { kind: "error"; result: ToolResponse }
  | { kind: "continue"; createInput: CreateInput };

/**
 * Run a plugin create interceptor (shared by system_create and
 * system_generate). Returns the terminal response when the interceptor
 * handles the create itself, an error when the transformed input fails
 * policy validation, or the possibly-transformed input for persistence.
 */
export async function runCreateInterceptor(
  services: SystemServices,
  interceptor: NonNullable<
    ReturnType<SystemServices["entityRegistry"]["getCreateInterceptor"]>
  >,
  createInput: CreateInput,
  toolContext: ToolContext,
): Promise<CreateInterceptorOutcome> {
  const interception = await interceptor(
    createInput,
    createExecutionContextFrom(toolContext),
  );
  if (interception.kind === "handled") {
    return { kind: "handled", result: interception.result };
  }

  const transformedInput = interception.input;
  if (transformedInput.visibility !== createInput.visibility) {
    return {
      kind: "error",
      result: {
        success: false,
        error:
          "Create interceptor changed or dropped the requested entity visibility.",
      },
    };
  }
  const transformedPolicyError = await entityActionRefusal(
    services,
    transformedInput.entityType,
    "create",
    toolContext,
  );
  if (transformedPolicyError) {
    return { kind: "error", result: transformedPolicyError };
  }

  return { kind: "continue", createInput: transformedInput };
}

/**
 * The refusal of an operation on an entity type that no plugin has
 * registered, or undefined when the type is registered.
 *
 * Without this guard the create tool confirms and (for `prompt` creates) runs a
 * full generation pass before `EntityRegistry.getAdapter` finally throws
 * "No adapter registered for entity type", leaking that internal string to the
 * operator. Validating up front turns a late, cryptic failure into a clean
 * early rejection, and listing the available types lets the model recover by
 * choosing a type that actually exists in this brain.
 */
export function entityTypeRefusal(
  services: {
    entityRegistry: { hasEntityType(type: string): boolean };
    entityService: { getEntityTypes(): string[] };
  },
  entityType: string,
): ToolResponse | undefined {
  if (services.entityRegistry.hasEntityType(entityType)) return undefined;
  const available = services.entityService.getEntityTypes();
  return {
    success: false,
    error: `Entity type "${entityType}" is not available in this brain. Available types: ${available.join(", ")}.`,
  };
}

/**
 * What a tool's write tells the entity service of the call it is made for:
 * who asked and through which interface, always, and the conversation, run
 * and tool call when there is one. The record is kept as made by that actor.
 */
export function buildEntityMutationEventContext(
  context: ToolContext,
): EntityMutationEventContext {
  return {
    actor: context.actor,
    interfaceType: context.interfaceType,
    ...(context.conversationId
      ? { conversationId: context.conversationId }
      : {}),
    ...(context.channelId ? { channelId: context.channelId } : {}),
    ...(context.runId ? { runId: context.runId } : {}),
    ...(context.playbookStep ? { playbookStep: context.playbookStep } : {}),
    ...(context.toolCallId ? { toolCallId: context.toolCallId } : {}),
    ...(context.userPermissionLevel
      ? { userPermissionLevel: context.userPermissionLevel }
      : {}),
  };
}

export function sanitizeEntity<T extends BaseEntity>(
  entity: T,
  registry: SystemServices["entityRegistry"],
): T {
  if (registry.getEntityTypeConfig(entity.entityType).binaryStorage) {
    return {
      ...entity,
      content: `[binary ${entity.entityType} data — use metadata for ${entity.entityType} info]`,
    };
  }
  return entity;
}

export function normalizeOptionalString(
  value: string | undefined,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

const ENTITY_TYPE_DISPLAY_NAMES: Record<string, string> = {
  base: "note",
};

export function humanizeEntityType(entityType: string): string {
  return (
    ENTITY_TYPE_DISPLAY_NAMES[entityType] ?? entityType.replaceAll("-", " ")
  );
}

export function getEntityDisplayLabel(entity: BaseEntity): string {
  const candidates = [
    entity.metadata["title"],
    entity.metadata["name"],
    entity.metadata["subject"],
    entity.metadata["slug"],
  ];
  const label = candidates.find(
    (value): value is string =>
      typeof value === "string" && value.trim().length > 0,
  );
  return label ?? entity.id;
}

interface FrontmatterShapeSchema {
  shape: Record<string, unknown>;
}

export function hasStructuredFrontmatter(
  schema: FrontmatterShapeSchema | undefined,
): boolean {
  return !!schema && Object.keys(schema.shape).length > 0;
}

/**
 * True when the upload ref appears as an attachment on a message in this
 * conversation. Shared upload-access gate for system_create and
 * system_create upload sources: a caller must not reference an upload outside the
 * conversation it belongs to.
 */
export async function isUploadRefInConversation(
  services: SystemServices,
  input: { kind: string; id: string },
  conversationId: string | undefined,
): Promise<boolean> {
  if (!conversationId) return false;
  const messages = await services.conversationService.getMessages(
    conversationId,
    { limit: 100 },
  );
  for (const message of messages) {
    const metadata = parseConversationMessageMetadata(message.metadata);
    const attachments = metadata?.["attachments"];
    if (!Array.isArray(attachments)) continue;
    for (const attachment of attachments) {
      if (!isRecord(attachment)) continue;
      const source = attachment["source"];
      if (!isRecord(source)) continue;
      if (source["kind"] === input.kind && source["id"] === input.id) {
        return true;
      }
    }
  }
  return false;
}

/** An entity a create replaces: the placeholder an earlier attempt left failed. */
export interface FailedCreateTarget {
  entityType: string;
  id: string;
  /** The store's proof that it is empty and untouched, checked again as it goes. */
  proof: string;
}

/**
 * Check the id a create or generation will take. An existing entity there is
 * refused: the caller wants system_update, or `replace` for a new copy. So
 * is one marked failed that holds what somebody wrote, as a post whose
 * publication failed does. Only an empty placeholder the store proves to be
 * the brain's own is an attempt to retry: for a caller who may delete it (an
 * Admin the delete policy allows), it is returned to be replaced, so the
 * retry is saved under the same id.
 */
export async function resolveCreateTarget(
  services: SystemServices,
  target: {
    entityType: string;
    candidateId: string | undefined;
    replace: boolean;
    /** How the refusal names the `replace` opt-in. */
    copyHint: string;
  },
  toolContext: ToolContext,
): Promise<Guarded<FailedCreateTarget | undefined>> {
  if (target.replace || !target.candidateId) {
    return { kind: "ok", value: undefined };
  }
  const request = {
    entityType: target.entityType,
    id: target.candidateId,
    visibilityScope: permissionToVisibilityScope(
      toolContext.userPermissionLevel,
    ),
  };
  const existing = await services.entityService.getEntity(request);
  if (!existing) return { kind: "ok", value: undefined };
  // Replacing deletes, so it takes the authority system_delete takes.
  const proof =
    actingPermissionLevel(toolContext) === "admin" &&
    !(await entityActionRefusal(
      services,
      target.entityType,
      "delete",
      toolContext,
    ))
      ? await services.entityService.replaceableFailure(request)
      : null;
  if (proof !== null) {
    const { entityType, id } = existing;
    return { kind: "ok", value: { entityType, id, proof } };
  }
  return guardError(
    `A ${target.entityType} already exists for "${target.candidateId}". To change it, use system_update on that ${target.entityType} in this turn, without asking first; pass replace:true to ${target.copyHint}.`,
  );
}

/** The answer when a failed entry is no longer what was reviewed or proven. */
export const failedEntryChanged: ToolResponse = {
  success: false,
  error: "The failed entry changed or is in use. Check it again.",
};

/** The confirmation line naming the failed placeholder a create replaces. */
export function replacesFailedLine(target: FailedCreateTarget): string {
  return `Replaces: failed ${target.entityType} "${target.id}"`;
}

/**
 * Remove the failed placeholder a confirmed create replaces, as long as the
 * store still proves it empty and untouched.
 */
export async function removeFailedTarget(
  services: SystemServices,
  { entityType, id, proof }: FailedCreateTarget,
): Promise<ToolResponse | undefined> {
  try {
    const removed = await services.entityService.deleteEntity({
      entityType,
      id,
      options: { replacedStub: proof },
    });
    return removed ? undefined : failedEntryChanged;
  } catch (error) {
    return {
      success: false,
      error: getErrorMessage(error, "Failed to replace the failed entity"),
    };
  }
}
