import { describe, expect, it } from "bun:test";
import type { Plugin, PluginCapabilities } from "@brains/plugins";
import {
  createMockShell,
  type MockShell,
  registerAll,
} from "@brains/plugins/test";
import { createOpportunityBoardPlugins } from "./board-plugins";

interface Installed {
  shell: MockShell;
  plugins: Plugin[];
  capabilities: PluginCapabilities[];
}

async function installed(
  options: { executionOnly?: boolean } = {},
): Promise<Installed> {
  const shell = createMockShell();
  const plugins = createOpportunityBoardPlugins();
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
          workspaceUrl: "/studio/workspaces/opportunity-board%3Aopportunities",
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

describe("the opportunity board's registered surface", () => {
  it("is one service with no tools, types, routes, jobs or templates", async () => {
    const { shell, plugins, capabilities } = await installed();
    expect(
      plugins.map(({ id, type, packageName }) => [id, type, packageName]),
    ).toEqual([["opportunity-board", "service", "@brains/opportunity-board"]]);
    expect(capabilities.flatMap(({ tools }) => tools)).toEqual([]);
    expect(capabilities.flatMap(({ resources }) => resources)).toEqual([]);
    for (const plugin of plugins) {
      expect(plugin.getWebRoutes?.() ?? []).toEqual([]);
      expect(plugin.getApiRoutes?.() ?? []).toEqual([]);
    }
    expect(shell.getJobQueueService().getRegisteredTypes()).toEqual([]);
    expect([...shell.getTemplates().keys()]).toEqual([]);
    expect(shell.getEntityRegistry().getAllEntityTypes()).toEqual([]);
  });

  it("opens the board in Studio once ready, for admins, and takes it off at shutdown", async () => {
    const { shell, plugins } = await installed();
    const { registered, unregistered } = studio(shell);
    for (const plugin of plugins) await plugin.ready?.();
    expect(registered).toEqual([
      {
        id: "opportunity-board:opportunities",
        label: "Opportunities",
        permission: "admin",
        section: "home",
        pluginId: "opportunity-board",
      },
    ]);
    for (const plugin of plugins) await plugin.shutdown?.();
    expect(unregistered).toEqual([
      {
        pluginId: "opportunity-board",
        workspaceId: "opportunity-board:opportunities",
      },
    ]);
  });

  it("opens nothing in a worker process", async () => {
    const { shell, plugins } = await installed({ executionOnly: true });
    const { registered } = studio(shell);
    for (const plugin of plugins) await plugin.ready?.();
    expect(registered).toEqual([]);
  });
});
