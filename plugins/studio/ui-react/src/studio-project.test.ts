import { expect, it } from "bun:test";
import type { ChatSession } from "@brains/contracts/chat";
import { projectEntryItem } from "@brains/contracts/studio-entry-context";
import { projectThreads } from "./studio-project";
import { conversationEntry } from "./chat-conversations";
function thread(id: string, target: string, project = true): ChatSession {
  return {
    id,
    title: "Same name",
    lastActiveAt: "2026-01-01T00:00:00Z",
    contextHandoff: {
      version: 1,
      titleSeed: "Same name",
      sourceId: project ? "studio-project" : "studio-entry",
      itemId: project ? `${crypto.randomUUID()}:${target}` : target,
    },
  };
}
it("groups by typed collection identity and current membership, never by title", () => {
  const threads = [
    thread("a", "series:a"),
    thread("b", "series:a"),
    thread("wrong", "topic:a"),
    thread("member", "note:one", false),
    thread("other-project", "topic:b"),
    thread("regular", "series:a", false),
    { ...thread("archived", "series:a"), archived: true },
    { ...thread("request", "series:a"), pendingApprovals: 1 },
  ];
  expect(
    projectThreads(threads, "series:a", new Set(["note:one", "topic:b"]), [
      "member",
    ]).map((t) => t.id),
  ).toEqual(["member", "request", "a", "b", "regular"]);
  expect(
    projectThreads(threads, "series:a", new Set(), []).map((t) => t.id),
  ).toEqual(["request", "a", "b", "regular"]);
});
it("links every independent project conversation back to the exact collection", () => {
  const a = thread("one", "series:a:b");
  const b = thread("two", "series:a:b");
  expect(a.contextHandoff?.itemId).not.toBe(b.contextHandoff?.itemId);
  expect(conversationEntry(a)).toEqual({
    entityType: "series",
    entityId: "a:b",
    title: "Same name",
  });
  expect(projectEntryItem("series:a:b")).toBeNull();
  expect(projectEntryItem(`${crypto.randomUUID()}:series:`)).toBeNull();
});
