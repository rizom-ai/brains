import { beforeEach, expect, it } from "bun:test";
import {
  chatContinuitySchema,
  type ChatContinuity,
  type ChatContinuityRequest,
} from "@brains/contracts/chat";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { syncChatState } from "../src/chat-continuity";

let store: ReturnType<typeof createMemoryRuntimeStateNamespace>;

/** Tells the brain of a mark, and answers what it has after that. */
async function mark(
  marks: Pick<ChatContinuityRequest, "pin" | "bookmark"> = {},
): Promise<ChatContinuity> {
  const response = await syncChatState(
    new Request("https://example.test/api/chat/continuity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedUserId: "ada", ...marks }),
    }),
    store,
    "ada",
    { conversation: async () => true, entry: async () => true },
  );
  expect(response.status).toBe(200);
  return chatContinuitySchema.parse(await response.json());
}
const pin = (pinned: boolean, at?: string): Promise<ChatContinuity> =>
  mark({ pin: { id: "launch", pinned, at } });
const bookmark = (saved: boolean, at?: string): Promise<ChatContinuity> =>
  mark({
    bookmark: { conversationId: "launch", messageId: "answer", saved, at },
  });

const MONDAY = "2026-09-14T09:00:00.000Z";
const FRIDAY = "2026-09-18T09:00:00.000Z";

beforeEach(() => {
  store = createMemoryRuntimeStateNamespace();
});

it("keeps the later of two pins and bookmarks, whichever arrives last", async () => {
  await pin(true, MONDAY);
  await pin(false, FRIDAY);
  expect((await pin(true, MONDAY)).pins).toEqual([]);
  await bookmark(false, FRIDAY);
  expect((await bookmark(true, MONDAY)).bookmarks).toEqual([]);
  expect((await pin(true, new Date().toISOString())).pins).toEqual(["launch"]);
  expect((await bookmark(true, new Date().toISOString())).bookmarks).toEqual([
    ["launch", "answer"],
  ]);
});

it("holds each message and each chat to its own time", async () => {
  await pin(false, FRIDAY);
  await bookmark(false, FRIDAY);
  const other = await mark({
    pin: { id: "review", pinned: true, at: MONDAY },
    bookmark: {
      conversationId: "launch",
      messageId: "other",
      saved: true,
      at: MONDAY,
    },
  });
  expect(other.pins).toEqual(["review"]);
  expect(other.bookmarks).toEqual([["launch", "other"]]);
});

it("counts a mark without a time as older than one with a time", async () => {
  expect((await pin(true)).pins).toEqual(["launch"]);
  expect((await pin(false)).pins).toEqual([]);
  await pin(true);
  await bookmark(true);
  expect((await pin(false, MONDAY)).pins).toEqual([]);
  expect((await bookmark(false, MONDAY)).bookmarks).toEqual([]);
  expect((await pin(true)).pins).toEqual([]);
  expect((await bookmark(true)).bookmarks).toEqual([]);
});

it("does not let a clock that runs ahead hold off what is marked after it", async () => {
  await pin(true, "2999-01-01T00:00:00.000Z");
  await Bun.sleep(2);
  expect((await pin(false, new Date().toISOString())).pins).toEqual([]);
});

it("accepts the same mark twice, for an answer that was lost", async () => {
  await pin(true, MONDAY);
  expect((await pin(true, MONDAY)).pins).toEqual(["launch"]);
});
