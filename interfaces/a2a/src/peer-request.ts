import type { SharedEntityAskResponse } from "@brains/contracts";
import { fetchVerifiedAgentCard } from "@brains/sdk/internal/interface-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { createPinnedPublicFetch } from "@brains/utils/safe-public-fetch";
import type { A2AClientDeps } from "./client";

const DEFAULT_TIMEOUT_MS = 30_000;

export type Refused = Extract<
  SharedEntityAskResponse,
  { status: "refused" }
> & {
  retryAfterSeconds?: number;
};

export function refused(code: string, error: string): Refused {
  return { status: "refused", code, error };
}

/** The peer's verified public Agent Card. */
export type VerifiedPeerCard = Extract<
  Awaited<ReturnType<typeof fetchVerifiedAgentCard>>,
  { ok: true }
>["card"];

export interface PeerCall<Early> {
  agentId: string;
  /** The JSON-RPC method and its parameters, if any. */
  method: string;
  params?: unknown;
  /** Sent, and signed, alongside the JSON content type. */
  headers?: Record<string, string>;
  /** Answer without contacting the endpoint, from the card alone. */
  beforeSend?: (card: VerifiedPeerCard) => Early | undefined;
}

export interface PeerResponse {
  status: "responded";
  card: VerifiedPeerCard;
  response: Response;
  fetchFn: NonNullable<A2AClientDeps["fetch"]>;
  timeoutMs: number;
}

/**
 * One signed JSON-RPC POST to a peer's verified endpoint. The card is fetched
 * and checked first, so a request never goes to a host the card does not
 * name. The caller reads the response's status and body.
 */
export async function postToPeer<Early = never>(
  call: PeerCall<Early>,
  deps: A2AClientDeps,
): Promise<Refused | Early | PeerResponse> {
  const { agentId } = call;
  const fetchFn = deps.fetch ?? fetch;
  const timeoutMs = deps.requestTimeoutMs ?? DEFAULT_TIMEOUT_MS;
  const verified = await fetchVerifiedAgentCard(agentId, {
    fetch: fetchFn,
    resolveHostname: deps.resolveHostname,
    timeoutMs,
  });
  if (!verified.ok) return refused("agent_card_unavailable", verified.error);
  const card = verified.card;
  const early = call.beforeSend?.(card);
  if (early !== undefined) return early;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...call.headers,
  };
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: crypto.randomUUID(),
    method: call.method,
    ...(call.params === undefined ? {} : { params: call.params }),
  });
  await deps.requestSigner?.({ method: "POST", url: card.url, headers, body });

  try {
    // The card's host was checked public, but a second lookup could answer
    // otherwise: the request goes only to an address checked as it is sent.
    const peerFetch = createPinnedPublicFetch({
      fetchFn,
      resolveHostname: deps.resolveHostname,
    });
    const response = await peerFetch(card.url, {
      method: "POST",
      headers,
      body,
      // The card's host was checked public; a redirect could point anywhere.
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { status: "responded", card, response, fetchFn, timeoutMs };
  } catch (error) {
    // A transport failure is the peer's, not this brain's: report it as such.
    return refused(
      "peer_failed",
      getErrorMessage(error, `${agentId} did not answer`),
    );
  }
}

/** A peer's non-success HTTP status, as a refusal. */
export function httpRefusal(agentId: string, response: Response): Refused {
  return refused("peer_failed", `${agentId} answered HTTP ${response.status}`);
}
