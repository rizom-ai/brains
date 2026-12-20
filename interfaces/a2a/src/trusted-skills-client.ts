import {
  A2A_EXTENDED_CARD_METHOD,
  type TrustedSkillsAskResponse,
} from "@brains/contracts";
import { parseAgentCard } from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import type { A2AClientDeps } from "./client";
import { httpRefusal, postToPeer, refused } from "./peer-request";
import { askablePeer } from "./shared-entity-client";

const cardAnswerSchema = z.looseObject({ result: z.unknown() });

/**
 * Ask a saved, approved peer for the skills it shows only the brains it
 * trusts: those its fuller card lists beyond its public one. A peer that
 * does not trust this brain answers with its public card, so the answer is
 * found and empty, as it is from a peer that offers no fuller card.
 */
export async function fetchTrustedSkills(
  wanted: { agent: string },
  deps: A2AClientDeps,
): Promise<TrustedSkillsAskResponse> {
  const askable = await askablePeer(wanted.agent, deps);
  if (!("agentId" in askable)) {
    return { status: "refused", code: askable.code, error: askable.error };
  }
  const { agentId } = askable;
  const posted = await postToPeer(
    {
      agentId,
      method: A2A_EXTENDED_CARD_METHOD,
      beforeSend: (card): TrustedSkillsAskResponse | undefined =>
        card.offersExtendedCard ? undefined : { status: "found", skills: [] },
    },
    deps,
  );
  if (posted.status !== "responded") return posted;
  const { card: publicCard, response } = posted;
  if (!response.ok) return httpRefusal(agentId, response);
  const answer = cardAnswerSchema.safeParse(
    await response.json().catch(() => null),
  );
  const fuller = answer.success ? parseAgentCard(answer.data.result) : null;
  if (!fuller) {
    return refused(
      "unreadable_answer",
      `${agentId} did not answer with an Agent Card.`,
    );
  }
  const publicIds = new Set(publicCard.skills.map(({ id }) => id));
  return {
    status: "found",
    skills: fuller.skills.filter(({ id }) => !publicIds.has(id)),
  };
}
