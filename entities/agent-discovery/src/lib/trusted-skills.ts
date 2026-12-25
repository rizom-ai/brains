import { withinTime } from "@brains/utils/within-time";
import { a2aTrustedSkillsContract, type TrustedSkill } from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import { agentEntitySchema, agentSkillSchema } from "../schemas/agent";
import type { AgentSkill } from "../schemas/agent";
import {
  internalFullScope,
  type ClassRuntimeStateStore,
  type ContentVisibility,
} from "@brains/sdk/internal/service-runtime";
import type { AgentContext } from "./agent-context";

/**
 * The skills each peer shows only the brains it trusts, this one among them:
 * a cached answer from another brain, not this brain's content, so it is
 * runtime state and never enters the agent record or the content repository.
 */
export const TRUSTED_SKILLS_STATE_NAMESPACE = "agent-discovery.trusted-skills";

const trustedSkillsStateSchema = z.object({
  skills: z.array(agentSkillSchema),
  checkedAt: z.string(),
});

type TrustedSkillsState = z.output<typeof trustedSkillsStateSchema>;

/**
 * Refusals that mean this brain may no longer ask the peer, so what it was
 * shown before no longer holds. Any other refusal is the peer being out of
 * reach, which keeps what it showed last.
 */
const NO_LONGER_ASKABLE = new Set([
  "agent_not_saved",
  "agent_archived",
  "agent_not_approved",
  "unsigned",
]);

function trustedSkillsStore(
  context: Pick<AgentContext, "runtimeState">,
): ClassRuntimeStateStore<TrustedSkillsState> {
  return context.runtimeState.scoped({
    namespace: TRUSTED_SKILLS_STATE_NAMESPACE,
    schema: trustedSkillsStateSchema,
  });
}

/** A peer's skill in the directory's own shape; one this brain cannot hold is left out. */
function asAgentSkills(skills: readonly TrustedSkill[]): AgentSkill[] {
  return skills.flatMap((skill) => {
    const parsed = agentSkillSchema.safeParse({
      name: skill.name,
      description: skill.description,
      tags: skill.tags,
    });
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * Ask one peer again for the skills it shows only this brain, and keep the
 * answer: replaced when it answers, dropped when this brain may no longer
 * ask it, kept when it cannot be reached.
 */
export async function refreshTrustedSkills(
  context: Pick<AgentContext, "logger" | "messaging" | "runtimeState">,
  agentId: string,
  now: string = new Date().toISOString(),
): Promise<void> {
  const store = trustedSkillsStore(context);
  const result = await context.messaging.request(a2aTrustedSkillsContract, {
    agent: agentId,
  });
  if (result.status !== "answered") {
    // A brain without A2A, or one whose A2A failed, learns nothing new: what
    // the peer showed last still stands, as it does for an unreachable peer.
    context.logger.warn(`Could not ask ${agentId} for its trusted skills`, {
      status: result.status,
      ...(result.status === "failed" && { error: result.error.message }),
    });
    return;
  }
  const answer = result.data;
  if (answer.status === "refused") {
    if (NO_LONGER_ASKABLE.has(answer.code)) await store.delete(agentId);
    return;
  }
  const skills = asAgentSkills(answer.skills);
  if (skills.length === 0) {
    await store.delete(agentId);
    return;
  }
  await store.set(agentId, { skills, checkedAt: now });
}

/**
 * Wait briefly for a newly connected peer's answer, so one that already
 * trusts this brain counts at once. The connect stands either way: a slow
 * peer finishes in the background or is asked again by the daily refresh.
 */
export async function waitForConnectRefresh(
  refresh: Promise<void>,
  logger: Logger,
  agentId: string,
  waitMs = 5_000,
): Promise<void> {
  // The connect already succeeded; a failed follow-up must not report it as
  // failed, but it is logged, even when it fails after the wait.
  const logged = refresh.catch((error: unknown) => {
    logger.warn(`Could not refresh trusted skills for ${agentId}`, {
      error: getErrorMessage(error),
    });
  });
  await withinTime(waitMs, () => logged);
}

/**
 * Ask every saved peer again, and forget what any peer no longer in the
 * directory showed. A peer this brain has not approved is refused before
 * any network contact, which drops what it held.
 */
export async function refreshAllTrustedSkills(
  context: AgentContext,
  now: string = new Date().toISOString(),
): Promise<void> {
  const agents = await context.entityService.listEntities(
    {
      entityType: "agent",
      options: {
        filter: {
          visibilityScope: internalFullScope(
            "peers saved at any visibility are asked, and only one no longer saved is forgotten",
          ),
        },
      },
    },
    agentEntitySchema,
  );
  for (const agent of agents) {
    await refreshTrustedSkills(context, agent.id, now);
  }
  const saved = new Set(agents.map(({ id }) => id));
  const store = trustedSkillsStore(context);
  for (const { key } of await store.list()) {
    if (!saved.has(key)) await store.delete(key);
  }
}

/**
 * The skills each peer shows only this brain, by the peer's id: for those
 * who may read what this brain keeps shared, as its own shared skills are.
 * A public scope gets none.
 */
export async function trustedSkillsByAgent(
  context: Pick<AgentContext, "runtimeState">,
  scope: ContentVisibility,
): Promise<Map<string, AgentSkill[]>> {
  if (scope === "public") return new Map();
  const records = await trustedSkillsStore(context).list();
  return new Map(records.map(({ key, value }) => [key, value.skills]));
}
