import { describe, expect, it } from "bun:test";
import type {
  DiscussionComment,
  DiscussionDetailRequest,
  DiscussionObservation,
} from "@brains/contracts";
import { DiscussionInboxSource } from "../src/inbox-source";
import { DiscussionKeeper, type DiscussionStore } from "../src/keeper";
import type { DiscussionEntity } from "../src/entity/schema";

const NOW = "2026-12-09T17:00:00.000Z";

function memoryStore(): DiscussionStore & {
  readonly saved: DiscussionEntity[];
  readonly entities: Map<string, DiscussionEntity>;
  /** Runs once, just before the next write is applied. */
  readonly race: { next?: (() => Promise<void>) | undefined };
} {
  const entities = new Map<string, DiscussionEntity>();
  const saved: DiscussionEntity[] = [];
  const race: { next?: (() => Promise<void>) | undefined } = {};
  const keep = (entity: DiscussionEntity): void => {
    saved.push(entity);
    entities.set(entity.id, {
      ...entity,
      contentHash: `version-${saved.length}`,
    });
  };
  const raced = async (): Promise<void> => {
    const { next } = race;
    race.next = undefined;
    await next?.();
  };
  return {
    race,
    entities,
    saved,
    get: async (id) => entities.get(id),
    listUndismissed: async () =>
      [...entities.values()].filter((entity) => !entity.metadata.dismissed),
    create: async (entity): Promise<boolean> => {
      await raced();
      if (entities.has(entity.id)) return false;
      keep(entity);
      return true;
    },
    update: async (
      entity,
      expectedContentHash,
    ): Promise<{ skipReason?: "content-conflict" }> => {
      await raced();
      if (entities.get(entity.id)?.contentHash !== expectedContentHash)
        return { skipReason: "content-conflict" };
      keep(entity);
      return {};
    },
  };
}

const observation = (
  overrides: Partial<DiscussionObservation> = {},
): DiscussionObservation => ({
  source: "hacker-news",
  sourceName: "Hacker News",
  externalId: "46000001",
  url: "https://news.ycombinator.com/item?id=46000001",
  title: "Show HN: Paperstage – presentations in layers",
  author: "yeehaa",
  matchedUrl: "https://paperstage.tech/",
  createdAt: "2026-12-09T16:00:00.000Z",
  points: 5,
  commentCount: 2,
  latestCommentAt: "2026-12-09T16:30:00.000Z",
  ...overrides,
});

function setUp(
  answer: (
    request: DiscussionDetailRequest,
  ) => Promise<DiscussionComment[] | undefined> = async () => undefined,
): {
  store: ReturnType<typeof memoryStore>;
  keeper: DiscussionKeeper;
  inbox: DiscussionInboxSource;
} {
  const store = memoryStore();
  const keeper = new DiscussionKeeper({ store, now: (): string => NOW });
  const inbox = new DiscussionInboxSource({ keeper, comments: answer });
  return { store, keeper, inbox };
}

const admin = { permissionLevel: "admin" as const };
const signal = new AbortController().signal;

describe("keeping observed discussions", () => {
  it("names a stored thread it cannot read, rather than trying forever", async () => {
    let creates = 0;
    const keeper = new DiscussionKeeper({
      store: {
        ...memoryStore(),
        get: async (): Promise<undefined> => undefined,
        create: async (): Promise<boolean> => {
          creates += 1;
          if (creates > 5) throw new Error("still trying");
          return false;
        },
      },
      now: (): string => NOW,
    });

    const failed = await keeper
      .observe(observation())
      .then(() => "kept", String);
    expect(failed).toContain("hacker-news-46000001");
    expect(creates).toBe(1);
  });

  it("keeps a new thread, unseen and not dismissed", async () => {
    const { store, keeper } = setUp();
    await keeper.observe(observation());

    const entity = store.entities.get("hacker-news-46000001");
    expect(entity?.visibility).toBe("restricted");
    expect(entity?.metadata).toEqual({
      title: "Show HN: Paperstage – presentations in layers",
      source: "hacker-news",
      sourceName: "Hacker News",
      externalId: "46000001",
      url: "https://news.ycombinator.com/item?id=46000001",
      matchedUrl: "https://paperstage.tech/",
      author: "yeehaa",
      createdAt: "2026-12-09T16:00:00.000Z",
      points: 5,
      commentCount: 2,
      latestCommentAt: "2026-12-09T16:30:00.000Z",
      dismissed: false,
    });
  });

  it("updates a known thread and keeps what the Anchor saw and dismissed", async () => {
    const { store, keeper, inbox } = setUp();
    await keeper.observe(observation());
    await inbox.act("hacker-news-46000001", "done", admin);
    await keeper.observe(observation({ points: 40, commentCount: 9 }));

    expect(store.entities.get("hacker-news-46000001")?.metadata).toMatchObject({
      points: 40,
      commentCount: 9,
      seenCommentCount: 2,
      dismissed: false,
    });
  });

  it("stays dismissed when a refresh was on its way", async () => {
    const { store, keeper, inbox } = setUp();
    await keeper.observe(observation());
    store.race.next = (): Promise<void> =>
      inbox.act("hacker-news-46000001", "dismiss", admin);

    await keeper.observe(observation({ commentCount: 9 }));

    expect(store.entities.get("hacker-news-46000001")?.metadata).toMatchObject({
      commentCount: 9,
      dismissed: true,
    });
    expect(await inbox.list()).toEqual([]);
  });

  it("keeps the newest reading when two sources hand over a new thread at once", async () => {
    const { store, keeper } = setUp();
    store.race.next = (): Promise<void> =>
      keeper.observe(observation({ commentCount: 1 }));

    await keeper.observe(observation({ commentCount: 2 }));

    expect(store.saved).toHaveLength(2);
    expect(
      store.entities.get("hacker-news-46000001")?.metadata.commentCount,
    ).toBe(2);
  });

  it("writes nothing when the thread has not changed", async () => {
    const { store, keeper } = setUp();
    await keeper.observe(observation());
    await keeper.observe(observation());
    expect(store.saved).toHaveLength(1);
  });
});

describe("the Discussions Inbox source", () => {
  it("lists a new thread with where it is, its points and comments", async () => {
    const { keeper, inbox } = setUp();
    await keeper.observe(observation());

    expect(await inbox.list()).toEqual([
      {
        id: "hacker-news-46000001",
        title: "Hacker News: Show HN: Paperstage – presentations in layers",
        summary: "New thread · 5 points · 2 comments · paperstage.tech/",
        receivedAt: "2026-12-09T16:30:00.000Z",
        urgency: "normal",
        entityRef: {
          entityType: "discussion",
          entityId: "hacker-news-46000001",
        },
        actions: [
          { id: "done", label: "Done" },
          { id: "dismiss", label: "Dismiss", confirm: true },
        ],
      },
    ]);
  });

  it("quiets a thread marked done until new comments arrive", async () => {
    const { keeper, inbox } = setUp();
    await keeper.observe(observation());
    await inbox.act("hacker-news-46000001", "done", admin);
    expect(await inbox.list()).toEqual([]);

    await keeper.observe(observation({ commentCount: 5 }));
    const [item] = await inbox.list();
    expect(item?.summary).toBe(
      "3 new · 5 points · 5 comments · paperstage.tech/",
    );
  });

  it("never lists a dismissed thread again", async () => {
    const { keeper, inbox } = setUp();
    await keeper.observe(observation());
    await inbox.act("hacker-news-46000001", "dismiss", admin);
    await keeper.observe(observation({ commentCount: 50 }));
    expect(await inbox.list()).toEqual([]);
  });

  it("refuses an unknown action or thread", async () => {
    const { keeper, inbox } = setUp();
    await keeper.observe(observation());
    await expect(
      inbox.act("hacker-news-46000001", "reply", admin),
    ).rejects.toThrow();
    await expect(inbox.act("hacker-news-1", "done", admin)).rejects.toThrow();
  });

  it("shows the thread's newest comments from its source", async () => {
    const asked: DiscussionDetailRequest[] = [];
    const { keeper, inbox } = setUp(async (request) => {
      asked.push(request);
      return [
        { author: "pg", createdAt: "2026-12-09T16:30:00.000Z", text: "Neat." },
        {
          author: "dang",
          createdAt: "2026-12-09T16:10:00.000Z",
          text: "Welcome.",
        },
      ];
    });
    await keeper.observe(observation());

    const detail = await inbox.resolveDetail(
      "hacker-news-46000001",
      admin,
      signal,
    );
    expect(asked).toEqual([
      { source: "hacker-news", externalId: "46000001", limit: 20 },
    ]);
    expect(detail).toEqual({
      kind: "plain",
      truncated: false,
      text: [
        "Show HN: Paperstage – presentations in layers",
        "https://news.ycombinator.com/item?id=46000001",
        "Links to https://paperstage.tech/",
        "",
        "pg · 2026-12-09 16:30 UTC",
        "Neat.",
        "",
        "dang · 2026-12-09 16:10 UTC",
        "Welcome.",
      ].join("\n"),
    });
  });

  it("says so when the source has no comments to show", async () => {
    const { keeper, inbox } = setUp();
    await keeper.observe(observation({ commentCount: 0 }));
    const detail = await inbox.resolveDetail(
      "hacker-news-46000001",
      admin,
      signal,
    );
    expect(detail.text.endsWith("No comments to show.")).toBe(true);
  });

  it("bounds a long thread's detail", async () => {
    const long = Array.from({ length: 20 }, (_, index) => ({
      author: `user${index}`,
      createdAt: "2026-12-09T16:30:00.000Z",
      text: "x".repeat(4_000),
    }));
    const { keeper, inbox } = setUp(async () => long);
    await keeper.observe(observation());
    const detail = await inbox.resolveDetail(
      "hacker-news-46000001",
      admin,
      signal,
    );
    expect(detail.truncated).toBe(true);
    expect(detail.text.length).toBeLessThanOrEqual(40_000);
  });
});
