import { writeOnCurrent } from "@brains/utils/write-on-current";
import {
  agentFromMarkdown,
  parseAgentEntity,
  rewriteAgentContent,
} from "../lib/agent-content";
import { createSafePublicFetch } from "@brains/utils/safe-public-fetch";
import { z } from "@brains/utils/zod";
import { AGENT_ENTITY_TYPE } from "../lib/constants";
import { buildAgentFromCard } from "../lib/build-agent-content";
import { extractDomain } from "../lib/extract-domain";
import { agentEntitySchema } from "../schemas/agent";
import { getErrorMessage } from "@brains/utils/error";
import {
  DEFAULT_AGENT_CARD_TIMEOUT_MS,
  fetchVerifiedAgentCard,
  internalFullScope,
  type Tool,
  type ToolResponse,
} from "@brains/sdk/internal/service-runtime";
import type { AgentContext, AgentNetwork } from "../lib/agent-context";

const agentScanDirectoriesInputSchema = z.object({});

export type AgentScanContext = Pick<
  AgentContext,
  "entityService" | "permissions" | "domain"
>;

export interface AgentScanDirectoriesResult {
  peersScanned: number;
  unreachablePeers: number;
  created: number;
  updated: number;
  alreadyKnown: number;
  unverified: number;
  createdDomains: string[];
  introducingPeers: string[];
  observedAt: string;
}

/**
 * What one scan takes from what peers list, so no directory can make an
 * unbounded number of sightings: the first entries of each peer's
 * directory, and as many new agents, their cards checked and saved, as the
 * sightings Inbox lists. New agents past that wait for a later scan.
 */
const MAX_DIRECTORY_ENTRIES = 100;
const MAX_NEW_SIGHTINGS_PER_SCAN = 100;

/** A directory names agents by name and URL; a few hundred fit in this. */
const DIRECTORY_MAX_BYTES = 256 * 1024;
const DIRECTORY_MAX_REDIRECTS = 3;

const remoteDirectorySchema = z.object({
  agents: z.array(z.object({ name: z.string(), url: z.string() })),
});

/**
 * A peer whose directory takes longer than an Agent Card would is
 * unreachable, and so is one on a private address, or redirecting to one.
 */
async function fetchAgentDirectory(
  domain: string,
  network: AgentNetwork,
  signal?: AbortSignal,
): Promise<z.infer<typeof remoteDirectorySchema> | null> {
  const url = `https://${domain}/.well-known/agent-directory.json`;
  const timeout = AbortSignal.timeout(DEFAULT_AGENT_CARD_TIMEOUT_MS);
  const publicFetch = createSafePublicFetch({
    fetchFn: network.fetch,
    resolveHostname: network.resolveHostname,
    timeoutMs: DEFAULT_AGENT_CARD_TIMEOUT_MS,
    maxResponseBytes: DIRECTORY_MAX_BYTES,
    maxRedirects: DIRECTORY_MAX_REDIRECTS,
  });
  try {
    const response = await publicFetch(url, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) return null;

    const parsed = remoteDirectorySchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    if (signal?.aborted) throw signal.reason;
    return null;
  }
}

export async function scanAgentDirectories(
  context: AgentScanContext,
  network: AgentNetwork = {},
  signal?: AbortSignal,
): Promise<AgentScanDirectoriesResult> {
  // Every saved agent, so a sighting already saved at any visibility is
  // known rather than created again.
  const allAgents = await context.entityService.listEntities(
    {
      entityType: AGENT_ENTITY_TYPE,
      options: {
        filter: {
          visibilityScope: internalFullScope(
            "the directory scan tells new sightings from saved agents; it saves only public sightings naming public peers",
          ),
        },
      },
    },
    agentEntitySchema,
  );
  // Only public peers are walked: a sighting is saved public and names the
  // peers that introduced it.
  const peers = allAgents.filter(
    (agent) =>
      agent.visibility === "public" && agent.metadata.status === "approved",
  );
  const selfDomain = context.domain?.toLowerCase();

  // Aggregate across all directories first so an agent reported by
  // several peers is upserted once, with its full set of introducers.
  const introducersByDomain = new Map<string, Set<string>>();
  let unreachablePeers = 0;
  for (const peer of peers) {
    signal?.throwIfAborted();
    const directory = await fetchAgentDirectory(peer.id, network, signal);
    if (!directory) {
      unreachablePeers += 1;
      continue;
    }
    for (const entry of directory.agents.slice(0, MAX_DIRECTORY_ENTRIES)) {
      const domain = extractDomain(entry.url).toLowerCase();
      if (!domain || domain === selfDomain || domain === peer.id) continue;
      const introducers = introducersByDomain.get(domain) ?? new Set();
      introducers.add(peer.id);
      introducersByDomain.set(domain, introducers);
    }
  }

  const agentsById = new Map(allAgents.map((agent) => [agent.id, agent]));
  const now = new Date().toISOString();
  const createdDomains: string[] = [];
  const introducingPeers = new Set<string>();
  let created = 0;
  let updated = 0;
  let alreadyKnown = 0;
  let unverified = 0;

  for (const [domain, introducers] of introducersByDomain) {
    signal?.throwIfAborted();
    const existing = agentsById.get(domain);
    if (existing) {
      // Saved above public: known, and left as it was saved.
      if (existing.visibility !== "public") {
        alreadyKnown += 1;
        continue;
      }
      const parsed = parseAgentEntity(existing);
      const { frontmatter } = parsed;
      const prior = frontmatter.introducedBy ?? [];
      // Only sightings accumulate introducers. Agents known first-hand
      // (connected, or discovered via ATProto) don't gain provenance
      // from peer reports — how we already know them stands.
      if (frontmatter.status !== "discovered" || prior.length === 0) {
        alreadyKnown += 1;
        continue;
      }
      if ([...introducers].every((id) => prior.includes(id))) continue;

      // The agent was read before the directories were fetched. Over a
      // version that changed since, the introducers are merged into that
      // one; an agent no longer a public sighting is left as it is.
      const outcome = await writeOnCurrent({
        from: existing,
        read: () =>
          context.entityService.getEntity(
            {
              entityType: AGENT_ENTITY_TYPE,
              id: domain,
              visibilityScope: internalFullScope(
                "merge introducers into a sighting on its current version",
              ),
            },
            agentEntitySchema,
          ),
        change: (current) => {
          const currentParsed = parseAgentEntity(current);
          const known = currentParsed.frontmatter.introducedBy ?? [];
          const merged = [
            ...known,
            ...[...introducers].filter((id) => !known.includes(id)),
          ];
          if (
            current.visibility !== "public" ||
            currentParsed.frontmatter.status !== "discovered" ||
            known.length === 0 ||
            merged.length === known.length
          )
            return undefined;
          return {
            ...current,
            content: rewriteAgentContent(currentParsed, {
              introducedBy: merged,
            }),
            updated: now,
          };
        },
        write: (entity, expectedContentHash) =>
          context.entityService.updateEntity({
            entity,
            options: { expectedContentHash, carriesNoReadContent: true },
          }),
      });
      if (outcome === "written") updated += 1;
      continue;
    }

    if (created + unverified >= MAX_NEW_SIGHTINGS_PER_SCAN) continue;

    // The pointee's own card is the source of truth — the peer only
    // vouches that it exists. A card naming another host is no proof.
    const verified = await fetchVerifiedAgentCard(domain, {
      fetch: network.fetch ?? globalThis.fetch,
      resolveHostname: network.resolveHostname,
      signal,
    });
    if (!verified.ok) {
      unverified += 1;
      continue;
    }

    const built = buildAgentFromCard(verified.card, {
      status: "discovered",
      provenance: { introducedBy: [...introducers], hops: 2 },
    });
    const parsedContent = agentFromMarkdown(built.content);
    await context.entityService.createEntity({
      entity: {
        id: domain,
        entityType: AGENT_ENTITY_TYPE,
        content: built.content,
        metadata: { ...parsedContent.metadata, ...built.metadata },
        visibility: "public",
        created: now,
        updated: now,
      },
      options: { carriesNoReadContent: true },
    });
    created += 1;
    createdDomains.push(domain);
    for (const introducer of introducers) introducingPeers.add(introducer);
  }

  return {
    peersScanned: peers.length,
    unreachablePeers,
    created,
    updated,
    alreadyKnown,
    unverified,
    createdDomains,
    introducingPeers: [...introducingPeers],
    observedAt: now,
  };
}

export function createAgentScanDirectoriesTool(
  context: AgentScanContext,
  network: AgentNetwork = {},
): Tool {
  return {
    name: "agent_scan_directories",
    description:
      "Walk each approved agent's public directory at /.well-known/agent-directory.json and record second-order sightings: agents your peers list that you are not connected to. A sighting is saved as a discovered agent with provenance (which peers introduced it, hop count) and data from its own verified Agent Card. Re-scanning is idempotent: connected agents are skipped and repeat sightings only merge new introducers. Never approves anything; approve saved contacts with agent_set_standing.",
    inputSchema: agentScanDirectoriesInputSchema.shape,
    visibility: "trusted",
    sideEffects: "external",
    handler: async (rawInput, toolContext): Promise<ToolResponse> => {
      const parsed = agentScanDirectoriesInputSchema.safeParse(rawInput);
      if (!parsed.success) {
        return {
          success: false,
          error: `Invalid input: ${parsed.error.message}`,
        };
      }

      try {
        context.permissions.assertEntityActionAllowed(
          AGENT_ENTITY_TYPE,
          "create",
          toolContext,
        );
      } catch (error) {
        return {
          success: false,
          error: getErrorMessage(error),
        };
      }

      const result = await scanAgentDirectories(
        context,
        network,
        toolContext.signal,
      );
      return {
        success: true,
        data: {
          peersScanned: result.peersScanned,
          unreachablePeers: result.unreachablePeers,
          created: result.created,
          updated: result.updated,
          alreadyKnown: result.alreadyKnown,
          unverified: result.unverified,
        },
      };
    },
  };
}
