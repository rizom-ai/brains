import type { Tool } from "@brains/mcp-service";
import type { SystemServices } from "./types";
import { createEntityMutationTools } from "./entity-mutation-tools";
import { createEntityReadTools } from "./entity-read-tools";
import { createAnalyticsTools } from "./analytics-tools";
import { createJobTools } from "./job-tools";
import { createStatusTools } from "./status-tools";
import { createCapacityTools } from "./capacity-tools";
import { createConvertLinksTool } from "./convert-links-tool";
import { createWorkspaceAgentTools } from "./workspace-tools";

export function createSystemTools(services: SystemServices): Tool[] {
  return [
    ...createEntityReadTools(services),
    ...createJobTools(services),
    ...createStatusTools(services),
    ...createCapacityTools(services),
    ...createEntityMutationTools(services),
    ...createAnalyticsTools(services),
    createConvertLinksTool(services),
    ...createWorkspaceAgentTools(services.studioWorkspaces),
  ];
}
