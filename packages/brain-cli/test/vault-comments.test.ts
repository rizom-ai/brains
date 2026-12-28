import { describe, expect, it } from "bun:test";
import type { CommentThread } from "@brains/vault-sync";
import {
  commentActionOf,
  passageAt,
  placedProposals,
  placedThreads,
} from "../src/lib/vault-comments";

const NOTE = "# Tea\n\ncafé — 茶 steeps for three minutes.\nThe end.\n";

const thread = (
  id: string,
  quote: string,
  rest: Partial<CommentThread> = {},
): CommentThread => ({
  id,
  entityType: "note",
  entityId: "tea",
  passage: { quote, before: "", after: "" },
  created: "2026-12-24T10:00:00.000Z",
  remarks: [
    {
      by: "usr_writer",
      name: "Writer",
      at: "2026-12-24T10:00:00.000Z",
      text: "?",
    },
  ],
  ...rest,
});

/**
 * Comments as an editor has them: a passage is where it is in the buffer,
 * by line and by byte of the line, as Neovim counts.
 */
describe("a passage of a buffer, by line and byte", () => {
  it("is found after characters of several bytes, counted in bytes", () => {
    const [placed] = placedThreads(NOTE, [thread("t1", "steeps for three")]);

    // "café — 茶 " is 14 bytes: é is two, — and 茶 three each.
    expect(placed?.at).toEqual({ line: 3, col: 14, endLine: 3, endCol: 30 });
  });

  it("is found across lines, and at the start of the buffer", () => {
    const placed = placedThreads(NOTE, [
      thread("t1", "minutes.\nThe end"),
      thread("t2", "# Tea"),
    ]);

    expect(placed.map(({ id, at }) => [id, at])).toEqual([
      ["t2", { line: 1, col: 0, endLine: 1, endCol: 5 }],
      ["t1", { line: 3, col: 31, endLine: 4, endCol: 7 }],
    ]);
  });

  it("is made of a selection, its columns counted in bytes", () => {
    expect(
      passageAt(NOTE, { line: 3, col: 5, endLine: 3, endCol: 14 }),
    ).toEqual({
      quote: "— 茶",
      before: "# Tea\n\ncafé ",
      after: " steeps for three minutes.\nThe end.\n",
    });
    // Whole lines: to the end of the last, however far the column is said to be.
    expect(
      passageAt(NOTE, { line: 3, col: 0, endLine: 4, endCol: 400 }).quote,
    ).toBe("café — 茶 steeps for three minutes.\nThe end.");
  });

  it("is none when the selection holds no words, or is not in the buffer", () => {
    expect(() =>
      passageAt(NOTE, { line: 2, col: 0, endLine: 2, endCol: 0 }),
    ).toThrow("The passage holds no words");
    expect(() =>
      passageAt(NOTE, { line: 40, col: 0, endLine: 41, endCol: 3 }),
    ).toThrow("The passage holds no words");
  });
});

describe("the threads of a note, as an editor lists them", () => {
  it("come in the order of their passages, the lost ones after, the resolved ones last and newest first", () => {
    const resolved = (at: string): CommentThread["resolved"] => ({
      by: "usr_writer",
      name: "Writer",
      at,
    });
    const placed = placedThreads(NOTE, [
      thread("old", "The end", {
        resolved: resolved("2026-12-24T11:00:00.000Z"),
      }),
      thread("lost", "a sentence that was taken out again"),
      thread("second", "three minutes"),
      thread("new", "café", { resolved: resolved("2026-12-24T12:00:00.000Z") }),
      thread("first", "Tea"),
      thread("later", "three minutes", { created: "2026-12-24T10:05:00.000Z" }),
    ]);

    expect(placed.map(({ id }) => id)).toEqual([
      "first",
      "second",
      "later",
      "lost",
      "new",
      "old",
    ]);
    expect(placed.find(({ id }) => id === "lost")).not.toHaveProperty("at");
    // A resolved thread's passage is found too: it can still be gone to.
    expect(placed.find(({ id }) => id === "old")?.at).toEqual({
      line: 4,
      col: 0,
      endLine: 4,
      endCol: 7,
    });
  });
});

describe("what the brain suggests as comments, as an editor lists it", () => {
  it("comes as the brain gave it, each with where its passage is in the buffer", () => {
    const placed = placedProposals(NOTE, [
      thread("later", "The end", { proposed: { place: "Tea club" } }),
      thread("lost", "a sentence that was taken out again", { proposed: {} }),
      thread("earlier", "Tea", { proposed: {} }),
    ]);

    expect(placed.map(({ id, at }) => [id, at])).toEqual([
      ["later", { line: 4, col: 0, endLine: 4, endCol: 7 }],
      ["lost", undefined],
      ["earlier", { line: 1, col: 2, endLine: 1, endCol: 5 }],
    ]);
    expect(placed[0]?.proposed).toEqual({ place: "Tea club" });
  });
});

describe("what an editor does with a comment, as the brain takes it", () => {
  it("turns a selection into its passage, and leaves the rest as it is", () => {
    const selection = { line: 3, col: 25, endLine: 3, endCol: 38 };

    expect(
      commentActionOf({ act: "open", buffer: NOTE, selection, text: "Long?" }),
    ).toEqual({
      act: "open",
      passage: passageAt(NOTE, selection),
      text: "Long?",
    });
    expect(
      commentActionOf({
        act: "attach",
        threadId: "t1",
        buffer: NOTE,
        selection,
      }),
    ).toEqual({
      act: "attach",
      threadId: "t1",
      passage: passageAt(NOTE, selection),
    });
    expect(passageAt(NOTE, selection).quote).toBe("three minutes");
    expect(commentActionOf({ act: "resolve", threadId: "t1" })).toEqual({
      act: "resolve",
      threadId: "t1",
    });
    expect(commentActionOf({ act: "accept", threadId: "t1" })).toEqual({
      act: "accept",
      threadId: "t1",
    });
    expect(commentActionOf({ act: "dismiss", threadId: "t1" })).toEqual({
      act: "dismiss",
      threadId: "t1",
    });
  });

  it("says why a selection is no passage", () => {
    expect(
      commentActionOf({
        act: "open",
        buffer: NOTE,
        selection: { line: 2, col: 0, endLine: 2, endCol: 0 },
        text: "Long?",
      }),
    ).toEqual({ status: "no-passage", reason: "The passage holds no words" });
  });
});
