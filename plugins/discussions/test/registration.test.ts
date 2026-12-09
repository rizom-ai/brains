import { describe, expect, it } from "bun:test";
import {
  discussionDetailContract,
  discussionObservedContract,
  type DiscussionObservation,
} from "@brains/contracts";
import {
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import {
  createMockShell,
  createPluginHarness,
  registerAll,
} from "@brains/plugins/test";
import { createDiscussionsPackage } from "../src";

function discussionsPlugins(): Plugin[] {
  return instantiatePluginPackageDefinition(
    createDiscussionsPackage(),
    {},
    { name: "@brains/discussions", version: "0.0.0-test" },
    { pluginId: "discussions" },
  );
}

const observation: DiscussionObservation = {
  source: "hacker-news",
  sourceName: "Hacker News",
  externalId: "46000001",
  url: "https://news.ycombinator.com/item?id=46000001",
  title: "Show HN: Paperstage",
  matchedUrl: "https://paperstage.tech/",
  createdAt: "2026-12-09T16:00:00.000Z",
  points: 3,
  commentCount: 1,
};

const admin = { permissionLevel: "admin" as const };

describe("the discussions package's registered surface", () => {
  it("is the discussion entity and the discussions service", () => {
    expect(
      discussionsPlugins().map(({ id, type, packageName }) => [
        id,
        type,
        packageName,
      ]),
    ).toEqual([
      ["discussion", "entity", "@brains/discussions"],
      ["discussions", "service", "@brains/discussions"],
    ]);
  });

  it("keeps discussions restricted, as YAML, out of search and projections", async () => {
    const shell = createMockShell();
    await registerAll(shell, discussionsPlugins());
    const registry = shell.getEntityRegistry();
    expect(registry.getEntityTypeConfig("discussion")).toMatchObject({
      embeddable: false,
      fullTextSearchable: false,
      projectionSource: false,
      projectionSourceRole: "excluded",
    });
    expect(registry.getPersistValidator("discussion")).toBeFunction();
  });

  it("offers the Discussions Inbox source, and keeps observations in the main process only", async () => {
    const main = createMockShell();
    await registerAll(main, discussionsPlugins());
    main.getInboxRegistry().finalize();
    expect(
      main
        .getInboxRegistry()
        .listSources()
        .map(({ sourceId, displayName }) => [sourceId, displayName]),
    ).toEqual([["discussions", "Discussions"]]);
    expect(
      main.getMessageBus().getHandlerCount(discussionObservedContract.name),
    ).toBe(1);

    const worker = createMockShell();
    await registerAll(worker, discussionsPlugins(), { executionOnly: true });
    expect(
      worker.getMessageBus().getHandlerCount(discussionObservedContract.name),
    ).toBe(0);
  });

  it("lists an observed thread in the Inbox and reads its comments from its source", async () => {
    const harness = createPluginHarness();
    for (const plugin of discussionsPlugins()) {
      await harness.installPlugin(plugin);
    }
    harness.subscribe(discussionDetailContract.name, async () => ({
      success: true,
      data: {
        comments: [
          {
            author: "pg",
            createdAt: "2026-12-09T16:30:00.000Z",
            text: "Neat.",
          },
        ],
      },
    }));

    const response = await harness
      .getServiceContext("hacker-news")
      .messaging.request(discussionObservedContract, observation);
    expect(response).toEqual({ status: "answered", data: {} });

    const inbox = harness.getMockShell().getInboxRegistry();
    inbox.finalize();
    const source = inbox.getSource("discussions");
    if (!source) throw new Error("no discussions source");
    const items = await source.list();
    expect(items.map((item) => [item.id, item.title])).toEqual([
      ["hacker-news-46000001", "Hacker News: Show HN: Paperstage"],
    ]);

    const detail = await source.resolveDetail?.(
      "hacker-news-46000001",
      admin,
      new AbortController().signal,
    );
    expect(detail?.text).toContain("pg · 2026-12-09 16:30 UTC\nNeat.");

    await source.act("hacker-news-46000001", "done", admin);
    expect(await source.list()).toEqual([]);
  });
});
