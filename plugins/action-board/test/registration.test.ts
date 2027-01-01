import { describe, expect, it } from "bun:test";
import {
  createAgentCapabilityTools,
  createServicePluginContext,
  type Plugin,
  type PluginCapabilities,
} from "@brains/plugins";
import { projectGroupingContract } from "@brains/contracts";
import {
  createMockShell,
  type MockShell,
  recordStudioWorkspaces,
  registerAll,
} from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { updateInput } from "../src/board-actions";
import { createActionBoardPlugins } from "./board-plugins";

interface Installed {
  shell: MockShell;
  plugins: Plugin[];
  capabilities: PluginCapabilities[];
}

async function installed(
  options: { executionOnly?: boolean; config?: Record<string, unknown> } = {},
): Promise<Installed> {
  const shell = createMockShell();
  const plugins = createActionBoardPlugins(options.config);
  const capabilities = await registerAll(shell, plugins, options);
  return { shell, plugins, capabilities };
}

/**
 * What the action board registers, pinned as the action-board plugin class
 * registered it. Chat moves cards through the shared lifecycle. The Inbox
 * shows blocked cards and offers to track an item as one, and Studio shows
 * the Board once the brain is ready.
 */
describe("the action board's registered surface", () => {
  it("shares the configured project key before any card exists", async () => {
    const { shell } = await installed({
      config: { projectGrouping: "initiatives" },
    });
    const studio = createServicePluginContext(shell, "studio");
    expect(await studio.messaging.request(projectGroupingContract, {})).toEqual(
      { status: "answered", data: "initiatives" },
    );
  });
  it("is the action-board service, with no resources, routes, jobs, templates, data sources or types", async () => {
    const { shell, plugins, capabilities } = await installed();
    expect(
      plugins.map(({ id, type, packageName, dependencies }) => [
        id,
        type,
        packageName,
        dependencies ?? [],
      ]),
    ).toEqual([["action-board", "service", "@brains/action-board", []]]);
    expect(capabilities.flatMap(({ resources }) => resources)).toEqual([]);
    const [instructions] = capabilities.map(
      ({ instructions: text }) => text ?? "",
    );
    expect(instructions).toContain("separate calls");
    expect(instructions).toContain("without opening the card");
    expect(instructions).toContain("one update for all the cards");
    expect(instructions).not.toMatch(/action-board_|system_transition/);
    expect(
      shell
        .getAgentCapabilityRegistry()
        .members("system_transition", "trusted"),
    ).toHaveLength(5);
    expect(instructions).not.toContain("workspace_");
    for (const plugin of plugins) {
      expect(plugin.getWebRoutes?.() ?? []).toEqual([]);
      expect(plugin.getApiRoutes?.() ?? []).toEqual([]);
    }
    expect(shell.getJobQueueService().getRegisteredTypes()).toEqual([]);
    expect([...shell.getTemplates().keys()]).toEqual([]);
    expect(shell.getDataSourceRegistry().list()).toEqual([]);
    expect(shell.getEntityRegistry().getAllEntityTypes()).toEqual([]);
  });

  it("gives chat the Board to read and act on, for trusted callers", async () => {
    for (const executionOnly of [false, true]) {
      const { capabilities } = await installed({ executionOnly });
      const tools = capabilities.flatMap(({ tools: offered }) => offered);
      expect(
        tools.map(({ name, visibility }) => ({ name, visibility })),
      ).toEqual([
        { name: "action-board_list", visibility: "trusted" },
        { name: "action-board_act", visibility: "trusted" },
      ]);
      const action = tools.find(({ name }) => name === "action-board_act")
        ?.inputSchema["action"];
      if (!action) throw new Error("action-board_act names no actions");
      expect(
        [
          "start",
          "block",
          "finish",
          "reopen",
          "drop",
          "note",
          "track",
          "create",
          "update",
          "archive",
        ].map((name) => z.safeParse(action, name).success),
      ).toEqual([...Array<boolean>(9).fill(true), false]);
    }
  });

  it("checks note and move intent on their respective chat routes only", async () => {
    const { capabilities, shell } = await installed();
    const transitions = createAgentCapabilityTools(
      shell.getAgentCapabilityRegistry(),
    ).find((t) => t.name === "system_transition");
    const move = transitions?.agentVariant?.("trusted")?.agentRequest;
    if (!move) throw new Error("Missing Board move check");
    expect(move({ action: "start" })).toContain("resume");
    expect(move({ action: "finish" })).toContain("done");
    expect(move({ action: "block" })).toBeUndefined();
    const tool = capabilities
      .flatMap((c) => c.tools)
      .find((t) => t.name === "action-board_act");
    if (!tool) throw new Error("Missing Board action tool");
    const check = tool.agentVariant?.("trusted")?.agentRequest;
    if (!check) throw new Error("Missing Board request check");
    const note = check({ action: "note" });
    expect(note).toContain("explicitly ask");
    expect(note).toContain("with a note");
    expect(note).toContain("verbatim clause");
    expect(note).toContain("reason alone");
    expect(note).toContain("negations");
    expect(check({ action: "update" })).toBeUndefined();
    expect(check({ action: "finish" })).toBeUndefined();
    expect(tool.agentRequest).toBeUndefined();
  });

  // The brain took the status field for any move, so "mark it done" waited for
  // an approval nobody was told to expect, and the card stayed where it was.
  it("keeps an edit's status for a card that also changes otherwise", () => {
    const { description } = updateInput.shape.status;

    expect(description).toContain("Only beside a new date, owner or project");
    expect(description).toContain("use system_transition");
  });

  it("brings blocked cards to the Inbox and offers tracking, in the main process only", async () => {
    const { shell } = await installed();
    const inbox = shell.getInboxRegistry();
    inbox.finalize();
    expect(inbox.getSource("action-items")?.displayName).toBe("Blocked tasks");
    const followUps = shell.getInboxFollowUpRegistry();
    followUps.finalize();
    expect(
      followUps
        .listKinds()
        .map(({ kind, label, priority, mode, permissionLevel }) => ({
          kind,
          label,
          priority,
          mode,
          permissionLevel,
        })),
    ).toEqual([
      {
        kind: "track-as-action-item",
        label: "Track as a task",
        priority: 15,
        mode: "universal",
        permissionLevel: "trusted",
      },
    ]);

    const worker = await installed({ executionOnly: true });
    worker.shell.getInboxRegistry().finalize();
    expect(worker.shell.getInboxRegistry().getSource("action-items")).toBe(
      undefined,
    );
    worker.shell.getInboxFollowUpRegistry().finalize();
    expect(worker.shell.getInboxFollowUpRegistry().listKinds()).toEqual([]);
  });

  it("opens the Board in Studio once ready and takes it off at shutdown", async () => {
    const { shell, plugins } = await installed();
    const { registered, withdrawn } = recordStudioWorkspaces(shell);
    for (const plugin of plugins) await plugin.ready?.();
    expect(
      registered.map(({ id, label, permission, pluginId, section }) => ({
        section,
        id,
        label,
        permission,
        pluginId,
      })),
    ).toEqual([
      {
        id: "action-board:board",
        label: "Tasks",
        section: "work",
        permission: "trusted",
        pluginId: "action-board",
      },
    ]);
    for (const plugin of plugins) await plugin.shutdown?.();
    expect(withdrawn).toEqual([
      { pluginId: "action-board", workspaceId: "action-board:board" },
    ]);
  });

  it("takes its projects from a grouping key, `projects` unless configured", () => {
    expect(() => createActionBoardPlugins()).not.toThrow();
    expect(() =>
      createActionBoardPlugins({ projectGrouping: "initiatives" }),
    ).not.toThrow();
    expect(() =>
      createActionBoardPlugins({ projectGrouping: "Our Projects" }),
    ).toThrow();
  });
});
