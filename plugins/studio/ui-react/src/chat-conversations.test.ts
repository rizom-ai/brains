import { describe, expect, it } from "bun:test";
import {
  conversationEntry,
  conversationNote,
  conversationSubject,
  groupConversations,
  pickUpNext,
} from "./chat-conversations";

// Saturday 11 July 2026, late afternoon in UTC.
const NOW = Date.parse("2026-07-11T16:40:00.000Z");

function session(
  id: string,
  lastActiveAt: string,
  contextHandoff?: { sourceId: string; itemId: string; titleSeed: string },
): {
  id: string;
  title: string;
  lastActiveAt: string;
  contextHandoff?: {
    version: 1;
    sourceId: string;
    itemId: string;
    titleSeed: string;
  };
} {
  return {
    id,
    title: id,
    lastActiveAt,
    ...(contextHandoff
      ? { contextHandoff: { version: 1, ...contextHandoff } }
      : {}),
  };
}

it("prioritizes reviews, drafts and unread conversations without resurfacing archives", () => {
  const threads = ["updated", "draft", "review", "old"].map((id, index) => ({
    ...session(id, new Date(NOW).toISOString()),
    pendingApprovals: index >= 2 ? 1 : 0,
    archived: id === "old",
  }));
  const next = (): string | undefined =>
    pickUpNext(
      threads,
      (id) => id === "draft",
      (thread) => thread.id === "updated",
    )?.thread.id;
  expect(next()).toBe("review");
  threads.splice(2, 1);
  expect(next()).toBe("draft");
  threads.splice(1, 1);
  expect(next()).toBe("updated");
  threads.shift();
  expect(next()).toBeUndefined();
});

describe("conversations by day", () => {
  it("groups them as today, yesterday, this week and earlier, newest first", () => {
    const groups = groupConversations(
      [
        session("old", "2026-06-20T10:00:00.000Z"),
        session("monday", "2026-07-06T09:00:00.000Z"),
        session("now", "2026-07-11T14:40:00.000Z"),
        session("yesterday", "2026-07-10T12:04:00.000Z"),
      ],
      NOW,
      "UTC",
    );
    expect(
      groups.map((group) => [group.label, group.sessions.map((s) => s.id)]),
    ).toEqual([
      ["Today", ["now"]],
      ["Yesterday", ["yesterday"]],
      ["This week", ["monday"]],
      ["Earlier", ["old"]],
    ]);
  });

  it("leaves out a day with nothing in it", () => {
    expect(
      groupConversations(
        [session("now", "2026-07-11T16:00:00.000Z")],
        NOW,
        "UTC",
      ).map((group) => group.label),
    ).toEqual(["Today"]);
  });
});

describe("what a conversation's row says under its title", () => {
  it("names the entry a conversation is about", () => {
    expect(
      conversationNote(
        session("a", "2026-07-11T12:00:00.000Z", {
          sourceId: "studio-entry",
          itemId: "post:urban-sensing",
          titleSeed: "Urban Sensing Networks",
        }),
        NOW,
        "UTC",
      ),
    ).toEqual({ kind: "entry", text: "Urban Sensing Networks" });
  });

  it("otherwise says when, as plainly as the day allows", () => {
    expect(
      conversationNote(session("a", "2026-07-11T16:39:30.000Z"), NOW, "UTC"),
    ).toEqual({
      kind: "time",
      text: "Just now",
    });
    expect(
      conversationNote(session("a", "2026-07-11T16:15:00.000Z"), NOW, "UTC"),
    ).toEqual({
      kind: "time",
      text: "25 minutes ago",
    });
    expect(
      conversationNote(session("a", "2026-07-11T14:40:00.000Z"), NOW, "UTC"),
    ).toEqual({
      kind: "time",
      text: "2 hours ago",
    });
    expect(
      conversationNote(session("a", "2026-07-10T12:04:00.000Z"), NOW, "UTC"),
    ).toEqual({
      kind: "time",
      text: "Yesterday",
    });
    expect(
      conversationNote(session("a", "2026-07-07T09:00:00.000Z"), NOW, "UTC"),
    ).toEqual({
      kind: "time",
      text: "Tuesday",
    });
    expect(
      conversationNote(session("a", "2026-06-20T10:00:00.000Z"), NOW, "UTC"),
    ).toEqual({
      kind: "time",
      text: "20 Jun",
    });
  });
});

describe("what a conversation is about", () => {
  it("leads back to the entry or the page it was asked beside", () => {
    const about = (
      sourceId: string,
      itemId: string,
      titleSeed: string,
    ): ReturnType<typeof conversationSubject> =>
      conversationSubject(
        session("a", "2026-07-11T12:00:00.000Z", {
          sourceId,
          itemId,
          titleSeed,
        }),
        "/studio",
      );
    expect(about("studio-page", "action-board:board", "Board")).toEqual({
      title: "Board",
      href: "/studio/workspaces/action-board%3Aboard",
    });
    expect(about("studio-entry", "post:urban", "Urban")).toEqual({
      title: "Urban",
      href: "/studio/entities/post/urban",
    });
    expect(about("unified-inbox", "inbox-1", "A message")).toBeNull();
  });
});

describe("the entry a conversation is about", () => {
  it("is read from a Studio entry handoff, with the title it was opened under", () => {
    expect(
      conversationEntry(
        session("a", "2026-07-11T12:00:00.000Z", {
          sourceId: "studio-entry",
          itemId: "post:urban-sensing",
          titleSeed: "Urban Sensing Networks",
        }),
      ),
    ).toEqual({
      entityType: "post",
      entityId: "urban-sensing",
      title: "Urban Sensing Networks",
    });
  });

  it("is none for another source, or none at all", () => {
    expect(
      conversationEntry(
        session("a", "2026-07-11T12:00:00.000Z", {
          sourceId: "unified-inbox",
          itemId: "inbox-1",
          titleSeed: "A message",
        }),
      ),
    ).toBeNull();
    expect(
      conversationEntry(session("a", "2026-07-11T12:00:00.000Z")),
    ).toBeNull();
  });
});
