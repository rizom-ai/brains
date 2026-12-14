import type { Tool } from "@brains/mcp-service";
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
  return [
    createTool(
      "system",
      "capacity",
      "List every limit the brain runs under (job slots, HTTP, form admission, spend budget) with its configured value, current use where known, and where to change it. `unanswered` counts plugins whose report failed.",
      z.object({}),
      async () => ({ success: true, data: await services.getCapacity() }),
      {
        visibility: "admin",
        sideEffects: "none",
        outputSchema: z.object({
          limits: z.array(capacityLimitSchema),
          unanswered: z.number(),
        }),
        cli: { name: "capacity" },
      },
    ),
  ];
}
