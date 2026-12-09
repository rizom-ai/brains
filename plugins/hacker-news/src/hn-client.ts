import { z } from "@brains/utils/zod";

const BASE = "https://hn.algolia.com/api/v1";

/** The most result pages one search reads, a hundred hits each. */
const MAX_PAGES = 5;

export type HnFetch = (url: string) => Promise<Response>;

/** A story hit: its HN id, its link and when it was posted. */
export interface StoryHit {
  readonly objectID: string;
  readonly url?: string | null | undefined;
  readonly created_at_i: number;
}

const storyHitSchema: z.ZodType<StoryHit> = z.object({
  objectID: z.string(),
  url: z.string().nullish(),
  created_at_i: z.number().int(),
});

/** A comment hit: its story, its markup and when it was posted. */
export interface CommentHit {
  readonly objectID: string;
  readonly story_id?: number | null | undefined;
  readonly comment_text?: string | null | undefined;
  readonly created_at_i: number;
}

const commentHitSchema: z.ZodType<CommentHit> = z.object({
  objectID: z.string(),
  story_id: z.number().int().nullish(),
  comment_text: z.string().nullish(),
  created_at_i: z.number().int(),
});

const searchPageSchema: z.ZodType<{ hits: unknown[]; nbPages: number }> =
  z.object({
    hits: z.array(z.unknown()),
    nbPages: z.number().int().nonnegative(),
  });

/** An HN item and its replies, as Algolia returns a thread. */
export interface HnItem {
  readonly id: number;
  readonly title?: string | null | undefined;
  readonly url?: string | null | undefined;
  readonly author?: string | null | undefined;
  readonly points?: number | null | undefined;
  readonly created_at: string;
  readonly text?: string | null | undefined;
  readonly children: readonly HnItem[];
}

const itemSchema: z.ZodType<HnItem> = z.lazy(() =>
  z.object({
    id: z.number().int(),
    title: z.string().nullish(),
    url: z.string().nullish(),
    author: z.string().nullish(),
    points: z.number().int().nullish(),
    created_at: z.iso.datetime(),
    text: z.string().nullish(),
    children: z.array(itemSchema),
  }),
);

export interface HnClientDeps {
  readonly fetch?: HnFetch | undefined;
}

/**
 * Hacker News through Algolia's search API: no key, read-only. Searches
 * read newest first and stop at a few pages; a thread is read whole.
 */
export class HnClient {
  private readonly fetch: HnFetch;

  constructor(deps: HnClientDeps = {}) {
    this.fetch = deps.fetch ?? ((url): Promise<Response> => fetch(url));
  }

  /** Stories whose link names the domain, created after `since` (seconds). */
  async storiesLinking(domain: string, since: number): Promise<StoryHit[]> {
    const hits = await this.search(
      { query: domain, restrictSearchableAttributes: "url", tags: "story" },
      since,
    );
    return hits.map((hit) => storyHitSchema.parse(hit));
  }

  /** Comments that mention the domain, created after `since` (seconds). */
  async commentsMentioning(
    domain: string,
    since: number,
  ): Promise<CommentHit[]> {
    const hits = await this.search(
      { query: `"${domain}"`, tags: "comment" },
      since,
    );
    return hits.map((hit) => commentHitSchema.parse(hit));
  }

  /** A thread with all its replies. */
  async item(id: string): Promise<HnItem> {
    return itemSchema.parse(await this.json(`${BASE}/items/${id}`));
  }

  private async search(
    params: Record<string, string>,
    since: number,
    page = 0,
  ): Promise<unknown[]> {
    const query = new URLSearchParams({
      ...params,
      hitsPerPage: "100",
      numericFilters: `created_at_i>${since}`,
      page: String(page),
    });
    const result = searchPageSchema.parse(
      await this.json(`${BASE}/search_by_date?${query.toString()}`),
    );
    const next = page + 1;
    if (next >= result.nbPages || next >= MAX_PAGES) return result.hits;
    return [...result.hits, ...(await this.search(params, since, next))];
  }

  private async json(url: string): Promise<unknown> {
    const response = await this.fetch(url);
    if (!response.ok) {
      throw new Error(`Hacker News search answered ${response.status}`);
    }
    return response.json();
  }
}
