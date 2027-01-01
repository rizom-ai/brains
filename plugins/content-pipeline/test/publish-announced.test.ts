import { afterEach, describe, expect, it } from "bun:test";
import {
  internalPublishProvider,
  publishCompletedChannel,
  PublishNotSentError,
  publishRegisterContract,
  publishRequestContract,
  type PublishCompletedPayload,
  type PublishProvider,
} from "@brains/contracts";
import {
  createPluginHarness,
  type PluginTestHarness,
} from "@brains/plugins/test";
import { waitUntil } from "@brains/test-utils";
import {
  createContentPipelinePlugin,
  type ContentPipelineTestPlugin,
} from "./content-pipeline-plugins";

/**
 * What follows a publish, such as a newsletter of a post, hears of it the
 * same way whether it was published in its turn or by a person, now.
 */
describe("a publish that succeeded is announced", () => {
  const plugins: ContentPipelineTestPlugin[] = [];
  afterEach(async () => {
    for (const plugin of plugins.splice(0)) await plugin.shutdown();
  });

  const routes = {
    "by a person, now": async ({ harness }: Brain): Promise<void> => {
      await harness.sendMessage(publishRequestContract.name, {
        entityType: "post",
        id: "tea",
        userId: "operator",
        permissionLevel: "admin",
      });
    },
    "in its turn": async ({ plugin }: Brain): Promise<void> => {
      await plugin.getPublicationQueueService().enqueue("post", "tea");
    },
  };

  interface Brain {
    harness: PluginTestHarness<ContentPipelineTestPlugin>;
    plugin: ContentPipelineTestPlugin;
    announced: PublishCompletedPayload[];
    status: () => Promise<unknown>;
  }

  async function brain(
    provider: PublishProvider = internalPublishProvider,
    metadata: Record<string, unknown> = {},
  ): Promise<Brain> {
    const harness = createPluginHarness<ContentPipelineTestPlugin>({});
    const plugin = createContentPipelinePlugin({});
    plugins.push(plugin);
    await harness.installPlugin(plugin);
    const announced: PublishCompletedPayload[] = [];
    harness.subscribe<PublishCompletedPayload>(
      publishCompletedChannel.name,
      async ({ payload }) => {
        announced.push(payload);
        return { success: true };
      },
    );
    await harness.sendMessage(publishRegisterContract.name, {
      entityType: "post",
      provider,
    });
    harness.addEntities([
      {
        id: "tea",
        entityType: "post",
        content: "Steep it.",
        metadata: { title: "Tea", status: "draft", ...metadata },
      },
    ]);
    await plugin.ready();
    return {
      harness,
      plugin,
      announced,
      status: async () =>
        (
          await harness
            .getEntityService()
            .getEntity({ entityType: "post", id: "tea" })
        )?.metadata["status"],
    };
  }

  const TEA = {
    entityType: "post",
    entityId: "tea",
    result: { id: "internal" },
  };

  it.each(Object.entries(routes))("once: %s", async (_how, publish) => {
    const opened = await brain();
    await publish(opened);
    await waitUntil(
      () => opened.announced.length > 0,
      "the publish to be announced",
      { timeoutMs: 5_000 },
    );
    expect(opened.announced).toEqual([TEA]);
  });

  it.each(Object.entries(routes))(
    "as not the first one when it has its date already: %s",
    async (_how, publish) => {
      const opened = await brain(internalPublishProvider, {
        publishedAt: "2026-01-01T00:00:00.000Z",
      });
      await publish(opened);
      await waitUntil(
        () => opened.announced.length > 0,
        "the publish to be announced",
        { timeoutMs: 5_000 },
      );
      expect(opened.announced).toEqual([{ ...TEA, republished: true }]);
    },
  );

  it.each([
    ["was refused", new PublishNotSentError("no"), "draft"],
    ["may have gone out", new Error("socket hang up"), "unconfirmed"],
  ])("and one that %s is not", async (_what, thrown, status) => {
    const opened = await brain({
      name: "elsewhere",
      publish: () => Promise.reject(thrown),
    });
    await routes["by a person, now"](opened);
    expect(await opened.status()).toBe(status);
    expect(opened.announced).toEqual([]);
  });
});
