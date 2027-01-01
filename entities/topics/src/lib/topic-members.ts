import type { collectionMembersContract } from "@brains/contracts";
import { compareIds } from "@brains/utils/sort";
import { generateIdFromText } from "@brains/utils/string-utils";
import type { z } from "@brains/utils/zod";
import { TOPIC_ENTITY_TYPE } from "./constants";
import { chunk, sourceKey } from "./topic-extraction-decisions";
import {
  topicVotePromptVersion,
  type TopicExtractionDeps,
} from "./topic-extraction-run";
import { getTopicTitle } from "./topic-presenter";
import { canonicalTopicSlug } from "./topic-selection";
import { topicSourcesBySlug } from "./topic-source-counts";
import { isTopicSourceEligible, topicSourceTypes } from "./topic-source-policy";
import { readAliases } from "./topic-standings";
import { sourceScope } from "./topic-visible-sources";

type MembersContract = typeof collectionMembersContract;
type MembersRequest = z.output<MembersContract["schema"]>;
type MembersResponse = z.input<MembersContract["response"]>;
type Membership = Pick<
  TopicExtractionDeps,
  "context" | "config" | "stores" | "topics"
>;

interface Member {
  entityType: string;
  id: string;
  updated: string;
}

interface Members {
  counts: Map<string, number>;
  rows: Member[];
}

// Exact entity and vote lookups each accept up to 500 keys.
const LOOKUP_SIZE = 500;

/** Read each candidate once, even if it supports several requested topics
 * or votes for a name as well as one that was merged into it. */
async function candidatesByType(
  { stores, context, config }: Membership,
  requested: ReadonlySet<string>,
  aliases: ReadonlyMap<string, string>,
  memberTypes: readonly string[],
): Promise<Map<string, Set<string>>> {
  const types = new Set(
    topicSourceTypes(context.entityService, config).filter((type) =>
      memberTypes.includes(type),
    ),
  );
  const slugs = new Set(requested);
  for (const slug of aliases.keys()) {
    if (requested.has(canonicalTopicSlug(slug, aliases))) slugs.add(slug);
  }
  const candidates = new Map<string, Set<string>>();
  if (!types.size) return candidates;
  for (const slug of slugs) {
    for await (const key of stores.votes.candidateKeys(slug)) {
      // Only the first colon separates the type from the ID.
      const at = key.indexOf(":");
      const type = key.slice(0, at);
      if (at < 1 || at === key.length - 1 || !types.has(type)) continue;
      const ids = candidates.get(type) ?? new Set<string>();
      ids.add(key.slice(at + 1));
      candidates.set(type, ids);
    }
  }
  return candidates;
}

/** Recheck the current votes and the reader's scope against the current
 * entities. A deleted, edited or unpublished source stops counting at once. */
async function visibleMembers(
  request: MembersRequest,
  deps: Membership,
  bySlug: Map<string, Members>,
): Promise<void> {
  const { context, config, stores, topics } = deps;
  const [aliases, promptVersion] = await Promise.all([
    readAliases({
      topics,
      visibility: config.extractionVisibility,
      aliases: stores.aliases,
    }),
    topicVotePromptVersion(context),
  ]);
  const candidates = await candidatesByType(
    deps,
    new Set(bySlug.keys()),
    aliases,
    request.memberTypes,
  );
  const scope = sourceScope(request.visibilityScope);
  for (const [entityType, ids] of candidates) {
    // The index yields keys in hash order. Keep nearby IDs in the same
    // SQLite reads, then rank the visible results by update time as usual.
    for (const page of chunk([...ids].sort(), LOOKUP_SIZE)) {
      const [entities, votes] = await Promise.all([
        context.entityService.listEntities({
          entityType,
          options: {
            ...scope,
            source: true,
            filter: { ...scope.filter, ids: page },
          },
        }),
        stores.votes.list({
          keys: page.map((id) => sourceKey({ entityType, id })),
        }),
      ]);
      const sources = entities.filter((source) =>
        isTopicSourceEligible(source, config),
      );
      const current = request.page
        ? new Map(sources.map((source) => [sourceKey(source), source]))
        : undefined;
      const supported = topicSourcesBySlug({
        sources: sources.map((source) => ({
          key: sourceKey(source),
          contentHash: source.contentHash,
        })),
        votes: new Map(votes.map(({ key, value }) => [key, value])),
        aliases,
        promptVersion,
        config,
      });
      for (const [slug, keys] of supported.bySlug) {
        const members = bySlug.get(slug);
        if (!members) continue;
        members.counts.set(
          entityType,
          (members.counts.get(entityType) ?? 0) + keys.length,
        );
        if (!request.page || !current) continue;
        for (const key of keys) {
          const source = current.get(key);
          if (source)
            members.rows.push({
              entityType,
              id: source.id,
              updated: source.updated,
            });
        }
        // A later batch can only push these older rows farther down the
        // list. Bound retained rows for early pages of popular topics.
        const keep = request.page.offset + request.page.limit;
        if (members.rows.length >= Math.max(LOOKUP_SIZE, keep) * 2) {
          members.rows.sort(newestFirst);
          members.rows.length = keep;
        }
      }
    }
  }
}

function newestFirst(a: Member, b: Member): number {
  return (
    compareIds(b.updated, a.updated) ||
    compareIds(a.entityType, b.entityType) ||
    compareIds(a.id, b.id)
  );
}

/** Count the whole visible collection. Page only after ordering all types. */
export async function answerTopicMembers(
  request: MembersRequest,
  deps: Membership,
): Promise<MembersResponse> {
  if (request.entityType !== TOPIC_ENTITY_TYPE) return { collections: [] };
  const { ids, visibilityScope, page } = request;
  const topics = await deps.context.entityService.listEntities({
    entityType: TOPIC_ENTITY_TYPE,
    options: { filter: { visibilityScope, ids } },
  });
  if (!topics.length) return { collections: [] };
  const bySlug = new Map<string, Members>();
  const selected = topics.map((topic) => {
    const slug = generateIdFromText(getTopicTitle(topic));
    const members = bySlug.get(slug) ?? {
      counts: new Map<string, number>(),
      rows: [],
    };
    bySlug.set(slug, members);
    return { id: topic.id, ...members };
  });
  await visibleMembers(request, deps, bySlug);
  return {
    collections: selected.map(({ id, counts, rows }) => ({
      id,
      counts: [...counts]
        .sort(([a], [b]) => compareIds(a, b))
        .map(([entityType, count]) => ({ entityType, count })),
      members: page
        ? rows
            .sort(newestFirst)
            .slice(page.offset, page.offset + page.limit)
            .map(({ entityType, id }) => ({ entityType, id }))
        : [],
    })),
  };
}
