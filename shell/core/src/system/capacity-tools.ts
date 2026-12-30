import type { Tool, ToolResponse } from "@brains/mcp-service";
import { createTool } from "@brains/mcp-service";
import { capacityLimitSchema } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { SystemServices } from "./types";

/**
 * Every limit the brain runs under, for operators: job slots, the HTTP host,
 * each form's admission and the public-spend budget, with current use and
 * where each is set. Admin only: it shows how close each limit is to full.
 */
export function createCapacityTools(services: SystemServices): Tool[] {
  const tool: Tool = createTool(
    "system",
    "capacity",
    "List every limit the brain runs under (job slots, HTTP, form admission, spend budget) with its configured value, current use where known, and where to change it. `unanswered` counts plugins whose report failed.",
    z.object({}),
    async () => ({ success: true, data: await services.getCapacity() }),
    {
      visibility: "admin",
      sideEffects: "none",
      changesByItself: true,
      outputSchema: z.object({
        limits: z.array(capacityLimitSchema),
        unanswered: z.number(),
      }),
      cli: { name: "capacity" },
    },
  );
  const registry = services.agentCapabilities;
  if (registry)
    tool.agentVariant = (
      level,
    ): ReturnType<NonNullable<Tool["agentVariant"]>> => {
      const details = registry.members(tool.name, level);
      if (!details.length) return undefined;
      return {
        inputSchema: tool.inputSchema,
        description: [
          tool.description,
          ...details.map(({ operation }) => operation.definition.description),
        ].join(" "),
        handler: async (input, call): Promise<ToolResponse> => {
          if (call.userPermissionLevel !== "admin")
            return {
              success: false,
              code: "permission_denied",
              error: "Admin permission required",
            };
          if (call.signal?.aborted)
            return { success: false, code: "cancelled", error: "Cancelled" };
          const report = await services.getCapacity();
          const extra: Record<string, unknown> = {};
          // The base report counts non-responding plugins, not detail reads.
          // A provider may own both; never count it twice or imply zero use.
          const unavailableDetails: string[] = [];
          for (const { kind, route, operation } of details) {
            if (kind !== "read") continue;
            try {
              extra[route.member] = await operation.run(input, call);
            } catch {
              unavailableDetails.push(route.member);
            }
          }
          if (call.signal?.aborted)
            return { success: false, code: "cancelled", error: "Cancelled" };
          return {
            success: true,
            data: {
              ...report,
              details: extra,
              ...(unavailableDetails.length && { unavailableDetails }),
            },
          };
        },
      };
    };
  return [tool];
}
