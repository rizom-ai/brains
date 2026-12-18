import {
  ENTITY_SHARING_EXTENSION_URI,
  entrySearchAnswerSchema,
  resolvedEntrySchema,
  type EntrySearchResponse,
  type EntrySearchVector,
  type EntryResolveResponse,
  sharedEntityListingSchema,
  sharedEntitySchema,
  sharedEntityStatement,
  type EntitySharingRequest,
  type SharedEntity,
  type SharedEntityAskResponse,
  type SharedEntityListAskResponse,
} from "@brains/contracts";
import { JwksResolver, verifyStatement } from "@brains/http-signatures";
import { computeContentHash } from "@brains/utils/hash";
import {
  fetchVerifiedAgentCard,
  permissionToVisibilityScope,
} from "@brains/sdk/internal/interface-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import type { A2AClientDeps } from "./client";

const DEFAULT_TIMEOUT_MS = 30_000;

/** What a brain past its limits answers: how long until it takes more. */
const busySchema = z.looseObject({
  error: z.literal("busy"),
  retryAfterSeconds: z.number().int().nonnegative(),
});

const answerSchema = z.looseObject({
  result: z.looseObject({
    parts: z.array(z.looseObject({ kind: z.string(), data: z.unknown() })),
  }),
});

export function refused(code: string, error: string): Refused {
  return { status: "refused", code, error };
}

export type Refused = Extract<
  SharedEntityAskResponse,
  { status: "refused" }
> & {
  retryAfterSeconds?: number;
};

/** A peer's answer to one entity-sharing request: its data parts, read by the caller. */
type Exchange =
  | Refused
  | { status: "not-found" }
  | {
      status: "answered";
      agentId: string;
      data: unknown[];
      /** How the signer's keys are fetched, to check what was served. */
      keys: KeyFetching;
    };

interface KeyFetching {
  fetchFn: NonNullable<A2AClientDeps["fetch"]>;
  resolveHostname: A2AClientDeps["resolveHostname"];
  timeoutMs: number;
}

/**
 * Send one entity-sharing request to a saved, approved peer. A peer that is
 * not saved, is archived or is not approved is refused before any network
 * contact, and so is a brain that cannot sign: a peer serves only callers
 * it can verify. The peer's 404 is "not found", whatever its reason.
 */
/**
 * Whether this brain may put a signed question to a peer: one it saved, did
 * not archive, approved, and can sign for. The peer's id when it may, or
 * why not, before any network contact.
 */
export async function askablePeer(
  agent: string,
  deps: A2AClientDeps,
): Promise<{ agentId: string } | Refused> {
  const agentId = agent.trim().toLowerCase();
  const saved = await deps.entityService?.getEntity({
    entityType: "agent",
    id: agentId,
    // An admin's tool asks: a peer saved at any visibility is theirs to name.
    visibilityScope: permissionToVisibilityScope("admin"),
  });
  if (!saved) {
    return refused("agent_not_saved", `Agent ${agentId} is not saved.`);
  }
  if (saved.metadata["status"] === "archived") {
    return refused("agent_archived", `Agent ${agentId} is archived.`);
  }
  if (!(await deps.isContactApproved?.(agentId))) {
    return refused(
      "agent_not_approved",
      `Agent ${agentId} is not approved yet. Approve it first.`,
    );
  }
  if (!deps.requestSigner) {
    return refused(
      "unsigned",
      "This brain cannot sign A2A requests, and a peer shares only with callers it can verify.",
    );
  }
  return { agentId };
}

async function exchange(
  agent: string,
  request: EntitySharingRequest,
  deps: A2AClientDeps,
): Promise<Exchange> {
  const askable = await askablePeer(agent, deps);
  if (!("agentId" in askable)) return askable;
  return send(askable.agentId, request, deps);
}

/**
 * Send one entity-sharing request to a brain by its domain, signed when this
 * brain can sign. The brain's 404 is "not found", whatever its reason.
 */
async function send(
  agentId: string,
  request: EntitySharingRequest,
  deps: A2AClientDeps,
): Promise<Exchange> {
  const { requestSigner } = deps;
  const fetchFn = deps.fetch ?? fetch;
  const timeoutMs = deps.requestTimeoutMs ?? DEFAULT_TIMEOUT_MS;
  const verified = await fetchVerifiedAgentCard(agentId, {
    fetch: fetchFn,
    timeoutMs,
  });
  if (!verified.ok) {
    return refused("agent_card_unavailable", verified.error);
  }
  if (!verified.card.extensions.includes(ENTITY_SHARING_EXTENSION_URI)) {
    return refused("not_offered", `${agentId} does not offer shared entities.`);
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-A2A-Extensions": ENTITY_SHARING_EXTENSION_URI,
  };
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: crypto.randomUUID(),
    method: "message/send",
    params: {
      message: {
        kind: "message",
        messageId: crypto.randomUUID(),
        role: "user",
        parts: [
          {
            kind: "data",
            data: request,
          },
        ],
      },
    },
  });
  await requestSigner?.({
    method: "POST",
    url: verified.card.url,
    headers,
    body,
  });

  let response: Response;
  try {
    response = await fetchFn(verified.card.url, {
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
  if (response.status === 404) return { status: "not-found" };
  if (response.status === 429) {
    const busy = busySchema.safeParse(await response.json().catch(() => null));
    return {
      ...refused("busy", `${agentId} is busy; search it again later.`),
      ...(busy.success && { retryAfterSeconds: busy.data.retryAfterSeconds }),
    };
  }
  if (!response.ok) {
    return refused(
      "peer_failed",
      `${agentId} answered HTTP ${response.status}`,
    );
  }

  const answer = answerSchema.safeParse(
    await response.json().catch(() => null),
  );
  return {
    status: "answered",
    agentId,
    data: answer.success
      ? answer.data.result.parts
          .filter((part) => part.kind === "data")
          .map((part) => part.data)
      : [],
    keys: { fetchFn, resolveHostname: deps.resolveHostname, timeoutMs },
  };
}

/** Ask a saved, approved peer what it shares with this brain. */
export async function fetchSharedEntityListing(
  wanted: { agent: string },
  deps: A2AClientDeps,
): Promise<SharedEntityListAskResponse> {
  const answered = await exchange(wanted.agent, { op: "list" }, deps);
  if (answered.status !== "answered") return answered;
  const listing = answered.data
    .map((data) => sharedEntityListingSchema.safeParse(data))
    .find((parsed) => parsed.success)?.data;
  return listing
    ? { status: "found", entities: listing.entities }
    : refused(
        "unreadable_answer",
        `${answered.agentId} did not answer with a list.`,
      );
}

/**
 * Ask a saved, approved peer for one of its shared entities. What comes
 * back is the peer's own, or it is refused: the hash is of the document
 * served, and the signature over it is by the peer asked.
 */
export async function fetchSharedEntity(
  wanted: { agent: string; entityType: string; id: string },
  deps: A2AClientDeps,
): Promise<SharedEntityAskResponse> {
  const answered = await exchange(
    wanted.agent,
    { op: "get", entityType: wanted.entityType, id: wanted.id },
    deps,
  );
  if (answered.status !== "answered") return answered;
  const { agentId, keys } = answered;
  const entity = answered.data
    .map((data) => sharedEntitySchema.safeParse(data))
    .find((parsed) => parsed.success)?.data;
  if (entity?.entityType !== wanted.entityType || entity.id !== wanted.id) {
    return refused(
      "unreadable_answer",
      `${agentId} did not answer with the entity asked for.`,
    );
  }
  return (await signedBy(agentId, entity, keys))
    ? { status: "found", entity }
    : unverified(agentId);
}

function unverified(agentId: string): Refused {
  return refused(
    "unverified",
    `${agentId} did not sign what it served, so it was not taken.`,
  );
}

/**
 * Whether an entity served is the brain's own, byte for byte: the hash is
 * of the document served, and the signature over it is by the brain asked.
 */
async function signedBy(
  agentId: string,
  entity: SharedEntity,
  keys: KeyFetching,
): Promise<boolean> {
  if (entity.contentHash !== computeContentHash(entity.markdown)) return false;
  try {
    const signer = await verifyStatement(
      sharedEntityStatement(entity),
      entity.attestation.signature,
      entity.attestation.keyId,
      // The key id is the peer's to choose: its keys are fetched from
      // public addresses only.
      new JwksResolver({
        fetch: keys.fetchFn,
        resolveHostname: keys.resolveHostname,
        timeoutMs: keys.timeoutMs,
      }),
    );
    return signer.domain === agentId;
  } catch {
    // Whatever kept the signature from verifying (no key published, a key
    // that cannot be fetched, a signature that does not match), the answer
    // is the same: the entity is not taken.
    return false;
  }
}

/**
 * Ask any brain, by its domain, where one of its public entries is: its
 * title and page. The brain need not be saved or approved, since a public
 * entry is on its site for anyone; the request is signed when this brain
 * can sign. With `shared`, a brain that trusts this one answers for a
 * shared entry with its signed document, taken only when the brain asked
 * signed it.
 */
export async function fetchResolvedEntry(
  wanted: {
    brain: string;
    entityType: string;
    id: string;
    shared?: boolean | undefined;
  },
  deps: A2AClientDeps,
): Promise<EntryResolveResponse> {
  const answered = await send(
    wanted.brain.trim().toLowerCase(),
    {
      op: "resolve",
      entityType: wanted.entityType,
      id: wanted.id,
      ...(wanted.shared && { shared: true }),
    },
    deps,
  );
  if (answered.status !== "answered") return answered;
  const { agentId, data, keys } = answered;
  const asked = (found: { entityType: string; id: string }): boolean =>
    found.entityType === wanted.entityType && found.id === wanted.id;
  const entry = data
    .map((each) => resolvedEntrySchema.safeParse(each))
    .find((parsed) => parsed.success)?.data;
  if (entry && asked(entry)) return { status: "found", entry };
  const entity = wanted.shared
    ? data
        .map((each) => sharedEntitySchema.safeParse(each))
        .find((parsed) => parsed.success)?.data
    : undefined;
  if (!entity || !asked(entity)) {
    return refused(
      "unreadable_answer",
      `${agentId} did not answer with the entry asked for.`,
    );
  }
  return (await signedBy(agentId, entity, keys))
    ? { status: "shared", entity }
    : unverified(agentId);
}

/**
 * Search any brain, by its domain, for its entries that match the words a
 * person typed, and nothing else of theirs. The brain need not be saved or
 * approved, since what it shows anyone is on its site already; the request
 * is signed when this brain can sign, so a brain that trusts it shows its
 * shared entries too, unless only public ones are asked for. A brain past
 * its limits is refused as `busy`.
 */
export async function fetchEntrySearch(
  wanted: {
    brain: string;
    query: string;
    limit?: number | undefined;
    publicOnly?: boolean | undefined;
    vector?: EntrySearchVector | undefined;
  },
  deps: A2AClientDeps,
): Promise<EntrySearchResponse> {
  const answered = await send(
    wanted.brain.trim().toLowerCase(),
    {
      op: "search",
      query: wanted.query,
      ...(wanted.limit !== undefined && { limit: wanted.limit }),
      ...(wanted.publicOnly && { publicOnly: true }),
      ...(wanted.vector && { vector: wanted.vector }),
    },
    deps,
  );
  if (answered.status !== "answered") return answered;
  const answer = answered.data
    .map((data) => entrySearchAnswerSchema.safeParse(data))
    .find((parsed) => parsed.success)?.data;
  return answer
    ? { status: "found", results: answer.results }
    : refused(
        "unreadable_answer",
        `${answered.agentId} did not answer with what it found.`,
      );
}
