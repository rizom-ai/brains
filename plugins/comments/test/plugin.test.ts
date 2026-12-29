import { describe, expect, it } from "bun:test";
import {
  commentActContract,
  commentListContract,
  commentProposeContract,
  commentWaitContract,
} from "@brains/contracts";
import {
  SYSTEM_CHANNELS,
  baseEntitySchema,
  type BaseEntity,
  type Plugin,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import {
  createMockShell,
  createPluginHarness,
  registerAll,
} from "@brains/plugins/test";
import { createCommentPlugins } from "./comment-plugins";
import { BODY, NoteAdapter, doc, noor, rejection } from "./helpers/store";

const never = {
  create: "never",
  update: "never",
  delete: "never",
  extract: "never",
  publish: "never",
};

async function installed(options: { executionOnly?: boolean } = {}): Promise<{
  shell: ReturnType<typeof createMockShell>;
  plugins: Plugin[];
  capabilities: Awaited<ReturnType<typeof registerAll>>;
}> {
  const shell = createMockShell();
  const plugins = createCommentPlugins();
  const capabilities = await registerAll(shell, plugins, options);
  return { shell, plugins, capabilities };
}

async function running(): Promise<
  ReturnType<typeof createPluginHarness<Plugin>>
> {
  const harness = createPluginHarness<Plugin>();
  for (const plugin of createCommentPlugins()) {
    await harness.installPlugin(plugin);
  }
  await harness.finalizeRegistration();
  return harness;
}

describe("the comments package's registered surface", () => {
  it("is the comment type beside the service that keeps threads, with the brain's tools and no routes or jobs", async () => {
    const { shell, plugins, capabilities } = await installed();
    const tools = capabilities.flatMap(({ tools: offered }) => offered);
    expect(tools.map(({ name, visibility }) => ({ name, visibility }))).toEqual(
      [
        { name: "comments_list", visibility: "trusted" },
        { name: "comments_act", visibility: "trusted" },
      ],
    );
    const action = tools.find(({ name }) => name === "comments_act")
      ?.inputSchema["action"];
    if (!action) throw new Error("comments_act names no actions");
    expect(
      ["comment", "reply", "resolve", "reopen"].every(
        (name) => z.safeParse(action, name).success,
      ),
    ).toBe(true);
    expect(z.safeParse(action, "remove").success).toBe(false);
    expect(
      plugins.map(({ id, type, packageName }) => [id, type, packageName]),
    ).toEqual([
      ["comment", "entity", "@brains/comments"],
      ["comments", "service", "@brains/comments"],
    ]);
    for (const plugin of plugins) {
      expect(plugin.getWebRoutes?.() ?? []).toEqual([]);
      expect(plugin.getApiRoutes?.() ?? []).toEqual([]);
    }
    expect(shell.getJobQueueService().getRegisteredTypes()).toEqual([]);
  });

  it("registers the comment type: system, written only by the brain, and out of search, embeddings and projections", async () => {
    const { shell } = await installed();
    const registry = shell.getEntityRegistry();
    expect(registry.getAllEntityTypes()).toEqual(["comment"]);
    expect(registry.getEntityTypeConfig("comment")).toMatchObject({
      classification: "system",
      actionPolicy: never,
      embeddable: false,
      fullTextSearchable: false,
      includeInBroadSearch: false,
      projectionSource: false,
      projectionSourceRole: "excluded",
    });
  });

  it("never stores a public thread", async () => {
    const { shell } = await installed();
    const validate = shell.getEntityRegistry().getPersistValidator("comment");
    expect(validate).toBeFunction();
    const persisted = async (
      visibility: "public" | "shared" | "restricted",
    ): Promise<void> => {
      await validate?.(
        {
          id: "note:lantern-night:20261224T140200Z",
          entityType: "comment",
          content: "x",
          metadata: {},
          visibility,
          contentHash: "h",
          created: "2026-12-24T14:02:00.000Z",
          updated: "2026-12-24T14:02:00.000Z",
        },
        { operation: "create" },
      );
    };
    expect(await rejection(persisted("public"))).toContain("never public");
    await persisted("shared");
    await persisted("restricted");
  });
});

describe("the comments service", () => {
  it("narrows a suggestion stored for the whole team before it was kept to its people, once startup content settles", async () => {
    const harness = await running();
    harness
      .getEntityRegistry()
      .registerEntityType("note", baseEntitySchema, new NoteAdapter());
    harness.addEntities([
      {
        id: "lantern-night",
        entityType: "note",
        content: doc(BODY),
        metadata: { title: "Lantern night" },
        visibility: "shared",
        contentHash: "h",
        created: "2026-12-24T12:00:00.000Z",
        updated: "2026-12-24T12:00:00.000Z",
      },
    ]);
    await harness
      .getServiceContext("comments")
      .messaging.request(commentProposeContract, {
        entityType: "note",
        entityId: "lantern-night",
        quote: "The lanterns go out at eleven",
        remarks: [
          {
            by: noor.userId,
            name: noor.displayName,
            at: "2026-12-24T13:40:00.000Z",
            text: "Is eleven right?",
          },
        ],
        conversationId: "room-board",
        audience: [noor.userId],
        key: "room-board:12",
      });
    const service = harness.getEntityService();
    const read = (
      visibilityScope: "shared" | "restricted",
    ): Promise<BaseEntity[]> =>
      service.listEntities({
        entityType: "comment",
        options: { filter: { visibilityScope } },
      });
    const [stored] = await read("restricted");
    if (!stored) throw new Error("Nothing was proposed");
    await service.updateEntity({ entity: { ...stored, visibility: "shared" } });
    expect(await read("shared")).toHaveLength(1);

    await harness.sendMessage(
      SYSTEM_CHANNELS.startupContentSettled,
      { timestamp: "2026-12-25T08:00:00.000Z" },
      "shell",
      true,
    );

    expect(await read("shared")).toEqual([]);
    expect(await read("restricted")).toHaveLength(1);
  });

  it("answers people where the brain is served, in words they can be shown", async () => {
    const harness = await running();
    const { messaging } = harness.getServiceContext("comments");
    expect(
      await messaging.request(commentListContract, {
        entityType: "note",
        entityId: "no-such-note",
        person: noor,
      }),
    ).toEqual({
      status: "failed",
      error: { code: "not_found", message: "There is no such entry" },
    });
    expect(
      await messaging.request(commentActContract, {
        action: { act: "resolve", threadId: "note:x:1" },
        person: noor,
      }),
    ).toEqual({
      status: "failed",
      error: { code: "not_found", message: "There is no such thread" },
    });
  });

  it("takes what the brain proposes in every process, people's requests only where it is served", async () => {
    const proposal = {
      entityType: "note",
      entityId: "no-such-note",
      quote: "The lanterns go out at eleven",
      remarks: [
        {
          by: noor.userId,
          name: noor.displayName,
          at: "2026-12-24T13:40:00.000Z",
          text: "Is eleven right?",
        },
      ],
      conversationId: "room-lantern-night",
      key: "room-lantern-night:12",
    };
    const served = (await running()).getServiceContext("comments").messaging;
    expect(await served.request(commentProposeContract, proposal)).toEqual({
      status: "answered",
      data: { outcome: "no-entry" },
    });

    // A worker reads conversations too, and serves no people.
    const bus = (
      await installed({ executionOnly: true })
    ).shell.getMessageBus();
    expect(bus.hasHandlers?.(commentProposeContract.name)).toBe(true);
    expect(bus.hasHandlers?.(commentListContract.name)).toBe(false);
    expect(bus.hasHandlers?.(commentActContract.name)).toBe(false);
  });

  it("says at once what is current to whoever has seen nothing yet", async () => {
    const harness = await running();
    const { messaging } = harness.getServiceContext("comments");
    const first = await messaging.request(commentWaitContract, {
      entityType: "note",
      entityId: "lantern-night",
    });
    expect(first.status).toBe("answered");
    const again = await messaging.request(commentWaitContract, {
      entityType: "note",
      entityId: "lantern-night",
      seen: "another-feed:3",
    });
    expect(again).toEqual(first);
  });
});
