import { expect, it } from "bun:test";
import {
  ChatApiError,
  type ChatCanvasRequest,
  type ChatCanvasResponse,
  type ChatCanvasState,
} from "@brains/contracts/chat";
import { CanvasSession } from "./chat-canvas-session";
const entry = {
  entityType: "note",
  id: "one",
  contentHash: "initial",
  body: "original",
  created: "",
  updated: "",
  frontmatter: {},
};
function fixture(): {
  device: () => CanvasSession;
  server: {
    offline: boolean;
    denied: boolean;
    unloadable: boolean;
    hash: string;
    delay: Promise<void>;
  };
} {
  let saved: ChatCanvasState = { revision: "", value: null };
  const server = {
    offline: false,
    denied: false,
    unloadable: false,
    hash: "initial",
    delay: Promise.resolve(),
  };
  const sync = async ({
    canvas,
  }: ChatCanvasRequest): Promise<ChatCanvasResponse> => {
    await server.delay;
    if (server.offline) throw new Error("Offline");
    if (server.denied) throw new ChatApiError("sync canvas", 403);
    const conflict = !!canvas && canvas.revision !== saved.revision;
    if (canvas && !conflict)
      saved = { revision: crypto.randomUUID(), value: canvas.value };
    return { ...saved, conflict };
  };
  const device = (): CanvasSession =>
    new CanvasSession({
      session: "one",
      expectedUserId: "owner",
      sync,
      load: async (): Promise<typeof entry> => {
        if (server.unloadable) throw new Error("Offline");
        return { ...entry, contentHash: server.hash };
      },
    });
  return { device, server };
}
it("restores an application separately from its opportunity and never replaces human edits", async () => {
  const { device } = fixture();
  const a = device();
  await a.flush(true);
  const refs = [{ entityType: "opportunity", id: "one", updated: "today" }];
  a.application({ ...entry, entityType: "opportunity" }, "Budget", refs);
  a.edit({ body: "Edited" });
  a.application({ ...entry, entityType: "opportunity" }, "Replace", refs);
  await a.flush();
  const b = device();
  await b.flush(true);
  expect(b.snapshot().document?.draft).toMatchObject({
    application: refs,
    body: "Edited",
  });
});
it("goes on with an application over the opportunity its saved copy was linked to", async () => {
  const { device } = fixture();
  const a = device();
  await a.flush(true);
  const call = { ...entry, entityType: "opportunity" };
  const plan = { entityType: "note", id: "plan", updated: "yesterday" };
  a.application(call, "Budget", [
    { entityType: "opportunity", id: "one", updated: "today" },
    plan,
  ]);
  a.edit({ body: "Edited" });
  a.linked({ ...call, contentHash: "linked", updated: "now" });
  expect(await a.flush()).toBe(true);
  expect(a.snapshot().document?.entry.contentHash).toBe("linked");
  const b = device();
  await b.flush(true);
  expect(b.snapshot().document?.draft).toMatchObject({
    baseContentHash: "linked",
    body: "Edited",
    application: [
      { entityType: "opportunity", id: "one", updated: "now" },
      plan,
    ],
  });
});
it("recognizes an acknowledged revision after a lost canvas response without duplicating the edit", async () => {
  let remote: ChatCanvasState = { revision: "", value: null };
  let requests = 0;
  const a = new CanvasSession({
    session: "one",
    expectedUserId: "owner",
    load: async (): Promise<typeof entry> => entry,
    sync: async ({ canvas }): Promise<ChatCanvasResponse> => {
      requests++;
      if (canvas?.revision === remote.revision) {
        remote = { revision: "committed", value: canvas.value };
        throw new TypeError("lost response");
      }
      return { ...remote, conflict: !!canvas };
    },
  });
  a.open(entry, "");
  a.edit({ body: "my work" });
  expect(await a.flush()).toBe(false);
  expect(await a.flush()).toBe(true);
  expect(requests).toBe(3);
  expect(a.snapshot().conflict).toBeUndefined();
  expect(a.snapshot().document?.draft.body).toBe("my work");
});
it("restores the working copy independently of the saved entry, including fold, cursor and base revision", async () => {
  const { device, server } = fixture();
  const a = device();
  a.open(entry, "private reply");
  a.edit({ body: "a".repeat(105000), cursor: 85000, folded: true });
  expect(a.atRisk()).toBe(true);
  expect(await a.flush()).toBe(true);
  expect(a.atRisk()).toBe(false);
  server.hash = "changed";
  const b = device();
  await b.flush();
  expect(b.snapshot().document).toMatchObject({
    restored: true,
    answer: "",
    draft: {
      body: "a".repeat(105000),
      baseContentHash: "initial",
      cursor: 85000,
      folded: true,
    },
    entry: { body: "original", contentHash: "changed" },
  });
});
it("keeps edits made during a slow write and retries after interruption", async () => {
  const { device, server } = fixture();
  const a = device();
  await a.flush();
  a.open(entry, "");
  const delay = Promise.withResolvers<void>();
  server.delay = delay.promise;
  const wait = a.flush();
  a.edit({ body: "newest" });
  delay.resolve();
  await wait;
  const b = device();
  await b.flush();
  expect(b.snapshot().document?.draft.body).toBe("newest");
  server.offline = true;
  a.edit({ body: "offline" });
  expect(await a.flush()).toBe(false);
  expect(a.atRisk()).toBe(true);
  expect(a.snapshot().document?.draft.body).toBe("offline");
  server.offline = false;
  expect(await a.flush()).toBe(true);
  await b.flush(true);
  expect(b.snapshot().document?.draft.body).toBe("offline");
});
it("requires an explicit choice when devices race or another device clears a canvas", async () => {
  const { device } = fixture();
  const a = device();
  const b = device();
  a.open(entry, "");
  await a.flush();
  await b.flush();
  a.edit({ body: "mine" });
  b.edit({ body: "theirs" });
  await b.flush();
  expect(await a.flush()).toBe(false);
  expect(a.snapshot().conflict?.value?.body).toBe("theirs");
  expect(a.snapshot().document?.draft.body).toBe("mine");
  expect(await a.close()).toBe(false);
  await a.resolve(false);
  await b.flush(true);
  expect(b.snapshot().document?.draft.body).toBe("mine");
  expect(await a.close()).toBe(true);
  b.edit({ body: "stale" });
  expect(await b.flush()).toBe(false);
  expect(b.snapshot().conflict?.value).toBeNull();
  await b.resolve(true);
  expect(b.hasDocument()).toBe(false);
});
it("never clears a newer draft when an older entry save finishes after a focus refresh", async () => {
  const { device } = fixture();
  const a = device();
  a.open(entry, "");
  await a.flush();
  const saving = a.snapshot().document?.draft;
  const b = device();
  await b.flush();
  b.edit({ body: "newer" });
  await b.flush();
  await a.flush(true);
  expect(await a.close(saving)).toBe(false);
  const c = device();
  await c.flush();
  expect(c.snapshot().document?.draft.body).toBe("newer");
});
it("does not restore inaccessible text or silently truncate oversized drafts", async () => {
  const { device, server } = fixture();
  const a = device();
  a.open(entry, "");
  await a.flush();
  a.edit({ body: "x".repeat(250001) });
  expect(await a.flush()).toBe(false);
  expect(a.snapshot().status).toBe("too-large");
  expect(a.snapshot().document?.draft.body.length).toBe(250001);
  a.edit({ body: "edited" });
  server.denied = true;
  await a.flush();
  expect(a.hasDocument()).toBe(false);
  expect(a.snapshot().status).toBe("failed");
});
it("still says a draft is too large when a write under way fails meanwhile", async () => {
  const { device, server } = fixture();
  const a = device();
  a.open(entry, "");
  await a.flush();
  const delay = Promise.withResolvers<void>();
  server.delay = delay.promise;
  a.edit({ body: "short" });
  const writing = a.flush();
  a.edit({ body: "x".repeat(250001) });
  server.offline = true;
  delay.resolve();
  expect(await writing).toBe(false);
  expect(a.snapshot().status).toBe("too-large");
  expect(a.atRisk()).toBe(true);
});

it("says so when the other version cannot be loaded, and still asks which to keep", async () => {
  const { device, server } = fixture();
  const a = device();
  const b = device();
  a.open(entry, "");
  await a.flush();
  await b.flush();
  a.edit({ body: "Mine, longer" });
  b.edit({ body: "Theirs" });
  await b.flush();
  await a.flush();
  expect(a.snapshot().status).toBe("conflict");
  server.unloadable = true;
  await a.resolve(true);
  expect(a.snapshot().notice).toBeTruthy();
  expect(a.snapshot().conflict?.value?.body).toBe("Theirs");
  expect(a.snapshot().document?.draft.body).toBe("Mine, longer");
  server.unloadable = false;
  await a.resolve(true);
  expect(a.snapshot().status).toBe("synced");
  expect(a.snapshot().notice).toBeUndefined();
  expect(a.snapshot().document?.draft.body).toBe("Theirs");
});
