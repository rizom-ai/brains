import { makingPublicRefusal } from "@brains/entity-service";
import {
  EntityActionPermissionError,
  type EntityAction,
} from "@brains/templates";
import { actingPermissionLevel, type Tool } from "@brains/mcp-service";
import type { SystemServices } from "./types";

type ToolContext = Parameters<Tool["handler"]>[1];

/**
 * The refusal of an entity action neither the caller's permission nor a
 * group they are in allows, or undefined when it is allowed. A signed-in
 * person's groups count wherever they ask: what they may do is not a
 * question of who reads the answer. Nobody else has any.
 */
export async function entityActionRefusal(
  services: SystemServices,
  entityType: string,
  action: EntityAction,
  context: ToolContext,
  /** Whether the action is asked for to make an entry public. */
  toPublic = false,
): Promise<
  { success: false; error: string; code?: "permission_denied" } | undefined
> {
  const { actor } = context;
  const groups =
    actor.kind === "user" ? await services.memberGroupNames(actor) : [];
  try {
    services.permissionService.assertEntityActionAllowed(
      entityType,
      action,
      actingPermissionLevel(context),
      groups,
    );
    return undefined;
  } catch (error) {
    if (action === "publish" && toPublic)
      return { success: false, error: makingPublicRefusal(entityType, error) };
    const denied =
      !!context.toolCallId && EntityActionPermissionError.isDenial(error);
    if (error instanceof Error || denied) {
      // What the system tools never write, a workspace's own action may.
      const elsewhere = systemToolsNeverWrite(services.permissionService)(
        entityType,
        action,
      )
        ? " A workspace that owns it may: find its actions with workspace_read, then use workspace_run."
        : "";
      return {
        success: false,
        error: `${error.message}${elsewhere}`,
        // Only an agent loop needs to distinguish a final denial from a
        // recoverable tool error. Keep direct clients' error shape unchanged.
        ...(denied &&
          !elsewhere && {
            code: "permission_denied" as const,
          }),
      };
    }
    throw error;
  }
}

/**
 * Whether the brain's resolved action policy never lets system tools take
 * this action on the entity type, whoever calls: the same for every caller,
 * so a tool's schema can leave the type out.
 */
export function systemToolsNeverWrite(
  permissionService: Pick<
    SystemServices["permissionService"],
    "getEntityActionRequiredLevel"
  >,
): (entityType: string, action: EntityAction) => boolean {
  return (entityType, action) =>
    permissionService.getEntityActionRequiredLevel(entityType, action) ===
    "never";
}

/**
 * Whether no system tool can act on the type: it is never created, updated
 * or deleted through them, and search cannot find it, as a type kept out of
 * embeddings and full-text search. Its own tools or the Inbox handle it.
 */
export function outOfSystemTools(
  services: Pick<SystemServices, "entityRegistry" | "permissionService">,
  type: string,
): boolean {
  const neverWrites = systemToolsNeverWrite(services.permissionService);
  const config = services.entityRegistry.getEntityTypeConfig(type);
  return (
    (["create", "update", "delete"] as const).every((action) =>
      neverWrites(type, action),
    ) &&
    config.embeddable === false &&
    config.fullTextSearchable === false
  );
}
