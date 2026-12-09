import { describe, expect, it } from "bun:test";
import { answerDetail } from "../src/detail";
import { HnClient } from "../src/hn-client";

const client = new HnClient({
  fetch: async (): Promise<Response> =>
    Response.json({
      id: 1,
      title: "Show HN: Paperstage",
      created_at: "2026-12-09T16:00:00.000Z",
      children: [
        {
          id: 2,
          author: "older",
          created_at: "2026-12-09T16:10:00.000Z",
          text: "First&#x27;s <i>take</i>",
          children: [
            {
              id: 3,
              author: "newest",
              created_at: "2026-12-09T16:40:00.000Z",
              text: "Reply",
              children: [],
            },
          ],
        },
        {
          id: 4,
          author: null,
          created_at: "2026-12-09T16:50:00.000Z",
          text: null,
          children: [],
        },
        {
          id: 5,
          author: "middle",
          created_at: "2026-12-09T16:20:00.000Z",
          text: "x".repeat(5_000),
          children: [],
        },
      ],
    }),
});

describe("a Hacker News thread's detail", () => {
  it("is its newest comments as plain text, deleted ones left out", async () => {
    const answer = await answerDetail(client, {
      source: "hacker-news",
      externalId: "1",
      limit: 2,
    });
    expect(answer.comments?.map((c) => [c.author, c.createdAt])).toEqual([
      ["newest", "2026-12-09T16:40:00.000Z"],
      ["middle", "2026-12-09T16:20:00.000Z"],
    ]);
    expect(answer.comments?.[1]?.text.length).toBeLessThanOrEqual(4_000);
  });

  it("decodes HN's markup", async () => {
    const answer = await answerDetail(client, {
      source: "hacker-news",
      externalId: "1",
      limit: 10,
    });
    expect(answer.comments?.at(-1)?.text).toBe("First's take");
  });

  it("is nothing for another source's thread", async () => {
    expect(
      await answerDetail(client, {
        source: "reddit",
        externalId: "1",
        limit: 10,
      }),
    ).toEqual({});
  });
});
