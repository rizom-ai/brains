import { describe, expect, it } from "bun:test";
import type { DiscussionObservation } from "@brains/contracts";
import { HnClient, type HnFetch } from "../src/hn-client";
import { HnPoller, type PollerState } from "../src/poller";

const DAY = 86_400;
const NOW = Date.parse("2026-12-09T17:00:00Z") / 1000;
const iso = (seconds: number): string => new Date(seconds * 1000).toISOString();

interface Item {
  id: number;
  type?: string;
  title?: string | null;
  url?: string | null;
  author?: string | null;
  points?: number | null;
  created_at: string;
  text?: string | null;
  children: Item[];
}

const comment = (id: number, at: number, children: Item[] = []): Item => ({
  id,
  type: "comment",
  author: `user${id}`,
  created_at: iso(at),
  text: `Comment ${id}`,
  children,
});

/** A fake Algolia: searches answer from the hits given, items from the tree. */
function fakeHn(options: {
  stories?: Record<string, unknown>[];
  comments?: Record<string, unknown>[];
  items?: Record<number, Item>;
  failSearch?: boolean;
}): { fetch: HnFetch; urls: string[] } {
  const urls: string[] = [];
  const fetch: HnFetch = async (url) => {
    urls.push(url);
    if (url.includes("/search_by_date")) {
      if (options.failSearch) return new Response("down", { status: 503 });
      const hits = url.includes("tags=story")
        ? (options.stories ?? [])
        : (options.comments ?? []);
      return Response.json({ hits, nbPages: 1, page: 0 });
    }
    const id = Number(url.split("/items/")[1]);
    const item = options.items?.[id];
    return item ? Response.json(item) : new Response("nope", { status: 404 });
  };
  return { fetch, urls };
}

function memoryState(initial?: PollerState): {
  get: () => Promise<PollerState | null>;
  set: (key: string, value: PollerState) => Promise<void>;
  current: () => PollerState | undefined;
} {
  let state = initial;
  return {
    get: async () => state ?? null,
    set: async (_key, value): Promise<void> => {
      state = value;
    },
    current: () => state,
  };
}

function poller(
  fetch: HnFetch,
  state: ReturnType<typeof memoryState>,
  options: { acknowledge?: boolean; now?: number } = {},
): { poller: HnPoller; sent: DiscussionObservation[] } {
  const sent: DiscussionObservation[] = [];
  return {
    sent,
    poller: new HnPoller({
      client: new HnClient({ fetch }),
      domains: ["paperstage.tech"],
      state: { get: () => state.get(), set: state.set },
      send: async (observation): Promise<boolean> => {
        sent.push(observation);
        return options.acknowledge ?? true;
      },
      now: () => options.now ?? NOW,
    }),
  };
}

const showHn = {
  objectID: "46000001",
  title: "Show HN: Paperstage",
  url: "https://paperstage.tech/",
  author: "yeehaa",
  points: 5,
  num_comments: 2,
  created_at_i: NOW - 3_600,
};

const showHnItem: Item = {
  id: 46000001,
  type: "story",
  title: "Show HN: Paperstage",
  url: "https://paperstage.tech/",
  author: "yeehaa",
  points: 7,
  created_at: iso(NOW - 3_600),
  children: [
    comment(2, NOW - 1_800, [comment(3, NOW - 600)]),
    { ...comment(4, NOW - 300), author: null, text: null },
  ],
};

describe("watching Hacker News for the brain's domains", () => {
  it("hands over a story that links to the domain, with its live counts", async () => {
    const hn = fakeHn({ stories: [showHn], items: { 46000001: showHnItem } });
    const state = memoryState();
    const { poller: watch, sent } = poller(hn.fetch, state);

    await watch.tick();

    expect(sent).toEqual([
      {
        source: "hacker-news",
        sourceName: "Hacker News",
        externalId: "46000001",
        url: "https://news.ycombinator.com/item?id=46000001",
        title: "Show HN: Paperstage",
        author: "yeehaa",
        matchedUrl: "https://paperstage.tech/",
        createdAt: iso(NOW - 3_600),
        points: 7,
        // Deleted comments do not count.
        commentCount: 2,
        latestCommentAt: iso(NOW - 600),
      },
    ]);
    expect(hn.urls[0]).toContain(
      "query=paperstage.tech&restrictSearchableAttributes=url&tags=story",
    );
    expect(hn.urls[0]).toContain("numericFilters=created_at_i%3E0");
  });

  it("ignores a story whose link only looks like the domain", async () => {
    const hn = fakeHn({
      stories: [{ ...showHn, url: "https://paperstage.tech.evil.com/" }],
      items: { 46000001: showHnItem },
    });
    const { poller: watch, sent } = poller(hn.fetch, memoryState());
    await watch.tick();
    expect(sent).toEqual([]);
  });

  it("hands over the story a matching comment belongs to", async () => {
    const hn = fakeHn({
      comments: [
        {
          objectID: "99",
          story_id: 46000001,
          comment_text: "Try paperstage.tech&#x2F;paperstage&#x2F;new",
          created_at_i: NOW - 600,
        },
      ],
      items: { 46000001: { ...showHnItem, url: "https://example.com/" } },
    });
    const { poller: watch, sent } = poller(hn.fetch, memoryState());
    await watch.tick();
    expect(sent.map((o) => [o.externalId, o.matchedUrl])).toEqual([
      ["46000001", "https://paperstage.tech/paperstage/new"],
    ]);
  });

  it("advances its cursor, with an hour's overlap, only when the searches succeed", async () => {
    const state = memoryState();
    await poller(fakeHn({ failSearch: true }).fetch, state)
      .poller.tick()
      .catch(() => undefined);
    expect(state.current()).toBeUndefined();

    await poller(
      fakeHn({ stories: [showHn], items: { 46000001: showHnItem } }).fetch,
      state,
    ).poller.tick();
    expect(state.current()?.cursor).toBe(showHn.created_at_i - 3_600);
  });

  it("hands a thread over again only when it changed", async () => {
    const state = memoryState();
    const items = { 46000001: showHnItem };
    const first = poller(fakeHn({ stories: [showHn], items }).fetch, state);
    await first.poller.tick();
    const second = poller(fakeHn({ items }).fetch, state);
    await second.poller.tick();
    expect(second.sent).toEqual([]);

    const third = poller(
      fakeHn({
        items: {
          46000001: {
            ...showHnItem,
            children: [...showHnItem.children, comment(5, NOW - 60)],
          },
        },
      }).fetch,
      state,
    );
    await third.poller.tick();
    expect(third.sent.map((o) => o.commentCount)).toEqual([3]);
  });

  it("tries again when the discussions owner did not acknowledge", async () => {
    const state = memoryState();
    const items = { 46000001: showHnItem };
    await poller(fakeHn({ stories: [showHn], items }).fetch, state, {
      acknowledge: false,
    }).poller.tick();
    const retry = poller(fakeHn({ items }).fetch, state);
    await retry.poller.tick();
    expect(retry.sent).toHaveLength(1);
  });

  it("refreshes a young thread every check, an older one daily, and leaves an old one alone", async () => {
    const thread = (
      createdAt: number,
      refreshedAt: number,
    ): {
      createdAt: number;
      refreshedAt: number;
      matchedUrl: string;
      signature: string;
    } => ({
      createdAt,
      refreshedAt,
      matchedUrl: "https://paperstage.tech/",
      signature: "seen",
    });
    const state = memoryState({
      cursor: NOW - 3_600,
      threads: {
        "1": thread(NOW - 2 * DAY, NOW - 900),
        "2": thread(NOW - 10 * DAY, NOW - 3_600),
        "3": thread(NOW - 10 * DAY, NOW - 2 * DAY),
        "4": thread(NOW - 40 * DAY, NOW - 30 * DAY),
      },
    });
    const hn = fakeHn({
      items: Object.fromEntries(
        [1, 2, 3, 4].map((id) => [id, { ...showHnItem, id }]),
      ),
    });
    await poller(hn.fetch, state).poller.tick();
    expect(
      hn.urls
        .filter((url) => url.includes("/items/"))
        .map((url) => url.split("/items/")[1]),
    ).toEqual(["1", "3"]);
  });
});
