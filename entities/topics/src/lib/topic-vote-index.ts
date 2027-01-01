import type {
  ClassRuntimeState,
  ClassRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import { computeContentHash } from "@brains/utils/hash";
import { compareIds } from "@brains/utils/sort";
import { z } from "@brains/utils/zod";
import { topicVoteSchema, type TopicVote } from "../schemas/votes";

/** Index every proposed or supported name. Relevance, aliases, visibility
 * and the current content hash are all evaluated at read time. */
function slugs(vote: TopicVote | null): Set<string> {
  const names = new Set(vote?.supported.map(({ slug }) => slug));
  if (vote?.proposal) names.add(vote.proposal.slug);
  return names;
}

const SCAN_SIZE = 1000;
// Only the backfill writes these pages. A live edit need only rewrite the
// one page where the old source occurred.
const PAGE_SIZE = 500;
const memberSchema = z.object({ slug: z.string(), key: z.string() });
type Member = z.output<typeof memberSchema>;

/** Fixed-width, ordered, and within the state store's key limit even when a
 * source key already fills that limit. */
function position(slug: string, key: string): string {
  return computeContentHash(slug) + ":" + computeContentHash(key);
}

/**
 * Each slug has its own range of the runtime store's (namespace, key) index.
 * The vote remains authoritative. The single leased extraction writer adds
 * candidates before publishing a vote, and removes them only after retiring
 * the vote. Readers can encounter extra candidates during a change, never
 * treat a candidate as evidence of membership, and never need the full ledger.
 */
export class TopicVoteIndex {
  private readonly state: ClassRuntimeState;
  private readonly votes: ClassRuntimeStateStore<TopicVote>;
  private readonly members: ClassRuntimeStateStore<Member[]>;
  private readonly pending: ClassRuntimeStateStore<string[]>;

  constructor(state: ClassRuntimeState) {
    this.state = state;
    this.votes = state.scoped({
      namespace: "topics.votes",
      schema: topicVoteSchema,
    });
    this.members = state.scoped({
      namespace: "topics.members",
      schema: z.array(memberSchema),
    });
    this.pending = state.scoped({
      namespace: "topics.member-changes",
      schema: z.array(z.string()),
    });
  }

  /** Backfill once on the web process before it serves membership requests.
   * Sort existing candidates by topic and source, then persist bounded pages.
   * Even a corpus of entirely distinct proposals takes one write per page.
   * Each boundary sorts immediately after the last position on its page.
   * Later writes have a separate range, safe to keep across a retry. */
  async backfill(): Promise<void> {
    const migrations = this.state.scoped({
      namespace: "topics.migrations",
      schema: z.literal(true),
    });
    const marker = "member-index";
    if (await migrations.has(marker)) return;
    // Most sources support the same few topics. Hash each distinct name
    // once, and each source once even when it supports several names.
    const groups = new Map<
      string,
      { digest: string; sources: { key: string; digest: string }[] }
    >();
    let afterKey: string | undefined;
    for (;;) {
      const page = await this.votes.list({ afterKey, limit: SCAN_SIZE });
      for (const { key, value } of page) {
        const names = slugs(value);
        if (!names.size) continue;
        const source = { key, digest: computeContentHash(key) };
        for (const slug of names) {
          const group = groups.get(slug);
          if (group) group.sources.push(source);
          else
            groups.set(slug, {
              digest: computeContentHash(slug),
              sources: [source],
            });
        }
      }
      if (page.length < SCAN_SIZE) break;
      afterKey = page.at(-1)?.key;
    }
    await this.members.clear({ keyPrefix: "base:" });
    let page: Member[] = [];
    for (const [slug, group] of [...groups].sort(([, a], [, b]) =>
      compareIds(a.digest, b.digest),
    )) {
      for (const source of group.sources.sort((a, b) =>
        compareIds(a.digest, b.digest),
      )) {
        page.push({ slug, key: source.key });
        if (page.length === PAGE_SIZE) {
          await this.writeBasePage(page);
          page = [];
        }
      }
    }
    await this.writeBasePage(page);
    await migrations.setIfNotExists(marker, true);
  }

  private async writeBasePage(page: Member[]): Promise<void> {
    const last = page.at(-1);
    if (last)
      await this.members.set(
        "base:" + position(last.slug, last.key) + "~",
        page,
      );
  }

  private async add(slug: string, key: string): Promise<void> {
    await this.members.setIfNotExists("live:" + position(slug, key), [
      { slug, key },
    ]);
  }

  private async remove(slug: string, key: string): Promise<void> {
    const at = position(slug, key);
    await this.members.delete("live:" + at);
    // One seek reaches the only backfilled page that could hold this entry.
    const [page] = await this.members.list({
      afterKey: "base:" + at,
      limit: 1,
    });
    if (!page?.key.startsWith("base:")) return;
    const remaining = page.value.filter(
      (member) => member.slug !== slug || member.key !== key,
    );
    if (remaining.length === page.value.length) return;
    if (!remaining.length) await this.members.delete(page.key);
    else if (
      !(await this.members.compareAndSet(page.key, page.value, remaining))
    ) {
      throw new Error("Topic member page changed during removal");
    }
  }

  /** Repair interrupted edits while holding the extraction lease. */
  async repair(): Promise<void> {
    for (const { key, value } of await this.pending.list()) {
      const current = slugs(await this.votes.get(key));
      for (const slug of value) {
        if (current.has(slug)) await this.add(slug, key);
        else await this.remove(slug, key);
      }
      await this.pending.delete(key);
    }
  }

  get(key: string): Promise<TopicVote | null> {
    return this.votes.get(key);
  }

  list(
    options?: Parameters<ClassRuntimeStateStore<TopicVote>["list"]>[0],
  ): ReturnType<ClassRuntimeStateStore<TopicVote>["list"]> {
    return this.votes.list(options);
  }

  async set(key: string, vote: TopicVote): Promise<void> {
    await this.replace(key, vote);
  }

  async delete(key: string): Promise<void> {
    await this.replace(key, null);
  }

  /** A quiet rewrite changes only a hash, so the indexed names stay put. */
  async restate(
    key: string,
    vote: TopicVote,
    contentHash: string,
  ): Promise<void> {
    await this.votes.compareAndSet(key, vote, { ...vote, contentHash });
  }

  private async replace(key: string, vote: TopicVote | null): Promise<void> {
    const before = slugs(await this.votes.get(key));
    const after = slugs(vote);
    const added = [...after].filter((slug) => !before.has(slug));
    const removed = [...before].filter((slug) => !after.has(slug));
    const changed = [...added, ...removed];
    if (changed.length) await this.pending.set(key, changed);
    for (const slug of added) await this.add(slug, key);
    if (vote) await this.votes.set(key, vote);
    else await this.votes.delete(key);
    for (const slug of removed) await this.remove(slug, key);
    if (changed.length) await this.pending.delete(key);
  }

  async *candidateKeys(slug: string): AsyncGenerator<string> {
    const digest = computeContentHash(slug);
    // The last base page may end on a later topic. Check its actual names
    // before stopping at the boundary. Live pages each hold one candidate.
    for (const range of ["base:", "live:"]) {
      const prefix = range + digest;
      const limit = range === "base:" ? 1 : PAGE_SIZE;
      let afterKey = prefix;
      for (;;) {
        const page = await this.members.list({ afterKey, limit });
        for (const row of page) {
          if (!row.key.startsWith(range)) break;
          for (const member of row.value)
            if (member.slug === slug) yield member.key;
        }
        const last = page.at(-1);
        if (!last?.key.startsWith(prefix) || page.length < limit) break;
        afterKey = last.key;
      }
    }
  }
}
