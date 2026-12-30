import { writeOnCurrent } from "@brains/utils/write-on-current";
import { createAgentContent, parseAgentEntity } from "./agent-content";
import {
  cardRefreshStore,
  cardState,
  recordApplied,
  recordFailure,
  recordUnavailable,
} from "./card-refresh-state";
import { standingAfter } from "./contact-standing";
import {
  atprotoBrainCardConflictChannel,
  atprotoBrainCardDiscoveredChannel,
  atprotoBrainCardDiscoveredPayloadSchema,
  atprotoBrainCardRefreshedChannel,
  atprotoBrainCardUnavailableChannel,
  atprotoBrainDiscoveredChannel,
  type AtprotoBrainCardRecord,
  type AtprotoBrainDiscoveryEventPayload,
} from "@brains/atproto-contracts";
import { getErrorMessage } from "@brains/utils/error";
import {
  createSafePublicFetch,
  type ResolveHostname,
  type GuardedFetch,
} from "@brains/utils/safe-public-fetch";
import { slugifyUrl } from "@brains/utils/string-utils";
import { internalFullScope } from "@brains/sdk/internal/service-runtime";
import type { AgentContext } from "./agent-context";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";

import { z } from "@brains/utils/zod";
import type { FetchLike } from "@brains/utils/fetch-like";
import {
  agentEntitySchema,
  type AgentEntity,
  type AgentSkill,
  type AgentStatus,
} from "../schemas/agent";

const pdsRecordResponseSchema = z.looseObject({
  uri: z.string().min(1),
  cid: z.string().min(1),
  value: z.unknown(),
});

/** The slice of a PLC directory document this module reads. */
const plcDocumentSchema = z.looseObject({
  service: z
    .array(
      z.looseObject({
        id: z.string().optional(),
        serviceEndpoint: z.string().optional(),
      }),
    )
    .optional(),
});

function toAgentSkills(record: AtprotoBrainCardRecord): AgentSkill[] {
  return record.skills.map((skill) => ({
    name: skill.name,
    description: skill.description,
    tags: skill.tags ?? [],
  }));
}

function domainIdFromUrl(url: string): string {
  return new URL(url).hostname;
}

function buildNotes(input: {
  repoDid: string;
  uri: string;
  cid: string;
}): string {
  return [
    `ATProto card: ${input.uri}`,
    `ATProto card CID: ${input.cid}`,
    `ATProto repo DID: ${input.repoDid}`,
  ].join("\n");
}

function buildEventPayload(input: {
  agent: AgentEntity;
  repoDid: string;
  uri: string;
  cid: string;
  record: AtprotoBrainCardRecord;
}): AtprotoBrainDiscoveryEventPayload {
  const brainDid = input.record.brain.did;
  const anchorDid = input.record.anchor.did;
  return {
    agentId: input.agent.id,
    name: input.agent.metadata.name,
    url: input.agent.metadata.url,
    status: input.agent.metadata.status,
    repoDid: input.repoDid,
    ...(brainDid && { brainDid }),
    ...(anchorDid && { anchorDid }),
    cardUri: input.uri,
    cardCid: input.cid,
  };
}

export async function upsertAgentFromCard(
  context: AgentContext,
  input: {
    repoDid: string;
    uri: string;
    cid: string;
    record: AtprotoBrainCardRecord;
  },
  now: string = new Date().toISOString(),
): Promise<{
  agent: AgentEntity;
  created: boolean;
  conflict?: boolean;
  /** Already saved above public: left as saved, and nothing announced. */
  skipped?: boolean;
}> {
  const { record } = input;
  const siteUrl = record.siteUrl;
  if (!siteUrl) {
    throw new Error(
      "Federation-only brain cards cannot be projected as callable agents",
    );
  }
  const agentId = domainIdFromUrl(siteUrl);
  const existing = await context.entityService.getEntity(
    {
      entityType: "agent",
      id: agentId,
      visibilityScope: internalFullScope(
        "a brain card tells a new agent from a saved one; one saved above public is skipped, not read out",
      ),
    },
    agentEntitySchema,
  );
  // A public card never rewrites or announces an agent saved above public.
  if (existing && existing.visibility !== "public") {
    return { agent: existing, created: false, skipped: true };
  }
  if (
    existing?.metadata.repoDid &&
    existing.metadata.repoDid !== input.repoDid
  ) {
    await context.messaging.broadcast(atprotoBrainCardConflictChannel, {
      domain: agentId,
      existingRepoDid: existing.metadata.repoDid,
      candidateRepoDid: input.repoDid,
      observedAt: now,
      reason: "A different repo DID claimed an existing agent domain",
    });
    return { agent: existing, created: false, conflict: true };
  }

  /**
   * The agent as the signed card describes it, over what is saved of it:
   * local relationship fields stay, the card's own are refreshed.
   */
  const project = (
    saved: AgentEntity | null,
  ): Pick<AgentEntity, "content" | "metadata"> => {
    const savedParsed = saved ? parseAgentEntity(saved) : undefined;

    const brainDid = record.brain.did;
    const cardSkills = toAgentSkills(record);

    // Keep local relationship fields (approval/status, stored endpoint URL,
    // notes) while refreshing remote-owned identity and public capability
    // snapshot fields from the signed card.
    const status: AgentStatus = saved?.metadata.status ?? "discovered";
    const url = saved?.metadata.url ?? siteUrl;
    const slug = saved?.metadata.slug ?? slugifyUrl(url);
    const name = record.anchor.name;
    const kind = record.anchor.category;
    const discoveredAt = saved?.metadata.discoveredAt ?? now;
    const about =
      record.brain.purpose.length > 0
        ? record.brain.purpose
        : (savedParsed?.body.about ?? "");
    const skills =
      cardSkills.length > 0 ? cardSkills : (savedParsed?.body.skills ?? []);
    const notes =
      savedParsed?.body.notes ??
      buildNotes({
        repoDid: input.repoDid,
        uri: input.uri,
        cid: input.cid,
      });

    const metadata = {
      ...saved?.metadata,
      name,
      url,
      status,
      discoveredAt,
      slug,
      repoDid: input.repoDid,
      ...(brainDid && { brainDid }),
      cardUri: input.uri,
    };

    const content = createAgentContent({
      name,
      kind,
      ...(savedParsed?.frontmatter.organization && {
        organization: savedParsed.frontmatter.organization,
      }),
      brainName: record.brain.name,
      // The owner's own name for the agent is no part of its card.
      ...(savedParsed?.frontmatter.shownAs && {
        shownAs: savedParsed.frontmatter.shownAs,
      }),
      url,
      ...(brainDid && { brainDid }),
      repoDid: input.repoDid,
      cardUri: input.uri,
      status,
      discoveredAt,
      about,
      skills,
      notes,
    });
    return { content, metadata };
  };
  const { content, metadata } = project(existing);

  // Recorded once the agent holds the snapshot: one that could not be
  // written is applied by the next check.
  const applied = (): Promise<void> =>
    recordApplied(cardRefreshStore(context), agentId, input.cid, now);

  if (existing) {
    // Over the version read only. An agent that changed meanwhile is
    // projected again from its current version, so a status or a note set
    // in between stays; one moved above public, or claimed by another
    // repo, is left as it is.
    const written: { agent: AgentEntity } = {
      agent: { ...existing, content, metadata, updated: now },
    };
    const outcome = await writeOnCurrent({
      from: existing,
      read: () =>
        context.entityService.getEntity(
          {
            entityType: "agent",
            id: agentId,
            visibilityScope: internalFullScope(
              "refresh a saved agent from its card on its current version",
            ),
          },
          agentEntitySchema,
        ),
      change: (current) => {
        if (
          current.visibility !== "public" ||
          (current.metadata.repoDid !== undefined &&
            current.metadata.repoDid !== input.repoDid)
        )
          return undefined;
        written.agent = { ...current, ...project(current), updated: now };
        return written.agent;
      },
      write: (entity, expectedContentHash) =>
        context.entityService.updateEntity({
          entity,
          options: { expectedContentHash, carriesNoReadContent: true },
        }),
    });
    if (outcome === "written") await applied();
    return { agent: written.agent, created: false };
  }

  const agent: AgentEntity = {
    id: agentId,
    entityType: "agent",
    content,
    metadata,
    contentHash: "",
    visibility: "public",
    created: now,
    updated: now,
  };
  await context.entityService.createEntity({
    entity: agent,
    options: { carriesNoReadContent: true },
  });
  await applied();
  return { agent, created: true };
}

export interface RefreshKnownAgentCardsResult {
  checked: number;
  refreshed: number;
  unchanged: number;
  failed: number;
}

export type AtprotoCardFetch = FetchLike;

function getFetch(fetchFn?: AtprotoCardFetch): AtprotoCardFetch {
  return fetchFn ?? fetch;
}

function getRepoDidFromCardUri(uri: string): string | null {
  const match = uri.match(/^at:\/\/([^/]+)\//);
  return match?.[1] ?? null;
}

export async function resolvePdsEndpoint(
  repoDid: string,
  fetchFn: GuardedFetch,
  signal?: AbortSignal,
): Promise<string> {
  if (!repoDid.startsWith("did:plc:")) {
    throw new Error(`Cannot resolve PDS for unsupported repo DID ${repoDid}`);
  }

  const response = await fetchFn(
    `https://plc.directory/${repoDid}`,
    signal ? { signal } : undefined,
  );
  if (!response.ok) {
    throw new Error(`PLC lookup failed with HTTP ${response.status}`);
  }

  const document = plcDocumentSchema.parse(await response.json());
  const endpoint = document.service?.find(
    (service) => service.id === "#atproto_pds",
  )?.serviceEndpoint;
  if (!endpoint) {
    throw new Error(`PLC document for ${repoDid} has no #atproto_pds service`);
  }
  return endpoint.replace(/\/$/, "");
}

async function fetchBrainCardSnapshot(input: {
  repoDid: string;
  cardUri: string;
  fetchFn: GuardedFetch;
  signal?: AbortSignal;
}): Promise<{
  repoDid: string;
  uri: string;
  cid: string;
  record: AtprotoBrainCardRecord;
}> {
  const repo = getRepoDidFromCardUri(input.cardUri) ?? input.repoDid;
  const pdsEndpoint = await resolvePdsEndpoint(
    repo,
    input.fetchFn,
    input.signal,
  );
  const url = new URL(`${pdsEndpoint}/xrpc/com.atproto.repo.getRecord`);
  url.searchParams.set("repo", repo);
  url.searchParams.set("collection", "ai.rizom.brain.card");
  url.searchParams.set("rkey", "self");

  const response = await input.fetchFn(
    url,
    input.signal ? { signal: input.signal } : undefined,
  );
  if (!response.ok) {
    throw new Error(`Brain card fetch failed with HTTP ${response.status}`);
  }

  const data = pdsRecordResponseSchema.parse(await response.json());
  const parsed = atprotoBrainCardDiscoveredPayloadSchema.parse({
    repoDid: repo,
    uri: data.uri,
    cid: data.cid,
    record: data.value,
  });
  return parsed;
}

async function archiveExpiredStaleCandidate(
  context: AgentContext,
  agent: AgentEntity,
  now: string,
): Promise<void> {
  // The agent was read before a round of network lookups. One whose status
  // changed since, approved by a person for instance, cannot expire, and
  // stays as it is.
  await writeOnCurrent({
    from: agent,
    read: () =>
      context.entityService.getEntity(
        {
          entityType: "agent",
          id: agent.id,
          visibilityScope: internalFullScope(
            "archive a stale agent on its current version",
          ),
        },
        agentEntitySchema,
      ),
    change: (current): AgentEntity | undefined => {
      const expired = standingAfter(current, "expire");
      return expired && { ...current, ...expired, updated: now };
    },
    write: (entity, expectedContentHash) =>
      context.entityService.updateEntity({
        entity,
        options: { expectedContentHash, carriesNoReadContent: true },
      }),
  });
}

export async function refreshKnownAgentCards(
  context: AgentContext,
  fetchFn?: AtprotoCardFetch,
  signal?: AbortSignal,
  now: string = new Date().toISOString(),
  resolveHostname?: ResolveHostname,
): Promise<RefreshKnownAgentCardsResult> {
  const result: RefreshKnownAgentCardsResult = {
    checked: 0,
    refreshed: 0,
    unchanged: 0,
    failed: 0,
  };
  const agents = await context.entityService.listEntities(
    {
      entityType: "agent",
    },
    agentEntitySchema,
  );
  const rawFetch = getFetch(fetchFn);
  const resolvedFetch = createSafePublicFetch({
    fetchFn: rawFetch,
    ...(resolveHostname && { resolveHostname }),
    timeoutMs: 10_000,
    maxResponseBytes: 256 * 1024,
    maxRedirects: 3,
  });
  const store = cardRefreshStore(context);

  for (const agent of agents) {
    const repoDid = agent.metadata.repoDid;
    const cardUri = agent.metadata.cardUri;
    if (!repoDid || !cardUri) continue;

    result.checked += 1;
    const record = (await store.get(agent.id)) ?? {};
    try {
      const snapshot = await fetchBrainCardSnapshot({
        repoDid,
        cardUri,
        fetchFn: resolvedFetch,
        ...(signal && { signal }),
      });
      if (snapshot.cid === record.cid && cardState(record, now) === "fresh") {
        result.unchanged += 1;
        continue;
      }
      await upsertAgentFromCard(context, snapshot, now);
      result.refreshed += 1;
    } catch (error) {
      if (signal?.aborted) throw error;
      await recordFailure(store, agent.id, getErrorMessage(error), now);
      result.failed += 1;
    }
  }

  for (const agent of agents) {
    if (cardState((await store.get(agent.id)) ?? {}, now) === "stale") {
      await archiveExpiredStaleCandidate(context, agent, now);
    }
  }

  return result;
}

/**
 * The directory's answer to the atproto plugin's card events, heard in the
 * main process as the agent-discovery class heard them: a discovered card
 * saves or refreshes its agent and is announced as discovered or refreshed;
 * an unavailable card marks its agents for the refresh loop.
 */
export function registerAtprotoBrainCardHandlers(
  runtime: Pick<ServiceRuntime, "listen">,
  context: AgentContext,
): void {
  runtime.listen(atprotoBrainCardDiscoveredChannel, async ({ payload }) => {
    const result = await upsertAgentFromCard(context, payload);
    if (result.conflict || result.skipped) return;
    const eventPayload = buildEventPayload({
      agent: result.agent,
      repoDid: payload.repoDid,
      uri: payload.uri,
      cid: payload.cid,
      record: payload.record,
    });
    await context.messaging.broadcast(
      result.created
        ? atprotoBrainDiscoveredChannel
        : atprotoBrainCardRefreshedChannel,
      eventPayload,
    );
  });

  runtime.listen(atprotoBrainCardUnavailableChannel, async ({ payload }) => {
    const agents = await context.entityService.listEntities(
      { entityType: "agent" },
      agentEntitySchema,
    );
    const matching = agents.filter(
      (agent) => agent.metadata.repoDid === payload.repoDid,
    );
    const store = cardRefreshStore(context);
    for (const agent of matching) {
      await recordUnavailable(store, agent.id, {
        observedAt: payload.observedAt,
        staleAfter: payload.staleAfter,
        error:
          payload.error ??
          (payload.reason === "deleted"
            ? "ATProto brain card was deleted"
            : "ATProto brain card refresh failed"),
      });
    }
  });
}
