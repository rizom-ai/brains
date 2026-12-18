import type { TrustedSkillsAskResponse } from "@brains/contracts";
import {
  fetchVerifiedAgentCard,
  parseAgentCard,
} from "@brains/sdk/internal/interface-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import type { A2AClientDeps } from "./client";
import { askablePeer, refused } from "./shared-entity-client";

const DEFAULT_TIMEOUT_MS = 30_000;

/** The JSON-RPC method a brain asks a peer's fuller card with. */
const EXTENDED_CARD_METHOD = "agent/getAuthenticatedExtendedCard";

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
  const fetchFn = deps.fetch ?? fetch;
  const timeoutMs = deps.requestTimeoutMs ?? DEFAULT_TIMEOUT_MS;
  const verified = await fetchVerifiedAgentCard(agentId, {
    fetch: fetchFn,
    timeoutMs,
  });
  if (!verified.ok) {
    return refused("agent_card_unavailable", verified.error);
  }
  const publicCard = verified.card;
  if (!publicCard.offersExtendedCard) return { status: "found", skills: [] };

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: crypto.randomUUID(),
    method: EXTENDED_CARD_METHOD,
  });
  await deps.requestSigner?.({
    method: "POST",
    url: publicCard.url,
    headers,
    body,
  });

  let response: Response;
  try {
    response = await fetchFn(publicCard.url, {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    return refused(
      "peer_failed",
      getErrorMessage(error, `${agentId} did not answer`),
    );
  }
  if (!response.ok) {
    return refused(
      "peer_failed",
      `${agentId} answered HTTP ${response.status}`,
    );
  }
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
