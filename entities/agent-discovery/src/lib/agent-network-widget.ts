import { parseAgentEntity } from "./agent-content";
import { agentEntitySchema, type AgentSkill } from "../schemas/agent";
import { skillEntitySchema } from "../schemas/skill";
import { AGENT_ENTITY_TYPE, SKILL_ENTITY_TYPE } from "./constants";
import type {
  AgentNetworkAgentRow,
  AgentNetworkSkillRow,
  AgentNetworkWidgetData,
} from "./agent-network-schema";
import {
  buildAgentRows,
  buildSkillFilters,
  buildSkillRows,
  type ParsedAgentForNetwork,
} from "./agent-network-rows";
import { type ContentVisibility } from "@brains/sdk/internal/service-runtime";
import type { AgentContext } from "./agent-context";
import { trustedSkillsByAgent } from "./trusted-skills";

export {
  AGENT_NETWORK_KINDS,
  agentNetworkAgentRowSchema,
  agentNetworkSkillRowSchema,
  agentNetworkTagFilterSchema,
  agentNetworkWidgetDataSchema,
} from "./agent-network-schema";
export type {
  AgentNetworkKind,
  AgentNetworkAgentRow,
  AgentNetworkSkillRow,
  AgentNetworkTagFilter,
  AgentNetworkWidgetData,
} from "./agent-network-schema";

export async function buildAgentNetworkWidgetData(
  context: Pick<AgentContext, "entityService" | "runtimeState">,
  visibilityScope: ContentVisibility,
): Promise<AgentNetworkWidgetData> {
  const [agents, skills, trusted] = await Promise.all([
    context.entityService.listEntities(
      {
        entityType: AGENT_ENTITY_TYPE,
        options: { filter: { visibilityScope } },
      },
      agentEntitySchema,
    ),
    context.entityService.listEntities(
      {
        entityType: SKILL_ENTITY_TYPE,
        options: { filter: { visibilityScope } },
      },
      skillEntitySchema,
    ),
    // What a peer shows only this brain is for those who may read what it
    // keeps shared, as its own shared skills are.
    visibilityScope === "public"
      ? new Map<string, AgentSkill[]>()
      : trustedSkillsByAgent(context),
  ]);

  const parsedAgents: ParsedAgentForNetwork[] = agents.map((entity) => {
    const parsed = parseAgentEntity(entity);
    const shown = trusted.get(entity.id) ?? [];
    return {
      entity,
      ...parsed,
      body: { ...parsed.body, skills: [...parsed.body.skills, ...shown] },
    };
  });
  const agentRows: AgentNetworkAgentRow[] = buildAgentRows(parsedAgents);
  const skillRows: AgentNetworkSkillRow[] = buildSkillRows(
    skills,
    parsedAgents,
  );

  return {
    counts: {
      agents: agentRows.length,
      skills: skillRows.length,
    },
    agents: {
      all: agentRows,
      person: agentRows.filter((agent) => agent.kind === "person"),
      team: agentRows.filter((agent) => agent.kind === "team"),
      organization: agentRows.filter((agent) => agent.kind === "organization"),
    },
    skillFilters: buildSkillFilters(skillRows),
    skills: skillRows,
  };
}
