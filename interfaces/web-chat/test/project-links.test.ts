import { expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { syncChatState } from "../src/chat-continuity";

it("checks both addresses before linking, isolates accounts, and permits personal unlink after revocation", async () => {
  const store = createMemoryRuntimeStateNamespace();
  const projectId = `work-${"b".repeat(64)}`;
  const link = { projectId, conversationId: "first", linked: true };
  let allowEntry = false;
  let allowThread = false;
  const sync = (
    user: string,
    projectLink?: typeof link,
    expectedUserId = user,
  ): Promise<Response> =>
    syncChatState(
      new Request("https://example.test/api/chat/continuity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedUserId, projectLink }),
      }),
      store,
      user,
      {
        conversation: async (id) => allowThread && id === "first",
        entry: async (ref) =>
          allowEntry && ref.entityType === "project" && ref.id === projectId,
      },
    );
  expect((await sync("alice", link)).status).toBe(403);
  allowThread = true;
  expect((await sync("alice", link)).status).toBe(403);
  allowEntry = true;
  expect((await sync("bob", link, "alice")).status).toBe(403);
  expect(
    (await sync("alice", { ...link, projectId: "portfolio" })).status,
  ).toBe(400);
  expect((await sync("alice", link)).status).toBe(200);
  expect((await sync("alice", link)).status).toBe(200);
  expect(await (await sync("alice")).json()).toMatchObject({
    projectLinks: [[projectId, "first"]],
  });
  expect(await (await sync("bob")).json()).not.toHaveProperty("projectLinks");
  allowEntry = false;
  allowThread = false;
  expect(
    await (await sync("alice", { ...link, linked: false })).json(),
  ).toMatchObject({ projectLinks: [] });
  expect(await (await sync("alice")).json()).toMatchObject({
    projectLinks: [],
  });
});
