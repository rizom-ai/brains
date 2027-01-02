import { describe, expect, it } from "bun:test";
import { ThreadFeed } from "../src/lib/thread-feed";

describe("the thread feed", () => {
  it("answers at once to whoever has not seen what is current", async () => {
    const feed = new ThreadFeed();
    const seen = await feed.wait("note", "a", undefined, 10_000);
    expect(await feed.wait("note", "a", "stale", 10_000)).toBe(seen);
  });

  it("holds whoever has, until the threads of that entry change", async () => {
    const feed = new ThreadFeed();
    const seen = await feed.wait("note", "a", undefined, 10_000);
    const waiting = feed.wait("note", "a", seen, 10_000);
    feed.tell("note", "b");
    feed.tell("post", "a");
    const early = await Promise.race([
      waiting,
      Bun.sleep(20).then(() => "held"),
    ]);
    expect(early).toBe("held");
    feed.tell("note", "a");
    const next = await waiting;
    expect(next).not.toBe(seen);
    expect(await feed.wait("note", "a", next, 5)).toBe(next);
  });

  it("lets whoever waits go when the brain is stopping, and holds nobody after", async () => {
    const feed = new ThreadFeed();
    const seen = await feed.wait("note", "a", undefined, 10_000);
    const waiting = feed.wait("note", "a", seen, 60_000);
    feed.close();
    expect(await waiting).toBe(seen);
    expect(await feed.wait("note", "a", seen, 60_000)).toBe(seen);
  });

  it("answers with nothing new once the wait is over", async () => {
    const feed = new ThreadFeed();
    const seen = await feed.wait("note", "a", undefined, 10_000);
    expect(await feed.wait("note", "a", seen, 5)).toBe(seen);
  });
});
