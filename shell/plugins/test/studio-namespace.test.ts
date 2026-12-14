import { describe, expect, it } from "bun:test";
import { StudioWorkspaceRegistry } from "../src";
import { createStudioNamespace } from "../src/base/studio-namespace";

// A plugin registers its workspaces into the shell's registry in every
// serving process; only a mounted Studio gives them a URL.

const tasks = {
  id: "fixture:tasks",
  label: "Tasks",
  rendererName: "DeclarativeOperatorWorkspace" as const,
  priority: 10,
  accessHandler: (): boolean => true,
  dataProvider: async (): Promise<unknown> => ({}),
};

describe("the studio namespace", () => {
  it("registers into the registry without Studio, at no URL", async () => {
    const registry = new StudioWorkspaceRegistry();
    const studio = createStudioNamespace(registry, "fixture", false);

    expect(studio.isAvailable()).toBe(true);
    expect(await studio.registerWorkspace(tasks)).toEqual({});
    expect(registry.get("fixture:tasks")?.pluginId).toBe("fixture");
  });

  it("answers the URL a mounted Studio serves the workspace at", async () => {
    const registry = new StudioWorkspaceRegistry();
    registry.mountHost({
      pluginId: "studio",
      workspaceUrl: (id) => `/studio/workspaces/${id}`,
      reservedIds: [],
    });
    const studio = createStudioNamespace(registry, "fixture", false);

    expect(await studio.registerWorkspace(tasks)).toEqual({
      workspaceUrl: "/studio/workspaces/fixture:tasks",
    });
  });

  it("withdraws the plugin's own workspaces", async () => {
    const registry = new StudioWorkspaceRegistry();
    const studio = createStudioNamespace(registry, "fixture", false);
    await studio.registerWorkspace(tasks);

    expect(await studio.unregisterWorkspace("fixture:tasks")).toBe(true);
    expect(registry.get("fixture:tasks")).toBeUndefined();
  });

  it("registers nothing in a job worker", async () => {
    const registry = new StudioWorkspaceRegistry();
    const studio = createStudioNamespace(registry, "fixture", true);

    expect(studio.isAvailable()).toBe(false);
    expect(await studio.registerWorkspace(tasks)).toBe(false);
    expect(registry.get("fixture:tasks")).toBeUndefined();
  });
});
