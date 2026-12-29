import { expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { sha256Hex } from "@brains/utils/hash";
import {
  createMockShell,
  createMemoryRuntimeStateNamespace,
} from "@brains/plugins/test";
import {
  chatCanvasLimit,
  chatCanvasResponseSchema,
  type ChatCanvasState,
  type ChatCanvasResponse,
} from "@brains/contracts/chat";
import { clearSessionCanvases, syncChatState } from "../src/chat-continuity";
const value = {
  entityType: "note",
  id: "meeting",
  baseContentHash: "first",
  body: "草".repeat(105000),
  cursor: 81000,
  folded: true,
};
const sealer = createMockShell({ encryptionKey: "test-key" })
  .getSealing()
  .forPurpose("web-chat.canvas");
function fixture(locked = false): {
  store: ReturnType<typeof createMemoryRuntimeStateNamespace>;
  rights: { conversation: boolean; entry: boolean };
  request: (
    canvas: ChatCanvasState | null,
    user?: string,
    session?: string,
    expectedUserId?: string,
  ) => Promise<Response>;
  sync: (
    canvas: ChatCanvasState | null,
    user?: string,
    session?: string,
  ) => Promise<ChatCanvasResponse>;
} {
  const store = createMemoryRuntimeStateNamespace();
  const rights = { conversation: true, entry: true };
  const request = (
    canvas: ChatCanvasState | null,
    user = "alice",
    session = "thread",
    expectedUserId = user,
  ): Promise<Response> =>
    syncChatState(
      new Request("https://studio.test/api/chat/continuity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ canvas, session, expectedUserId }),
      }),
      store,
      user,
      {
        sealer: locked ? undefined : sealer,
        conversation: async () => rights.conversation,
        entry: async () => rights.entry,
      },
    );
  const sync = async (
    canvas: ChatCanvasState | null,
    user?: string,
    session?: string,
  ): Promise<ChatCanvasResponse> =>
    chatCanvasResponseSchema.parse(
      await (await request(canvas, user, session)).json(),
    );
  return { store, rights, request, sync };
}
it("seals earlier and new canvases for the session and account, fails closed on tampering and missing keys", async () => {
  const { store, sync, request } = fixture();
  const rows = store.scoped({
    namespace: "web-chat.canvas",
    schema: z.unknown(),
  });
  const key = `${sha256Hex("thread")}:${sha256Hex("alice")}`;
  const legacy = {
    revision: "old",
    value: { ...value, body: "Private budget" },
  };
  await rows.set(key, legacy);
  expect((await sync(null)).value).toEqual(legacy.value);
  const sealed = await rows.get(key);
  expect(typeof sealed).toBe("string");
  expect(JSON.stringify(sealed)).not.toContain("Private budget");
  await sync(legacy);
  const saved = await rows.get(key);
  expect(typeof saved).toBe("string");
  expect(saved).not.toBe(sealed);
  await rows.set(`${sha256Hex("thread")}:${sha256Hex("bob")}`, saved);
  expect((await request(null, "bob")).status).toBe(503);
  expect((await fixture(true).request({ revision: "", value })).status).toBe(
    503,
  );
});
it("keeps a canvas of the longest entry, full of emoji and line breaks", async () => {
  const { sync } = fixture();
  const longest = {
    ...value,
    body: "😀😀\n\n".repeat(chatCanvasLimit / 6).padEnd(chatCanvasLimit),
  };
  expect(longest.body).toHaveLength(chatCanvasLimit);
  await sync({ value: longest, revision: "" });
  expect((await sync(null)).value).toEqual(longest);
});
it("isolates large canvas copies by principal and conversation and purges only the deleted conversation", async () => {
  const { store, sync, request } = fixture();
  const initial = { value, revision: "" };
  const saved = await sync(initial);
  expect(saved.conflict).toBe(false);
  expect((await request(null)).headers.get("Cache-Control")).toBe(
    "private, no-store",
  );
  expect((await sync(null)).value).toEqual(value);
  expect((await sync(null, "bob")).value).toBeNull();
  expect((await sync(null, "alice", "another")).value).toBeNull();
  await sync(initial, "bob");
  await sync(initial, "alice", "another");
  await clearSessionCanvases(store, "thread");
  expect((await sync(null)).value).toBeNull();
  expect((await sync(null, "bob")).value).toBeNull();
  expect((await sync(null, "alice", "another")).value).toEqual(value);
});
it("rejects simultaneous updates and prevents a late write from resurrecting a discarded canvas", async () => {
  const { sync } = fixture();
  const initial = { revision: "", value };
  const results = await Promise.all([sync(initial), sync(initial)]);
  expect(results.filter((r) => r.conflict)).toHaveLength(1);
  const revision = results[0].revision;
  const cleared = await sync({ revision, value: null });
  expect(cleared.conflict).toBe(false);
  expect(await sync({ revision, value })).toEqual({
    ...cleared,
    conflict: true,
  });
});
it("rechecks access before reads, writes and conflict disclosures", async () => {
  const { rights, request, sync } = fixture();
  const initial = { revision: "", value };
  const saved = await sync(initial);
  expect((await request(null, "alice", "thread", "bob")).status).toBe(403);
  rights.conversation = false;
  expect((await request(null)).status).toBe(404);
  rights.conversation = true;
  rights.entry = false;
  expect((await request(null)).status).toBe(403);
  expect((await request(initial)).status).toBe(403);
  expect((await request({ revision: saved.revision, value })).status).toBe(403);
  expect(
    (
      await request({
        ...initial,
        value: { ...value, body: "x".repeat(250001) },
      })
    ).status,
  ).toBe(400);
});
