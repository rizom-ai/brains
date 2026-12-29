import { expect, it } from "bun:test";
import {
  createPluginHarness,
  createMockAuthBackend,
} from "@brains/plugins/test";
import { createContentPipelinePlugin } from "./content-pipeline-plugins";

it("allows the owner to pause and resume the installed scheduler, never replace jobs or cron policy", async () => {
  const harness = createPluginHarness({ encryptionKey: "a".repeat(32) });
  harness
    .getMockShell()
    .getAuthRegistry()
    .bindBackend(
      createMockAuthBackend({
        resolveSession: async () => ({
          userId: "owner",
          personId: "person",
          displayName: "Owner",
          status: "active",
          permissionLevel: "admin",
          role: "admin",
          isAnchor: true,
        }),
      }),
    );
  const plugin = createContentPipelinePlugin({ ownerSchedule: true });
  await harness.installPlugin(plugin);
  await plugin.ready();
  try {
    const scheduler = plugin.getScheduler();
    const post = plugin
      .getWebRoutes?.()
      .find(
        (route) =>
          route.method === "POST" &&
          route.path === "/api/capabilities/publishing",
      );
    if (!post) throw new Error("Missing scheduling route");
    const change = async (
      action: string,
      revision: number,
      input?: unknown,
    ): Promise<Response> =>
      post.handler(
        new Request("https://brain.test/api/capabilities/publishing", {
          method: "POST",
          headers: {
            origin: "https://brain.test",
            "content-type": "application/json",
          },
          body: JSON.stringify({ action, revision, input }),
        }),
        { remoteAddress: "127.0.0.1" },
      );
    expect(scheduler.isRunning()).toBe(true);
    expect((await change("pause", 0)).status).toBe(200);
    expect(scheduler.isRunning()).toBe(false);
    expect((await change("enable", 0)).status).toBe(409);
    expect((await change("save", 1, { enabled: true })).status).toBe(400);
    expect(scheduler.isRunning()).toBe(false);
    expect((await change("enable", 1)).status).toBe(200);
    expect(scheduler.isRunning()).toBe(true);
  } finally {
    await harness.reset();
  }
});
