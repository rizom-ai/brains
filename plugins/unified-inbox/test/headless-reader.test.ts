import { describe, expect, it } from "bun:test";
import type { PluginCapabilities, ToolContext } from "@brains/plugins";
import {
  createPluginHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";

import { createUnifiedInboxPlugin } from "./unified-inbox-plugin";

const admin: ToolContext = {
  interfaceType: "agent",
  actor: { kind: "user", userId: "admin-user" },
  userPermissionLevel: "admin",
  isAnchor: true,
};

describe("unified inbox headless reader", () => {
  it("serves the agent its Inbox tools without HTTP, Studio, or Dashboard plugins", async () => {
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
      "unified-inbox_act",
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
    // The agent reads and acts through its own tools, not the page.
    expect(registry.get("unified-inbox:inbox")?.agent).toBeUndefined();
    expect(
      await capabilities.tools
        .find(({ name }) => name === "unified-inbox_list")
        ?.handler({}, admin),
    ).toMatchObject({
      success: true,
      data: { total: 1, items: [{ title: "Attention mail-high" }] },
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

describe("acting on Inbox items", () => {
  async function install(): Promise<{
    readonly tools: PluginCapabilities["tools"];
    readonly acted: string[];
  }> {
    const harness = createPluginHarness({
      logContext: "unified-inbox-act-test",
    });
    const open = new Set(["mail-1", "mail-2", "mail-3"]);
    const acted: string[] = [];
    harness
      .getMockShell()
      .getInboxRegistry()
      .registerSource("mail-plugin", {
        sourceId: "mail-items",
        displayName: "Email Triage",
        list: async () =>
          [...open].map((id) => ({
            id,
            title: `Mail ${id}`,
            receivedAt: "2026-08-04T10:00:00.000Z",
            urgency: "normal" as const,
            actions: [
              { id: "archive", label: "Archive", confirm: true },
              { id: "snooze", label: "Snooze" },
            ],
          })),
        act: async (itemId, actionId, actor) => {
          acted.push(`${actionId} ${itemId} at ${actor.permissionLevel}`);
          open.delete(itemId);
        },
      });
    const capabilities = await harness.installPlugin(
      createUnifiedInboxPlugin(),
    );
    await harness.finalizeRegistration();
    return { tools: capabilities.tools, acted };
  }

  const caller: ToolContext = {
    interfaceType: "agent",
    actor: { kind: "user", userId: "admin-user" },
    userPermissionLevel: "admin",
    isAnchor: true,
  };

  function tool(
    tools: PluginCapabilities["tools"],
    name: string,
  ): PluginCapabilities["tools"][number] {
    const found = tools.find((entry) => entry.name === name);
    if (!found) throw new Error(`No ${name}`);
    return found;
  }

  it("is the agent's tool unified-inbox_act, for admins only", async () => {
    const act = tool((await install()).tools, "unified-inbox_act");

    expect(act.visibility).toBe("admin");
    expect(act.description).toContain("Inbox");
    expect(act.inputSchemaFor?.("trusted")).toBeUndefined();
  });

  it("closes two items in one confirmed run, and a read afterwards lists neither", async () => {
    const { tools, acted } = await install();
    const act = tool(tools, "unified-inbox_act");
    const items = [
      { sourceId: "mail-items", itemId: "mail-1", actionId: "archive" },
      { sourceId: "mail-items", itemId: "mail-2", actionId: "snooze" },
    ];

    const asked = await act.handler({ action: "run", items }, caller);
    expect(asked).toMatchObject({
      needsConfirmation: true,
      preview: '1. Archive "Mail mail-1"?\n2. Snooze "Mail mail-2"?',
    });
    expect(acted).toEqual([]);
    if (!("needsConfirmation" in asked)) throw new Error("Not asked");
    const done = await act.handler(asked.args, caller);

    expect(done).toMatchObject({
      success: true,
      data: { done: 2, skipped: 0, failed: 0 },
    });
    expect(acted).toEqual([
      "archive mail-1 at admin",
      "snooze mail-2 at admin",
    ]);
    const listed = JSON.stringify(
      await tool(tools, "unified-inbox_list").handler({}, caller),
    );
    expect(listed).toContain('"itemId":"mail-3"');
    expect(listed).not.toContain('"itemId":"mail-1"');
    expect(listed).not.toContain('"itemId":"mail-2"');
  });

  it("refuses the batch when a source does not offer the action, and runs nothing", async () => {
    const { tools, acted } = await install();

    const response = await tool(tools, "unified-inbox_act").handler(
      {
        action: "run",
        items: [
          { sourceId: "mail-items", itemId: "mail-1", actionId: "archive" },
          { sourceId: "mail-items", itemId: "mail-2", actionId: "delete" },
        ],
      },
      caller,
    );

    expect(response).toMatchObject({ success: false, code: "not_found" });
    expect(JSON.stringify(response)).toContain("Item 2");
    expect(acted).toEqual([]);
  });
});
