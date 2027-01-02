import { describe, expect, test } from "bun:test";
import { ChangeFeed } from "../src/change-feed";

const card = { entityType: "action-item", entityId: "maps" };

describe("the feed of changes", () => {
  test("whoever has just come is told where they are, and nothing to read again", async () => {
    const feed = new ChangeFeed();
    feed.tell(card);
    expect(await feed.wait(undefined, 5)).toMatchObject({
      changes: [],
      missed: false,
    });
  });

  test("a change wakes whoever waits", async () => {
    const feed = new ChangeFeed();
    const { seen } = await feed.wait(undefined, 5);
    const waiting = feed.wait(seen, 5_000);
    feed.tell(card);
    expect((await waiting).changes).toEqual([card]);
  });

  test("what happened between two waits is not lost", async () => {
    const feed = new ChangeFeed();
    const { seen } = await feed.wait(undefined, 5);
    feed.tell(card);
    feed.tell({ ...card, entityId: "framer" });
    const news = await feed.wait(seen, 5_000);
    expect(news.changes.map(({ entityId }) => entityId)).toEqual([
      "maps",
      "framer",
    ]);
    expect((await feed.wait(news.seen, 5)).changes).toEqual([]);
  });

  test("after a restart, or too many changes, everything is read again", async () => {
    const feed = new ChangeFeed();
    const { seen } = await feed.wait(undefined, 5);
    Array.from({ length: 201 }, () => feed.tell(card));
    expect((await feed.wait(seen, 5)).missed).toBe(true);
    expect((await new ChangeFeed().wait(seen, 5)).missed).toBe(true);
  });

  test("whoever waits is let go when the brain is stopping, and nobody is held after", async () => {
    const feed = new ChangeFeed();
    const { seen } = await feed.wait(undefined, 5);
    const waiting = feed.wait(seen, 60_000);
    feed.close();
    const nothing = { seen, changes: [], missed: false };
    expect(await waiting).toEqual(nothing);
    expect(await feed.wait(seen, 60_000)).toEqual(nothing);
  });

  test("whoever leaves stops waiting", async () => {
    const feed = new ChangeFeed();
    const { seen } = await feed.wait(undefined, 5);
    const gone = new AbortController();
    const waiting = feed.wait(seen, 60_000, gone.signal);
    gone.abort();
    expect((await waiting).changes).toEqual([]);
  });
});
