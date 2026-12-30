/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import {
  ChatApiError,
  type ChatClient,
  type ChatContinuity,
  type ChatContinuityRequest,
  type ChatSession,
} from "@brains/contracts/chat";
import { afterEach, beforeEach, expect, it, setSystemTime } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useChatMarks, type ChatMarks } from "./use-chat-marks";

const CHAT: ChatSession = {
  id: "launch",
  title: "Launch",
  lastActiveAt: "2026-09-19T10:00:00.000Z",
};

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let host: HTMLElement;
let page: Root | undefined;
let marks: ChatMarks;
/** What the brain has of each person. */
let kept: Map<string, ChatContinuity>;
/** The marks it was sent, with who they are of. */
let sent: Omit<ChatContinuityRequest, "session" | "draft" | "projectLink">[];
let failure: Error | undefined;

/** Keeps a mark as the brain does, or fails as asked. */
const sync: ChatClient["syncChat"] = async (input) => {
  const { expectedUserId, pin, bookmark, read } = input;
  if (pin || bookmark || read) {
    if (failure) throw failure;
    sent.push(input);
  } else if (failure instanceof TypeError) throw failure;
  const old = kept.get(expectedUserId) ?? {
    since: 1,
    pins: [],
    bookmarks: [],
    read: [],
    draft: { text: "", revision: "" },
    conflict: false,
  };
  const now: ChatContinuity = {
    ...old,
    ...(pin && {
      pins: [
        ...(pin.pinned ? [pin.id] : []),
        ...old.pins.filter((id) => id !== pin.id),
      ],
    }),
    ...(bookmark?.saved && {
      bookmarks: [[bookmark.conversationId, bookmark.messageId]],
    }),
    ...(read && { read: [[read.id, read.at]] }),
  };
  kept.set(expectedUserId, now);
  return now;
};

function Probe(): null {
  marks = useChatMarks("/studio", sync);
  return null;
}
async function open(person = "ada"): Promise<void> {
  host.setAttribute("data-studio-principal-id", person);
  page = createRoot(document.createElement("div"));
  await act(async () => page?.render(<Probe />));
}
async function leave(): Promise<void> {
  await act(async () => page?.unmount());
  page = undefined;
}

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/chat" });
  restoreGlobals = installDomGlobals(windowInstance);
  host = document.createElement("div");
  host.setAttribute("data-studio-root", "");
  document.body.append(host);
  kept = new Map();
  sent = [];
  failure = undefined;
});
afterEach(async () => {
  setSystemTime();
  await leave();
  await windowInstance.happyDOM.close();
  restoreGlobals();
});

it("sends what was marked offline when Chat opens again", async () => {
  failure = new TypeError("offline");
  await open();
  await act(async () => {
    marks.togglePin("launch");
    marks.toggleBookmark("launch", "message-1");
    marks.markRead(CHAT);
  });
  await leave();
  failure = undefined;
  await open();
  expect(kept.get("ada")).toMatchObject({
    pins: ["launch"],
    bookmarks: [["launch", "message-1"]],
    read: [["launch", CHAT.lastActiveAt]],
  });
  expect(marks.pins).toEqual(["launch"]);
  expect(marks.bookmarks).toEqual([["launch", "message-1"]]);
  expect(marks.isUnread(CHAT)).toBe(false);
  await leave();
  await open();
  expect(sent).toHaveLength(3);
});

it("says when something was marked, not when it was sent", async () => {
  const marked = "2026-09-14T09:00:00.000Z";
  setSystemTime(new Date(marked));
  failure = new TypeError("offline");
  await open();
  await act(async () => {
    marks.togglePin("launch");
    marks.toggleBookmark("launch", "message-1");
  });
  await leave();
  setSystemTime(new Date("2026-09-21T09:00:00.000Z"));
  failure = undefined;
  await open();
  expect(sent.map(({ pin, bookmark }) => (pin ?? bookmark)?.at)).toEqual([
    marked,
    marked,
  ]);
});

it("sends only the later of two marks on one chat", async () => {
  failure = new TypeError("offline");
  await open();
  await act(async () => marks.togglePin("launch"));
  await act(async () => marks.togglePin("launch"));
  await act(async () => marks.togglePin("review"));
  await leave();
  failure = undefined;
  await open();
  expect(sent.map(({ pin }) => [pin?.id, pin?.pinned])).toEqual([
    ["launch", false],
    ["review", true],
  ]);
  expect(marks.pins).toEqual(["review"]);
});

it("keeps what one person marked from the next", async () => {
  failure = new TypeError("offline");
  await open("ada");
  await act(async () => marks.togglePin("launch"));
  await leave();
  failure = undefined;
  await open("bob");
  expect(sent).toEqual([]);
  expect(marks.pins).toEqual([]);
  await leave();
  await open("ada");
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    expectedUserId: "ada",
    pin: { id: "launch", pinned: true },
  });
});

it("keeps a mark through a refused sign-in, and lets go of one the brain never takes", async () => {
  await open();
  failure = new ChatApiError("sync chat", 401);
  await act(async () => marks.togglePin("launch"));
  await leave();
  failure = undefined;
  await open();
  expect(kept.get("ada")?.pins).toEqual(["launch"]);
  failure = new ChatApiError("sync chat", 400);
  await act(async () => marks.togglePin("review"));
  failure = undefined;
  await leave();
  await open();
  expect(sent).toHaveLength(1);
  expect(marks.pins).toEqual(["launch"]);
});
