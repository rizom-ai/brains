import { expect, test } from "bun:test";
import {
  StudioChatDraftStore,
  shouldBlockChatNavigation,
} from "./studio-chat-drafts";
import { studioChatDraftKey } from "./studio-chat-draft-key";

test("session changes keep drafts, while leaving or interrupting work requires review", () => {
  expect(
    shouldBlockChatNavigation({ hasDraft: true, busy: false }, "/chat"),
  ).toBe(false);
  expect(
    shouldBlockChatNavigation({ hasDraft: true, busy: false }, "/studio"),
  ).toBe(true);
  expect(
    shouldBlockChatNavigation({ hasDraft: false, busy: true }, "/chat"),
  ).toBe(true);
  expect(
    shouldBlockChatNavigation({ hasDraft: false, busy: false }, "/studio"),
  ).toBe(false);
});

test("drafts are isolated by session, endpoint, and mounted Studio", () => {
  const store = new StudioChatDraftStore();
  const a = studioChatDraftKey("/api/chat", "one");
  expect(store.hasDrafts()).toBe(false);
  store.update(a, { text: "Private unfinished message" });
  expect(store.read(a).text).toBe("Private unfinished message");
  expect(store.read(studioChatDraftKey("/api/chat", "two")).text).toBe("");
  expect(store.read(studioChatDraftKey("/other/chat", "one")).text).toBe("");
  expect(new StudioChatDraftStore().read(a).text).toBe("");
  expect(store.hasDrafts()).toBe(true);
  expect(
    shouldBlockChatNavigation(
      { hasDraft: store.hasDrafts(), busy: false },
      "/studio",
    ),
  ).toBe(true);
  store.update(a, { text: "" });
  expect(store.hasDrafts()).toBe(false);
});

test("a new question never inherits the previous attachments, even after switching and sending", () => {
  const store = new StudioChatDraftStore();
  const key = studioChatDraftKey(undefined, null);
  store.update(key, {
    text: "Private",
    uploads: [
      {
        id: "file",
        ref: { kind: "upload", id: "file" },
        filename: "notes.txt",
        mediaType: "text/plain",
        sizeBytes: 3,
        createdAt: "2026-09-05T12:00:00Z",
        url: "/api/chat/uploads/file",
        downloadUrl: "/api/chat/uploads/file?download=true",
      },
    ],
  });
  const original = store.read(key);
  store.offerQuestion(key, "");
  expect(store.read(key)).toEqual({ text: "", uploads: [] });
  expect(store.hasOtherDrafts(key)).toBe(true);
  store.switchDraft(key);
  expect(store.read(key)).toEqual(original);
  expect(store.hasOtherDrafts(key)).toBe(false);
  store.offerQuestion(key, "A different question");
  expect(store.read(key)).toEqual({
    text: "A different question",
    uploads: [],
  });
  store.switchDraft(key);
  expect(store.read(key)).toEqual(original);
  store.switchDraft(key);
  store.update(key, { text: "" });
  expect(store.hasDrafts()).toBe(true);
  store.adopt(key, "sent");
  expect(store.read(key)).toEqual(original);
  expect(store.hasOtherDrafts(key)).toBe(false);
  expect(store.read("sent").uploads).toEqual([]);
});

test("unconfirmed submissions move with their session and are reviewed separately, once", () => {
  const store = new StudioChatDraftStore();
  const first = { text: "Same prompt", uploads: [] };
  const second = { ...first };
  store.keepRetry("new", first);
  store.keepRetry("new", second);
  store.adopt("new", "created");
  expect(store.retry("new")).toBeUndefined();
  expect(store.hasDrafts()).toBe(true);
  store.update("created", { text: "Another question" });
  store.reviewRetry("created", second);
  expect(store.read("created").text).toBe("Another question");
  store.update("created", { text: "" });
  store.reviewRetry("created", second);
  store.update("created", { text: "" });
  store.reviewRetry("created", second);
  expect(store.retry("created")).toBe(first);
  store.reviewRetry("created", first);
  expect(store.read("created")).toEqual(first);
  expect(store.retry("created")).toBeUndefined();
});

test("a handoff never overwrites an existing conversation's draft", () => {
  const store = new StudioChatDraftStore();
  store.update("from", { text: "New unsent thought" });
  store.update("to", { text: "Existing unsent thought" });
  store.adopt("from", "to");
  expect(store.read("from").text).toBe("New unsent thought");
  expect(store.read("to").text).toBe("Existing unsent thought");
});

test("adopting a new conversation moves its draft and notifies active subscribers", () => {
  const store = new StudioChatDraftStore();
  const from = studioChatDraftKey(undefined, null);
  const to = studioChatDraftKey(undefined, "created");
  let notifications = 0;
  const unsubscribe = store.subscribe(() => notifications++);
  store.update(from, { text: "Continue this thought" });
  store.adopt(from, to);
  expect(store.read(from).text).toBe("");
  expect(store.read(to).text).toBe("Continue this thought");
  expect(notifications).toBe(2);
  unsubscribe();
  store.update(to, { text: "" });
  expect(store.read(to).text).toBe("");
  expect(notifications).toBe(2);
});
