import { describe, expect, it } from "bun:test";
import {
  discussionDetailContract,
  discussionDetailRequestSchema,
  discussionDetailResponseSchema,
  discussionObservationSchema,
  discussionObservedContract,
} from "../src";

const observation = {
  source: "hacker-news",
  sourceName: "Hacker News",
  externalId: "4323172",
  url: "https://news.ycombinator.com/item?id=4323172",
  title: "Show HN: Paperstage",
  author: "yeehaa",
  matchedUrl: "https://paperstage.tech/",
  createdAt: "2026-12-09T16:00:00.000Z",
  points: 12,
  commentCount: 3,
  latestCommentAt: "2026-12-09T16:20:00.000Z",
};

describe("discussion contracts", () => {
  it("hands an observed thread to its one owner", () => {
    expect(discussionObservedContract.name).toBe("discussion:observed");
    expect(discussionObservedContract.delivery).toBe("request");
    expect(discussionObservationSchema.parse(observation)).toEqual(observation);
  });

  it("accepts a thread without points, author or comments yet", () => {
    const {
      points: _points,
      author: _author,
      latestCommentAt: _latest,
      ...bare
    } = observation;
    expect(
      discussionObservationSchema.safeParse({ ...bare, commentCount: 0 })
        .success,
    ).toBe(true);
  });

  it("rejects malformed and unknown fields", () => {
    expect(
      discussionObservationSchema.safeParse({ ...observation, source: "HN" })
        .success,
    ).toBe(false);
    expect(
      discussionObservationSchema.safeParse({
        ...observation,
        commentCount: -1,
      }).success,
    ).toBe(false);
    expect(
      discussionObservationSchema.safeParse({ ...observation, body: "x" })
        .success,
    ).toBe(false);
  });

  it("asks every source for a thread's newest comments, bounded", () => {
    expect(discussionDetailContract.name).toBe("discussion:detail");
    expect(discussionDetailContract.delivery).toBe("collect");
    expect(
      discussionDetailRequestSchema.safeParse({
        source: "hacker-news",
        externalId: "1",
        limit: 51,
      }).success,
    ).toBe(false);
    // A source that does not own the thread answers with no comments.
    expect(discussionDetailResponseSchema.parse({})).toEqual({});
    expect(
      discussionDetailResponseSchema.parse({
        comments: [
          {
            author: "pg",
            createdAt: "2026-12-09T16:20:00.000Z",
            text: "Nice.",
          },
        ],
      }).comments,
    ).toHaveLength(1);
  });
});
