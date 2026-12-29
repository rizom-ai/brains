import {
  permissionToVisibilityScope,
  resolveEntityOrError,
} from "@brains/entity-service";
import { actingPermissionLevel, type Tool } from "@brains/mcp-service";
import { deleteInputSchema } from "./schemas";
import { z } from "@brains/utils/zod";
import { entityActionRefusal } from "./entity-action-policy";
import type { SystemServices } from "./types";
import {
  createConfirmationGate,
  createSystemTool,
  entityTypeRefusal,
  getEntityDisplayLabel,
  notFoundHere,
} from "./tool-helpers";
import { getErrorMessage } from "@brains/utils/error";

export function createEntityDeleteTool(services: SystemServices): Tool {
  const { entityService, entityRegistry, logger } = services;
  const confirmationGate = createConfirmationGate({
    label: "delete",
    requestNoun: "deletion",
  });

  return createSystemTool(
    "delete",
    "Request entity deletion by id. Unauthorized callers get a permission error; authorized callers get confirmation first. Do not pass confirmed on the initial request. For an entity the user names, call this tool directly without searching for or reading it first. Protected identity/profile records such as brain-character and anchor-profile cannot be deleted; update them instead.",
    deleteInputSchema,
    async (input, context) => {
      if (actingPermissionLevel(context) === "public") {
        return {
          success: false,
          error:
            "Changing content requires higher permission; current permission is Public.",
        };
      }

      const policyError = await entityActionRefusal(
        services,
        input.entityType,
        "delete",
        context,
      );
      if (policyError) return policyError;

      // Guard before getAdapter below, which would otherwise throw the raw
      // "No adapter registered" registry string for an unregistered type.
      const unregisteredError = entityTypeRefusal(services, input.entityType);
      if (unregisteredError) return unregisteredError;

      if (entityRegistry.getAdapter(input.entityType).isSingleton === true) {
        return {
          success: false,
          error: `${input.entityType} is a singleton entity and cannot be deleted through system tools. Update it instead.`,
        };
      }

      const visibilityScope = permissionToVisibilityScope(
        context.userPermissionLevel,
      );
      const resolved = await resolveEntityOrError(
        entityService,
        { entityType: input.entityType, identifier: input.id },
        { visibilityScope, logger },
      );
      if (!resolved.ok)
        return {
          success: false,
          error: notFoundHere(resolved.error, context),
        };
      const { entity } = resolved;

      if (input.confirmed) {
        const gateError = confirmationGate.validateConfirmed(
          input.confirmationToken,
          input,
        );
        if (gateError) return gateError;
      }
      if (
        input.contentHash !== undefined &&
        input.contentHash !== entity.contentHash
      )
        return {
          success: false,
          error:
            "Entity was modified since you read it. Review it again before requesting deletion.",
        };

      if (input.confirmed) {
        try {
          const deleted = await entityService.deleteEntity({
            entityType: input.entityType,
            id: entity.id,
            options: { expectedContentHash: entity.contentHash },
          });
          if (!deleted)
            return {
              success: false,
              error:
                "Entity was modified or removed before deletion. Check it again before requesting deletion.",
            };
        } catch (error) {
          return {
            success: false,
            error: getErrorMessage(error, "Failed to delete entity"),
          };
        }
        return { success: true, data: { deleted: entity.id } };
      }

      const label = getEntityDisplayLabel(entity);
      const args = confirmationGate.buildArgs((confirmationToken) => ({
        ...input,
        id: entity.id,
        contentHash: entity.contentHash,
        confirmed: true,
        confirmationToken,
      }));
      return {
        needsConfirmation: true,
        toolName: "system_delete",
        summary: `Delete "${label}"?`,
        preview: entity.content.slice(0, 200),
        args,
      };
    },
    {
      visibility: "admin",
      sideEffects: "writes",
      keepsToPlace: true,
      outputSchema: z.object({ deleted: z.string() }),
    },
  );
}
