import { describe, expect, it } from "bun:test";
import type { Plugin, PluginCapabilities } from "@brains/plugins";
import {
  createMockShell,
  type MockShell,
  recordStudioWorkspaces,
  registerAll,
} from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { createOpportunityAgendaPlugins } from "./agenda-plugins";

interface Installed {
  shell: MockShell;
  plugins: Plugin[];
  capabilities: PluginCapabilities[];
}

async function installed(
  options: { executionOnly?: boolean } = {},
): Promise<Installed> {
  const shell = createMockShell();
  const plugins = createOpportunityAgendaPlugins();
  const capabilities = await registerAll(shell, plugins, options);
  return { shell, plugins, capabilities };
}

describe("the opportunity agenda's registered surface", () => {
  it("is one service with its agent tools, no types, routes or templates, and its two background jobs", async () => {
    const { shell, plugins, capabilities } = await installed();
    expect(
      plugins.map(({ id, type, packageName }) => [id, type, packageName]),
    ).toEqual([
      ["opportunity-agenda", "service", "@brains/opportunity-agenda"],
    ]);
    const tools = capabilities.flatMap(({ tools: offered }) => offered);
    expect(tools.map(({ name, visibility }) => ({ name, visibility }))).toEqual(
      [
        { name: "opportunity-agenda_list", visibility: "admin" },
        { name: "opportunity-agenda_act", visibility: "admin" },
      ],
    );
    const action = tools.find(({ name }) => name === "opportunity-agenda_act")
      ?.inputSchema["action"];
    if (!action) throw new Error("opportunity-agenda_act names no actions");
    expect(
      [
        "pursue",
        "draft",
        "back",
        "win",
        "lose",
        "submit",
        "pass",
        "done",
        "decide-by",
      ].every((name) => z.safeParse(action, name).success),
    ).toBe(true);
    const [instructions] = capabilities.map(
      ({ instructions: text }) => text ?? "",
    );
    expect(instructions).toContain("lifecycle");
    expect(instructions).not.toMatch(
      /opportunity-agenda_|system_transition|pursue/,
    );
    const registry = shell.getAgentCapabilityRegistry();
    expect(registry.members("system_transition", "trusted")).toHaveLength(0);
    expect(registry.members("system_transition", "admin")).toHaveLength(7);
    expect(capabilities.flatMap(({ resources }) => resources)).toEqual([]);
    for (const plugin of plugins) {
      expect(plugin.getWebRoutes?.() ?? []).toEqual([]);
      expect(plugin.getApiRoutes?.() ?? []).toEqual([]);
    }
    expect(shell.getJobQueueService().getRegisteredTypes().sort()).toEqual([
      "opportunity-agenda:assign-pass-theme",
      "opportunity-agenda:prepare-suggestion",
    ]);
    expect([...shell.getTemplates().keys()]).toEqual([]);
    expect(shell.getEntityRegistry().getAllEntityTypes()).toEqual([]);
  });

  it("checks requests for a decision date in chat, not on direct actions or moves", async () => {
    const { capabilities } = await installed();
    const tool = capabilities
      .flatMap((c) => c.tools)
      .find((t) => t.name === "opportunity-agenda_act");
    if (!tool) throw new Error("Missing opportunity action tool");
    const check = tool.agentVariant?.("admin")?.agentRequest;
    if (!check) throw new Error("Missing decision date request check");
    expect(check({ action: "decide-by" })).toContain("expected decision date");
    expect(check({ action: "submit" })).toBeUndefined();
    expect(check({ action: "pass" })).toBeUndefined();
    expect(tool.agentRequest).toBeUndefined();
  });

  it("opens the agenda in Studio once ready, for admins, and takes it off at shutdown", async () => {
    const { shell, plugins } = await installed();
    const { registered, withdrawn } = recordStudioWorkspaces(shell);
    for (const plugin of plugins) await plugin.ready?.();
    expect(
      registered.map(({ id, label, permission, section, pluginId }) => ({
        id,
        label,
        permission,
        section,
        pluginId,
      })),
    ).toEqual([
      {
        id: "opportunity-agenda:opportunities",
        label: "Opportunities",
        permission: "admin",
        section: "library",
        pluginId: "opportunity-agenda",
      },
    ]);
    for (const plugin of plugins) await plugin.shutdown?.();
    expect(withdrawn).toEqual([
      {
        pluginId: "opportunity-agenda",
        workspaceId: "opportunity-agenda:opportunities",
      },
    ]);
  });

  it("queues a suggestion when a watch record is added, and a theme when one is passed", async () => {
    const { shell } = await installed();
    const record = (
      id: string,
      metadata: Record<string, unknown>,
    ): Record<string, unknown> => ({
      id,
      entityType: "opportunity",
      content: "Why it may fit.",
      created: "2026-12-11T12:00:00.000Z",
      updated: "2026-12-11T12:00:00.000Z",
      visibility: "restricted",
      contentHash: "hash",
      metadata: {
        title: id,
        kind: "grant",
        applicant: "foundation",
        ...metadata,
      },
    });
    const bus = shell.getMessageBus();
    await bus.send({
      type: "entity:created",
      payload: {
        entityType: "opportunity",
        entityId: "okf",
        entity: record("okf", { status: "watch" }),
      },
      sender: "test",
    });
    await bus.send({
      type: "entity:updated",
      payload: {
        entityType: "opportunity",
        entityId: "old",
        entity: record("old", { status: "passed", passedReason: "Too small" }),
      },
      sender: "test",
    });
    const jobs = await shell.getJobQueueService().getActiveJobs();
    expect(jobs.map((job) => [job.type, JSON.parse(job.data)]).sort()).toEqual([
      ["opportunity-agenda:assign-pass-theme", { opportunityId: "old" }],
      ["opportunity-agenda:prepare-suggestion", { opportunityId: "okf" }],
    ]);
  });

  it("opens nothing in a worker process", async () => {
    const { shell, plugins } = await installed({ executionOnly: true });
    const { registered } = recordStudioWorkspaces(shell);
    for (const plugin of plugins) await plugin.ready?.();
    expect(registered).toEqual([]);
  });
});
