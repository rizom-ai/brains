import type { DiscussionObservation } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { HnClient, HnItem } from "./hn-client";
import { hostMatches, matchedLinkIn } from "./matching";

const DAY = 86_400;
/** Younger threads are read again on every check. */
const LIVE_FOR = 7 * DAY;
/** Then daily, until this age; after that they are left alone. */
const FOLLOW_FOR = 28 * DAY;
/** Hits can reach the index late; each search reaches back this far. */
const OVERLAP = 3_600;

interface ThreadState {
  readonly createdAt: number;
  readonly refreshedAt: number;
  readonly matchedUrl: string;
  readonly signature?: string | undefined;
}

const threadStateSchema: z.ZodType<ThreadState> = z.object({
  /** When the thread was posted, in seconds. */
  createdAt: z.number().int(),
  /** When it was last read and handed over, in seconds; 0 before that. */
  refreshedAt: z.number().int(),
  matchedUrl: z.string(),
  /** What was last handed over and acknowledged; none before that. */
  signature: z.string().optional(),
});

export interface PollerState {
  readonly cursor: number;
  readonly threads: Readonly<Record<string, ThreadState>>;
}

export const pollerStateSchema: z.ZodType<PollerState> = z.object({
  /** Searches ask for hits created after this, in seconds. */
  cursor: z.number().int().nonnegative(),
  /** Every thread found so far, by its HN id. */
  threads: z.record(z.string(), threadStateSchema),
});

const STATE_KEY = "poller";

export interface PollerDeps {
  readonly client: HnClient;
  readonly domains: readonly string[];
  readonly state: {
    get(key: string): Promise<PollerState | null>;
    set(key: string, value: PollerState): Promise<void>;
  };
  /** Hands an observation to the discussions owner; true when it was kept. */
  readonly send: (observation: DiscussionObservation) => Promise<boolean>;
  /** Now, in seconds. */
  readonly now?: () => number;
}

interface Found {
  readonly id: string;
  readonly createdAt: number;
  readonly matchedUrl: string;
}

/** Every reply under an item that still has an author: deleted ones do not count. */
function repliesOf(item: HnItem): HnItem[] {
  return item.children.flatMap((child) => [
    ...(child.author ? [child] : []),
    ...repliesOf(child),
  ]);
}

/** The thread's title; HN items can have an empty one. */
function titleOf(id: string, item: HnItem): string {
  const title = item.title?.trim() ?? "";
  return title.length > 0 ? title : `Hacker News item ${id}`;
}

/** A thread as the discussions owner should see it. */
export function observationOf(
  id: string,
  item: HnItem,
  matchedUrl: string,
): DiscussionObservation {
  const replies = repliesOf(item);
  const latest = replies
    .map((reply) => reply.created_at)
    .sort()
    .at(-1);
  return {
    source: "hacker-news",
    sourceName: "Hacker News",
    externalId: id,
    url: `https://news.ycombinator.com/item?id=${id}`,
    title: titleOf(id, item),
    ...(item.author ? { author: item.author } : {}),
    matchedUrl,
    createdAt: item.created_at,
    ...(typeof item.points === "number" ? { points: item.points } : {}),
    commentCount: replies.length,
    ...(latest !== undefined ? { latestCommentAt: latest } : {}),
  };
}

/** What changes when a thread changes: the observation as a string. */
const signatureOf = (observation: DiscussionObservation): string =>
  JSON.stringify([
    observation.title,
    observation.points,
    observation.commentCount,
    observation.latestCommentAt,
  ]);

/**
 * Watches Hacker News for threads that link to the brain's domains: each
 * check searches stories and comments newer than its cursor, then reads
 * every thread that is due (new ones and young ones every check, older
 * ones daily, until four weeks) and hands over those that changed. The
 * cursor advances only when every search succeeded; a thread whose
 * handover was not acknowledged is handed over again next time.
 */
export class HnPoller {
  private readonly deps: PollerDeps;

  constructor(deps: PollerDeps) {
    this.deps = deps;
  }

  async tick(): Promise<void> {
    const now = this.deps.now?.() ?? Math.floor(Date.now() / 1000);
    const stored = (await this.deps.state.get(STATE_KEY)) ?? {
      cursor: 0,
      threads: {},
    };
    const found = await this.search(stored.cursor);
    const threads = found.reduce<Record<string, ThreadState>>(
      (known, hit) =>
        known[hit.id]
          ? known
          : {
              ...known,
              [hit.id]: {
                createdAt: hit.createdAt,
                refreshedAt: 0,
                matchedUrl: hit.matchedUrl,
              },
            },
      stored.threads,
    );
    const refreshed = await this.refreshDue(threads, now);
    const newest = Math.max(0, ...found.map((hit) => hit.createdAt));
    await this.deps.state.set(STATE_KEY, {
      cursor: Math.max(stored.cursor, newest - OVERLAP),
      threads: { ...threads, ...refreshed },
    });
  }

  private async search(since: number): Promise<Found[]> {
    const { client, domains } = this.deps;
    const perDomain = await Promise.all(
      domains.map(async (domain): Promise<Found[]> => {
        const [stories, comments] = await Promise.all([
          client.storiesLinking(domain, since),
          client.commentsMentioning(domain, since),
        ]);
        return [
          ...stories.flatMap((hit): Found[] =>
            hit.url && hostMatches(hit.url, domains)
              ? [
                  {
                    id: hit.objectID,
                    createdAt: hit.created_at_i,
                    matchedUrl: hit.url,
                  },
                ]
              : [],
          ),
          ...comments.flatMap((hit): Found[] => {
            const link = matchedLinkIn(hit.comment_text ?? "", domains);
            return link && hit.story_id
              ? [
                  {
                    id: String(hit.story_id),
                    createdAt: hit.created_at_i,
                    matchedUrl: link,
                  },
                ]
              : [];
          }),
        ];
      }),
    );
    return perDomain.flat();
  }

  private isDue(thread: ThreadState, now: number): boolean {
    if (thread.signature === undefined) return true;
    const age = now - thread.createdAt;
    if (age < LIVE_FOR) return true;
    if (age < FOLLOW_FOR) return now - thread.refreshedAt >= DAY;
    return false;
  }

  /** The due threads read again, one after another, as they stand after. */
  private async refreshDue(
    threads: Record<string, ThreadState>,
    now: number,
  ): Promise<Record<string, ThreadState>> {
    const due = Object.entries(threads).filter(([, thread]) =>
      this.isDue(thread, now),
    );
    return due.reduce<Promise<Record<string, ThreadState>>>(
      async (done, [id, thread]) => ({
        ...(await done),
        [id]: await this.refresh(id, thread, now),
      }),
      Promise.resolve({}),
    );
  }

  private async refresh(
    id: string,
    thread: ThreadState,
    now: number,
  ): Promise<ThreadState> {
    const item = await this.deps.client.item(id).catch(() => undefined);
    if (!item) return thread;
    const observation = observationOf(id, item, thread.matchedUrl);
    const signature = signatureOf(observation);
    // A thread found through a comment is as old as its story.
    const posted = {
      ...thread,
      createdAt: Math.floor(Date.parse(item.created_at) / 1000),
    };
    if (signature === thread.signature) return { ...posted, refreshedAt: now };
    const kept = await this.deps.send(observation).catch(() => false);
    return kept ? { ...posted, refreshedAt: now, signature } : posted;
  }
}
