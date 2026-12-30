import type { Tool } from "@brains/mcp-service";
import { createTool } from "@brains/mcp-service";
import {
  toPublicRuntimeReadiness,
  type UserPermissionLevel,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import type { SystemServices } from "./types";

/**
 * Status without the volatile or bulky runtime detail, plus the web surfaces
 * the caller may open, so the model reports paths such as /dashboard from the
 * runtime instead of guessing them. A public caller learns only whether the
 * brain is ready, as `/health/ready` tells a visitor.
 */
async function statusFor(
  services: SystemServices,
  canSee: (visibility: UserPermissionLevel) => boolean,
): Promise<Record<string, unknown>> {
  const {
    entityCounts: _entityCounts,
    daemons: _daemons,
    endpoints,
    interactions: _interactions,
    ...compact
  } = await services.getAppInfo();
  const visibleEndpoints = endpoints
    .filter((endpoint) => canSee(endpoint.visibility))
    .sort((a, b) => a.priority - b.priority)
    .map(({ label, url }) => ({ label, url }));
  if (!canSee("trusted")) {
    return {
      ...toPublicRuntimeReadiness(await services.getReadiness()),
      endpoints: visibleEndpoints,
    };
  }
  return { ...compact, endpoints: visibleEndpoints };
}

export function createStatusTools(services: SystemServices): Tool[] {
  return [
    createTool(
      "system",
      "status",
      "Get system status and the web surfaces the caller can open, with their paths; trusted callers also get the version, background work, the model and entity totals. Report only the paths it lists; when a surface the user asks about is not listed, say its path was not reported.",
      z.object({}),
      async (_input, context) => ({
        success: true,
        data: await statusFor(services, (visibility) =>
          services.permissionService.hasPermission(
            context.userPermissionLevel ?? "public",
            visibility,
          ),
        ),
      }),
      {
        visibility: "public",
        sideEffects: "none",
        changesByItself: true,
        outputSchema: z.looseObject({
          status: z.enum(["ready", "not_ready"]).optional(),
          version: z.string().optional(),
          uptime: z.number().optional(),
          endpoints: z.array(z.object({ label: z.string(), url: z.string() })),
        }),
        cli: {
          name: "status",
        },
      },
    ),
  ];
}
