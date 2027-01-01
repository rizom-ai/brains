import type { StudioWorkspaceActor } from "@brains/sdk/internal/service-runtime";
import { jsonResponse } from "./editor-response";
import {
  canWriteVisibility,
  makesPublic,
  makingPublicRefusal,
  startingVisibilityFrom,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import type {
  StudioRequestAccess,
  StudioTypeCapabilities,
  EditorRouteOptions,
} from "./editor-contracts";
import { memberGroupNames, ownView } from "./group-notes";
import type { StudioContext } from "./studio-context";

export function toStudioWorkspaceActor(
  access: StudioRequestAccess,
): StudioWorkspaceActor {
  return {
    interfaceType: "studio",
    userId: access.principal.userId,
    displayName: access.principal.displayName,
    actor: access.actor,
    userPermissionLevel: access.permissionLevel,
    visibilityScope: access.visibilityScope,
    isAnchor: access.isAnchor,
  };
}

export type StudioMutationOperation = "create" | "update" | "delete" | "upload";
export type StudioMutationOutcome = "allowed" | "denied";

export async function recordStudioMutationAudit(
  recordAuditEvent: EditorRouteOptions["recordAuditEvent"],
  access: StudioRequestAccess,
  operation: StudioMutationOperation,
  outcome: StudioMutationOutcome,
  entityType: string,
  targetId?: string,
  reason?: string,
): Promise<void> {
  if (!recordAuditEvent) return;
  await recordAuditEvent({
    actorUserId: access.principal.userId,
    action: `studio.entity.${operation}.${outcome}`,
    targetType: "entity",
    ...(targetId ? { targetId } : {}),
    metadata: {
      entityType,
      interfaceType: "studio",
      outcome,
      ...(reason ? { reason } : {}),
    },
  });
}

export function studioMutationOptions(access: StudioRequestAccess): {
  eventContext: {
    actor: StudioRequestAccess["actor"];
    interfaceType: "studio";
  };
} {
  return {
    eventContext: {
      actor: access.actor,
      interfaceType: "studio",
    },
  };
}

export function requireTrustedCapability(
  access: StudioRequestAccess,
): Response | null {
  return access.permissionLevel === "public"
    ? jsonResponse({ error: "Trusted Studio capability required" }, 403)
    : null;
}

export function requireAdminCapability(
  access: StudioRequestAccess,
): Response | null {
  return access.permissionLevel === "admin"
    ? null
    : jsonResponse({ error: "Admin Studio capability required" }, 403);
}

type EntityAction = "create" | "update" | "delete" | "extract" | "publish";

/** The policy's refusal of an action by this person and their groups, if any. */
async function actionRefusal(
  context: StudioContext,
  entityType: string,
  action: EntityAction,
  access: StudioRequestAccess,
): Promise<{ error: unknown } | undefined> {
  const groups = await memberGroupNames(context, access);
  try {
    context.permissions.assertEntityActionAllowed(entityType, action, {
      userPermissionLevel: access.permissionLevel,
      groups,
    });
    return undefined;
  } catch (error) {
    return { error };
  }
}

export async function requireEntityAction(
  context: StudioContext,
  entityType: string,
  action: EntityAction,
  access: StudioRequestAccess,
): Promise<Response | null> {
  const refusal = await actionRefusal(context, entityType, action, access);
  return refusal
    ? jsonResponse(
        {
          error: getErrorMessage(
            refusal.error,
            `Studio ${action} permission denied`,
          ),
        },
        403,
      )
    : null;
}

export async function canPerformEntityAction(
  context: StudioContext,
  entityType: string,
  action: EntityAction,
  access: StudioRequestAccess,
): Promise<boolean> {
  return !(await actionRefusal(context, entityType, action, access));
}

/**
 * Why this person may not make an entry of a type public, which is
 * publishing it, or nothing when they may. `never`: nobody may.
 */
export async function makingPublicDenied(
  context: StudioContext,
  entityType: string,
  access: StudioRequestAccess,
): Promise<{ never: boolean; response: Response } | undefined> {
  const refusal = await actionRefusal(context, entityType, "publish", access);
  if (!refusal) return undefined;
  const { error } = refusal;
  return {
    never: !(
      error instanceof Error && error.name === "EntityActionPermissionError"
    ),
    response: jsonResponse(
      { error: makingPublicRefusal(entityType, error) },
      403,
    ),
  };
}

/**
 * Who reads a new entry that names no level: where its type starts. One that
 * starts public is so from someone who may publish its type, and otherwise
 * goes to everyone invited in.
 */
export async function defaultVisibility(
  context: StudioContext,
  access: StudioRequestAccess,
  entityType: string,
): Promise<BaseEntity["visibility"]> {
  const { entityService } = context;
  const level = access.permissionLevel;
  return makesPublic(entityType, undefined, {}, entityService) &&
    canWriteVisibility(level, "shared") &&
    (await makingPublicDenied(context, entityType, access))
    ? "shared"
    : startingVisibilityFrom(level, entityType, entityService);
}

export async function deriveTypeCapabilities(
  context: StudioContext,
  entityType: string,
  visibleCount: number,
  access: StudioRequestAccess,
): Promise<StudioTypeCapabilities | undefined> {
  const can = (action: EntityAction): Promise<boolean> =>
    canPerformEntityAction(context, entityType, action, access);
  const canCreate = await can("create");
  const canUpdate = await can("update");
  const canDelete = await can("delete");
  const canExtract = await can("extract");
  const canPublish = await can("publish");
  const canRead =
    visibleCount > 0 ||
    canCreate ||
    canUpdate ||
    canDelete ||
    canExtract ||
    canPublish;
  if (!canRead) return undefined;

  return {
    canRead,
    canCreate,
    canUpdate,
    canDelete,
    canExtract,
    canPublish,
    canAssist: canUpdate,
  };
}

export async function getTypeCapabilities(
  context: StudioContext,
  entityType: string,
  access: StudioRequestAccess,
): Promise<StudioTypeCapabilities | undefined> {
  if (!context.entities.getEffectiveFrontmatterSchema(entityType)) {
    return undefined;
  }
  const visibleCount = await context.entityService.countEntities({
    entityType,
    options: { filter: await ownView(context, access) },
  });
  return deriveTypeCapabilities(context, entityType, visibleCount, access);
}

/** Visible counts for a Studio read that needs to admit several types. */
export async function visibleEntityCounts(
  context: StudioContext,
  access: StudioRequestAccess,
): Promise<Map<string, number>> {
  const view = await ownView(context, access);
  const counts = new Map(
    (await context.entityService.getEntityCounts(view.visibilityScope)).map(
      (entry) => [entry.entityType, entry.count],
    ),
  );
  // Counted by role above. Only types kept for their groups need another read.
  for (const entityType of new Set(
    view.keptTargets?.map((target) => target.entityType),
  ))
    counts.set(
      entityType,
      await context.entityService.countEntities({
        entityType,
        options: { filter: view },
      }),
    );
  return counts;
}
