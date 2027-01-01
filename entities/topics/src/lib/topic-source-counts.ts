import type { TopicsPluginConfig } from "../schemas/config";
import type { TopicVote } from "../schemas/votes";
import { freshVote, type SourceRef } from "./topic-extraction-decisions";
import { canonicalTopicSlug, sourceSupport } from "./topic-selection";

export interface TopicSourceCountInput {
  /** The sources to count, with their current content hashes. */
  sources: readonly Pick<SourceRef, "key" | "contentHash">[];
  /** Extraction's votes, by source key. */
  votes: ReadonlyMap<string, TopicVote>;
  /** A slug merged into another topic, by slug. */
  aliases: ReadonlyMap<string, string>;
  /** The votes prompt current votes are cast under. */
  promptVersion: string;
  config: TopicsPluginConfig;
}

export interface TopicSourceCounts {
  /** Sources supporting each topic slug, merged slugs folded into the topic that absorbed them. */
  bySlug: Map<string, number>;
  /** Sources with no fresh vote: not yet read under their content and the current prompt. */
  unattributed: number;
}

export interface TopicSources {
  /** The keys of the sources supporting each topic slug, in source order. */
  bySlug: Map<string, string[]>;
  /** Sources with no fresh vote: not yet read under their content and the current prompt. */
  unattributed: number;
}

/**
 * Which sources support each topic, read as extraction reads them: a
 * source supports each topic its fresh vote supports at or above the
 * minimum relevance, after merged slugs are folded in.
 */
function visitTopicSources(
  { sources, votes, aliases, promptVersion, config }: TopicSourceCountInput,
  add: (slug: string, key: string) => void,
): number {
  const ledger = {
    votes,
    promptVersion,
    visibility: config.extractionVisibility,
  };
  const seen = new Set<string>();
  let unattributed = 0;
  for (const source of sources) {
    const vote = freshVote(ledger, source);
    if (!vote) {
      unattributed++;
      continue;
    }
    seen.clear();
    for (const support of sourceSupport(vote)) {
      if (support.relevanceScore < config.minRelevanceScore) continue;
      const slug = canonicalTopicSlug(support.slug, aliases);
      if (seen.has(slug)) continue;
      seen.add(slug);
      add(slug, source.key);
    }
  }
  return unattributed;
}

export function topicSourcesBySlug(input: TopicSourceCountInput): TopicSources {
  const bySlug = new Map<string, string[]>();
  const unattributed = visitTopicSources(input, (slug, key) => {
    const keys = bySlug.get(slug);
    if (keys) keys.push(key);
    else bySlug.set(slug, [key]);
  });
  return { bySlug, unattributed };
}

/** How many sources support each topic, as {@link topicSourcesBySlug} reads them. */
export function countTopicSources(
  input: TopicSourceCountInput,
): TopicSourceCounts {
  const bySlug = new Map<string, number>();
  const unattributed = visitTopicSources(input, (slug) => {
    bySlug.set(slug, (bySlug.get(slug) ?? 0) + 1);
  });
  return { bySlug, unattributed };
}
