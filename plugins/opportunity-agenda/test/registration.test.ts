import { describe, expect, it } from "bun:test";
import type { Plugin, PluginCapabilities } from "@brains/plugins";
import {
  createMockShell,
  type MockShell,
  registerAll,
} from "@brains/plugins/test";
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

/** Studio, as the shell answers a workspace registration over the bus. */
function studio(shell: MockShell): {
  registered: unknown[];
  unregistered: unknown[];
} {
  const registered: unknown[] = [];
  const unregistered: unknown[] = [];
  const bus = shell.getMessageBus();
  bus.subscribe<Record<string, unknown>, { workspaceUrl: string }>(
    "studio:register-workspace",
    async ({ payload }) => {
      registered.push({
        id: payload["id"],
        label: payload["label"],
        permission: payload["permission"],
        section: payload["section"],
        pluginId: payload["pluginId"],
      });
      return {
        success: true,
        data: {
          workspaceUrl: "/studio/workspaces/opportunity-agenda%3Aopportunities",
        },
      };
    },
  );
  bus.subscribe("studio:unregister-workspace", async ({ payload }) => {
    unregistered.push(payload);
    return { success: true };
  });
  return { registered, unregistered };
}

describe("the opportunity agenda's registered surface", () => {
  it("is one service with no tools, types, routes or templates, and its two background jobs", async () => {
    const { shell, plugins, capabilities } = await installed();
    expect(
      plugins.map(({ id, type, packageName }) => [id, type, packageName]),
    ).toEqual([
      ["opportunity-agenda", "service", "@brains/opportunity-agenda"],
    ]);
    expect(capabilities.flatMap(({ tools }) => tools)).toEqual([]);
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

  it("opens the agenda in Studio once ready, for admins, and takes it off at shutdown", async () => {
    const { shell, plugins } = await installed();
    const { registered, unregistered } = studio(shell);
    for (const plugin of plugins) await plugin.ready?.();
    expect(registered).toEqual([
      {
        id: "opportunity-agenda:opportunities",
        label: "Opportunities",
        permission: "admin",
        section: "home",
        pluginId: "opportunity-agenda",
      },
    ]);
    for (const plugin of plugins) await plugin.shutdown?.();
    expect(unregistered).toEqual([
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
    const { registered } = studio(shell);
    for (const plugin of plugins) await plugin.ready?.();
    expect(registered).toEqual([]);
  });
});
