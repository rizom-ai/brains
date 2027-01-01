import {
  canWriteVisibility,
  permissionToVisibilityScope,
  makesPublic,
  startingVisibilityFrom,
  type CreateInput,
} from "@brains/entity-service";
import {
  actingPermissionLevel,
  type ConfirmationGate,
  type ToolContext,
  type ToolResponse,
} from "@brains/mcp-service";
import type { z } from "@brains/utils/zod";
import { entityActionRefusal } from "./entity-action-policy";
import {
  consentMissing,
  withConsentAsked,
  writeAgreed,
  type PeerContentConsent,
  type PeerContentInput,
} from "./peer-content-consent";
import type { createInputSchema } from "./schemas";
import type { SystemServices } from "./types";
import {
  buildEntityMutationEventContext,
  entityTypeRefusal,
  failedEntryChanged,
  guardError,
  guardRefusal,
  removeFailedTarget,
  replacesFailedLine,
  runCreateInterceptor,
  type FailedCreateTarget,
  type Guarded,
} from "./tool-helpers";

/**
 * The steps system_create and system_generate share: admit the entity type,
 * then ask the user to confirm, or run the confirmed create through the
 * type's interceptor.
 */

/** An existing entity a create or generation names by its type and id. */
export type EntityRef = Omit<
  Extract<z.output<typeof createInputSchema>["source"], { kind: "entity" }>,
  "kind"
>;

/** The plugin hook that handles or transforms a type's creates, if any. */
export type CreateInterceptor = ReturnType<
  SystemServices["entityRegistry"]["getCreateInterceptor"]
>;

/**
 * Admit a create of an entity type: the type is registered and the caller
 * may create it. Admitted, it carries the type's interceptor.
 */
export async function admitCreate(
  services: SystemServices,
  entityType: string,
  toolContext: ToolContext,
): Promise<Guarded<{ interceptor: CreateInterceptor }>> {
  const unregistered = entityTypeRefusal(services, entityType);
  if (unregistered) return guardRefusal(unregistered);
  const disallowed = await entityActionRefusal(
    services,
    entityType,
    "create",
    toolContext,
  );
  if (disallowed) return guardRefusal(disallowed);
  return {
    kind: "ok",
    value: {
      interceptor: services.entityRegistry.getCreateInterceptor(entityType),
    },
  };
}

/**
 * A create at a level its caller may put it on. A level nobody named is the
 * one the type starts at. Public takes the right to publish the type: asked
 * for without it, it is refused; one nobody named is shared instead.
 */
export async function atAllowedVisibility(
  services: SystemServices,
  createInput: CreateInput,
  context: ToolContext,
): Promise<Guarded<CreateInput>> {
  const { entityType } = createInput;
  const level = actingPermissionLevel(context);
  if (
    !makesPublic(entityType, undefined, createInput, services.entityRegistry)
  ) {
    const visibility =
      createInput.visibility ??
      startingVisibilityFrom(level, entityType, services.entityRegistry);
    return {
      kind: "ok",
      value:
        visibility === "public" ? createInput : { ...createInput, visibility },
    };
  }
  const refusal = await entityActionRefusal(
    services,
    entityType,
    "publish",
    context,
    true,
  );
  if (!refusal) return { kind: "ok", value: createInput };
  return createInput.visibility === undefined &&
    canWriteVisibility(level, "shared")
    ? { kind: "ok", value: { ...createInput, visibility: "shared" } }
    : guardError(refusal.error);
}

/** The confirmation a create asks for, and the args its approval replays. */
export interface CreateConfirmationRequest {
  toolName: string;
  summary: string;
  /** What the confirmed call reports it did. */
  completionSummary?: string;
  preview: string;
  /** The call to replay, without `confirmed` and its token. */
  args: Record<string, unknown>;
}

/**
 * An unconfirmed call returns the confirmation request, naming the failed
 * placeholder the create replaces; a confirmed call whose approval is intact
 * runs.
 */
export async function confirmOrRun(params: {
  gate: ConfirmationGate;
  input: PeerContentInput & { confirmationToken?: string | undefined };
  /** What the person is told of the words it is written from. */
  consent: PeerContentConsent;
  replacesFailed: FailedCreateTarget | undefined;
  confirmation: () => CreateConfirmationRequest;
  run: () => Promise<ToolResponse>;
}): Promise<ToolResponse> {
  const { gate, input, replacesFailed, consent } = params;
  if (input.confirmed) {
    const gateError = gate.validateConfirmed(input.confirmationToken, input);
    if (gateError) return gateError;
  }
  const missing = consentMissing(consent, input);
  if (missing) return missing;
  if (input.confirmed) return writeAgreed(params.run);
  const { toolName, summary, completionSummary, preview, args } =
    withConsentAsked(consent, input, params.confirmation());
  return {
    needsConfirmation: true,
    toolName,
    summary,
    ...(completionSummary !== undefined && { completionSummary }),
    preview: replacesFailed
      ? `${preview}\n${replacesFailedLine(replacesFailed)}`
      : preview,
    args: gate.buildArgs((confirmationToken) => ({
      ...args,
      confirmed: true,
      confirmationToken,
    })),
  };
}

/**
 * Run a confirmed create: remove the failed placeholder it replaces, let the
 * type's interceptor handle or transform it, then persist what is left.
 */
export async function runCreate(
  services: SystemServices,
  toolContext: ToolContext,
  run: {
    createInput: CreateInput;
    interceptor: CreateInterceptor;
    replacesFailed: FailedCreateTarget | undefined;
    persist(createInput: CreateInput): Promise<ToolResponse>;
  },
): Promise<ToolResponse> {
  const target = run.replacesFailed;
  const expected = toolContext.reviewedFailure;
  if (
    expected &&
    (target?.entityType !== expected.entityType || target.id !== expected.id)
  )
    return {
      success: false,
      error: "The reviewed failure is no longer the target.",
    };
  if (target && (expected || toolContext.interfaceType === "studio")) {
    // Studio retry must not turn a failed delivery or a concurrent edit into
    // a delete. Require the same untouched failure as an explicit cleanup.
    const { entityType, id } = target;
    const eventContext = buildEntityMutationEventContext(toolContext);
    const review = await services.entityService.reviewArtifact(
      {
        entityType,
        id,
        visibilityScope: permissionToVisibilityScope(
          toolContext.userPermissionLevel,
        ),
      },
      async (mentioned) =>
        (await services.conversationService.mentionsArtifact?.(mentioned)) ??
        true,
    );
    if (
      review?.kind !== "failed" ||
      (expected && expected.proof !== review.proof) ||
      !(await services.entityService.deleteEntity({
        entityType,
        id,
        options: {
          reviewedStub: review.proof,
          ...(eventContext && { eventContext }),
        },
      }))
    )
      return failedEntryChanged;
  } else if (target) {
    const replaceError = await removeFailedTarget(services, target);
    if (replaceError) return replaceError;
  }
  if (!run.interceptor) return run.persist(run.createInput);
  const outcome = await runCreateInterceptor(
    services,
    run.interceptor,
    run.createInput,
    toolContext,
  );
  if (outcome.kind !== "continue") return outcome.result;
  return run.persist(outcome.createInput);
}
