import { describe, expect, it } from "bun:test";
import type {
  PluginCapabilities,
  StudioWorkspaceActor,
  ToolContext,
} from "@brains/plugins";
import {
  createPluginHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";

import { createUnifiedInboxPlugin } from "./unified-inbox-plugin";

const admin: StudioWorkspaceActor = {
  interfaceType: "agent",
  userId: "admin-user",
  actor: { kind: "user", userId: "admin-user" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

describe("unified inbox headless reader", () => {
  it("serves the agent its Inbox workspace without HTTP, Studio, or Dashboard plugins", async () => {
    const harness = createPluginHarness({
      logContext: "unified-inbox-headless-test",
    });
    const shell = harness.getMockShell();
    const { registered } = recordStudioWorkspaces(shell, { host: false });
    shell.getInboxRegistry().registerSource("mail-plugin", {
      sourceId: "mail-items",
      displayName: "Email Triage",
      list: async () => [
        {
          id: "mail-high",
          title: "Attention mail-high",
          receivedAt: "2026-08-04T10:00:00.000Z",
          urgency: "high",
          actions: [{ id: "dismiss", label: "Dismiss" }],
        },
      ],
      act: async () => undefined,
    });
    const plugin = createUnifiedInboxPlugin();
    const capabilities = await harness.installPlugin(plugin);
    await harness.finalizeRegistration();
    await plugin.ready?.();

    expect(shell.servesHttp()).toBe(false);
    expect(shell.hasPlugin("studio")).toBe(false);
    expect(shell.hasPlugin("dashboard")).toBe(false);
    expect(capabilities.tools.map(({ name }) => name)).toEqual([
      "unified-inbox_list",
    ]);
    expect(plugin.getWebRoutes?.()).toEqual([]);
    expect(shell.getDataSourceRegistry().has("unified-inbox:inbox")).toBe(
      false,
    );
    expect((await shell.getAppInfo()).interactions).not.toContainEqual(
      expect.objectContaining({ id: "unified-inbox" }),
    );
    expect(registered.map(({ id }) => id)).toEqual(["unified-inbox:inbox"]);

    const registry = shell.getStudioWorkspaceRegistry();
    expect(registry.workspaceUrlOf("unified-inbox:inbox")).toBeUndefined();
    const agent = registry.get("unified-inbox:inbox")?.agent;
    if (!agent) throw new Error("The Inbox has no agent surface");
    expect(await agent.dataProvider(admin, {})).toMatchObject({
      snapshot: {
        total: 1,
        entries: [{ item: { title: "Attention mail-high" } }],
      },
    });
  });
});

describe("the Inbox read", () => {
  async function install(): Promise<PluginCapabilities> {
    const harness = createPluginHarness({
      logContext: "unified-inbox-read-test",
    });
    harness
      .getMockShell()
      .getInboxRegistry()
      .registerSource("mail-plugin", {
        sourceId: "mail-items",
        displayName: "Email Triage",
        list: async () => [
          {
            id: "mail-high",
            title: "Attention mail-high",
            summary: "A content-safe routing summary.",
            receivedAt: "2026-08-04T10:00:00.000Z",
            urgency: "high",
            actions: [{ id: "dismiss", label: "Dismiss", confirm: true }],
          },
          {
            id: "mail-low",
            title: "Attention mail-low",
            receivedAt: "2026-08-03T10:00:00.000Z",
            urgency: "normal",
            actions: [{ id: "dismiss", label: "Dismiss", confirm: true }],
          },
        ],
        resolveDetail: async () => ({
          kind: "plain",
          text: "Original request text",
          truncated: false,
        }),
        act: async () => undefined,
      });
    const capabilities = await harness.installPlugin(
      createUnifiedInboxPlugin(),
    );
    await harness.finalizeRegistration();
    return capabilities;
  }

  const caller: ToolContext = {
    interfaceType: "agent",
    actor: { kind: "user", userId: "admin-user" },
    userPermissionLevel: "admin",
    isAnchor: true,
  };

  it("is the agent's tool unified-inbox_list, for admins", async () => {
    const tool = (await install()).tools.find(
      ({ name }) => name === "unified-inbox_list",
    );

    expect(tool?.visibility).toBe("admin");
    expect(tool?.description).toContain("Inbox");
  });

  it("lists each item with the ids and actions it is acted on by", async () => {
    const tool = (await install()).tools.find(
      ({ name }) => name === "unified-inbox_list",
    );

    const response = await tool?.handler({ limit: 1 }, caller);

    expect(response).toEqual({
      success: true,
      data: {
        summary: { open: 2, high: 1 },
        sources: [
          {
            sourceId: "mail-items",
            displayName: "Email Triage",
            open: 2,
            high: 1,
            available: true,
          },
        ],
        items: [
          {
            sourceId: "mail-items",
            itemId: "mail-high",
            title: "Attention mail-high",
            summary: "A content-safe routing summary.",
            receivedAt: "2026-08-04T10:00:00.000Z",
            urgency: "high",
            actions: [{ id: "dismiss", label: "Dismiss", confirm: true }],
          },
        ],
        errors: [],
        total: 2,
        offset: 0,
      },
    });
  });

  it("pages on with an offset", async () => {
    const tool = (await install()).tools.find(
      ({ name }) => name === "unified-inbox_list",
    );

    const response = JSON.stringify(
      await tool?.handler({ offset: 1, limit: 1 }, caller),
    );

    expect(response).toContain('"itemId":"mail-low"');
    expect(response).not.toContain('"itemId":"mail-high"');
  });

  it("keeps original message text out", async () => {
    const tool = (await install()).tools.find(
      ({ name }) => name === "unified-inbox_list",
    );

    const response = JSON.stringify(await tool?.handler({}, caller));

    expect(response).not.toContain("Original request text");
  });
});
