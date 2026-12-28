import { describe, expect, it } from "bun:test";
import {
  StudioWorkspaceRegistry,
  type StudioWorkspaceRegistration,
} from "../src";

// The brain keeps one workspace registry, Studio or not: plugins register
// into it in every serving process, and Studio, when it mounts, serves them
// at its URLs and keeps its own ids to itself.

function workspace(
  id: string,
  pluginId = "fixture",
): StudioWorkspaceRegistration {
  return {
    id,
    pluginId,
    label: id,
    rendererName: "DeclarativeOperatorWorkspace",
    priority: 10,
    accessHandler: () => true,
    dataProvider: async () => ({}),
  };
}

const host = {
  pluginId: "studio",
  workspaceUrl: (id: string): string => `/studio/workspaces/${id}`,
  reservedIds: ["studio:overview"],
};

describe("StudioWorkspaceRegistry", () => {
  it("discovers one authorized Library provider per lifecycle and removes it with the plugin", async () => {
    const registry = new StudioWorkspaceRegistry();
    const actor = {
      interfaceType: "studio",
      userId: "usr_viewer",
      actor: { kind: "user", userId: "usr_viewer" },
      userPermissionLevel: "admin",
      visibilityScope: "restricted",
      isAnchor: true,
    } as const;
    const lifecycle = {
      entityType: "story",
      field: "status",
      initial: "draft",
      states: [
        { id: "draft", label: "Draft" },
        { id: "ready", label: "Ready" },
      ],
      steps: [
        { action: "finish", label: "Finish", from: ["draft"], to: "ready" },
      ],
      libraryViews: { version: 1, board: true } as const,
    };
    expect(() =>
      registry.register({ ...workspace("fixture:unbound"), lifecycle }),
    ).toThrow("Library");
    const input = {
      ...workspace("fixture:stories"),
      libraryProvider: async (): Promise<void> => {},
      permission: "admin" as const,
      lifecycle,
    };
    expect(() =>
      registry.register({
        ...input,
        lifecycle: { ...lifecycle, entityType: undefined },
      }),
    ).toThrow();
    registry.register(input);
    expect(() =>
      registry.register({ ...input, id: "fixture:duplicate" }),
    ).toThrow("already registered");
    expect(
      await registry.listDescriptors({
        ...actor,
        userPermissionLevel: "trusted",
        visibilityScope: "shared",
      }),
    ).toEqual([]);
    expect(
      (await registry.listDescriptors(actor))[0]?.lifecycle?.libraryViews,
    ).toEqual(lifecycle.libraryViews);
    expect(await registry.listAttention(actor)).toEqual([]);
    expect(await registry.listPaletteActions(actor)).toEqual([]);
    expect(await registry.listForAgent(actor)).toEqual([]);
    expect(registry.withdraw("fixture")).toBe(true);
    expect(await registry.listDescriptors(actor)).toEqual([]);
    expect(registry.register(input).id).toBe(input.id);
  });

  it("keeps a workspace without a host, served at no URL", () => {
    const registry = new StudioWorkspaceRegistry();
    registry.register(workspace("fixture:tasks"));

    expect(registry.get("fixture:tasks")?.label).toBe("fixture:tasks");
    expect(registry.workspaceUrlOf("fixture:tasks")).toBeUndefined();
  });

  it("knows which kinds of entry have a page of their own", () => {
    const registry = new StudioWorkspaceRegistry();
    registry.register(workspace("fixture:tasks"));
    expect(registry.hasPageFor("task")).toBe(false);
    registry.register({
      ...workspace("fixture:board"),
      opens: { entityType: "task", queryKey: "task" },
    });
    expect(registry.hasPageFor("task")).toBe(true);
    expect(registry.hasPageFor("note")).toBe(false);
  });

  it("says when what a page shows can be asked to change", () => {
    const shows = new StudioWorkspaceRegistry();
    shows.register({
      ...workspace("fixture:shows"),
      ask: {
        permission: "admin",
        presentTool: "shows_list",
        reading: () => ({ tool: "shows_list", input: {} }),
      },
    });
    expect(shows.readingOf("fixture:shows", "admin", {})).toMatchObject({
      presents: true,
    });
  });

  it("tells what the brain reads for a page, to who may open and read it", async () => {
    const registry = new StudioWorkspaceRegistry();
    registry.register({
      ...workspace("fixture:tasks"),
      permission: "trusted",
      ask: {
        permission: "admin",
        reading: (query) => ({ tool: "fixture_list", input: { query } }),
      },
    });
    registry.register(workspace("fixture:notes"));

    expect(registry.readingOf("fixture:tasks", "admin", { mine: "1" })).toEqual(
      {
        label: "fixture:tasks",
        tool: "fixture_list",
        input: { query: { mine: "1" } },
      },
    );
    expect(registry.readingOf("fixture:tasks", "trusted", {})).toBeUndefined();
    expect(registry.readingOf("fixture:notes", "admin", {})).toBeUndefined();
    expect(registry.readingOf("fixture:none", "admin", {})).toBeUndefined();

    const asks = async (
      userPermissionLevel: "trusted" | "admin",
    ): Promise<unknown[]> =>
      (
        await registry.listDescriptors({
          interfaceType: "studio",
          visibilityScope: "restricted",
          userId: "u1",
          actor: { kind: "user", userId: "u1" },
          isAnchor: false,
          userPermissionLevel,
        })
      ).map(({ asks: can }) => can);
    expect(await asks("admin")).toEqual([undefined, true]);
    expect(await asks("trusted")).toEqual([undefined, undefined]);
  });

  it("serves workspaces at the mounted host's URLs until it unmounts", () => {
    const registry = new StudioWorkspaceRegistry();
    registry.register(workspace("fixture:tasks"));
    const unmount = registry.mountHost(host);

    expect(registry.workspaceUrlOf("fixture:tasks")).toBe(
      "/studio/workspaces/fixture:tasks",
    );
    expect(registry.workspaceUrlOf("fixture:none")).toBeUndefined();

    unmount();
    expect(registry.workspaceUrlOf("fixture:tasks")).toBeUndefined();
  });

  it("tells the host each workspace's section, so it can serve the Account's own", () => {
    const registry = new StudioWorkspaceRegistry();
    registry.register(workspace("fixture:tasks"));
    registry.register({ ...workspace("fixture:mine"), section: "account" });
    registry.mountHost({
      ...host,
      workspaceUrl: (id: string, section: string): string =>
        section === "account"
          ? `/studio/workspaces/studio:account?section=${id}`
          : `/studio/workspaces/${id}`,
    });

    expect(registry.workspaceUrlOf("fixture:tasks")).toBe(
      "/studio/workspaces/fixture:tasks",
    );
    expect(registry.workspaceUrlOf("fixture:mine")).toBe(
      "/studio/workspaces/studio:account?section=fixture:mine",
    );
  });

  it("refuses a second host", () => {
    const registry = new StudioWorkspaceRegistry();
    registry.mountHost(host);
    expect(() => registry.mountHost(host)).toThrow(/already mounted/);
  });

  it("keeps the host's reserved ids to the host", () => {
    const registry = new StudioWorkspaceRegistry();
    registry.mountHost(host);

    expect(() => registry.register(workspace("studio:overview"))).toThrow(
      /reserved by the host: studio:overview/,
    );
    registry.register(workspace("studio:overview", "studio"));
    expect(registry.get("studio:overview")?.pluginId).toBe("studio");
  });

  it("withdraws a plugin's workspaces, never the host's", () => {
    const registry = new StudioWorkspaceRegistry();
    registry.mountHost(host);
    registry.register(workspace("studio:overview", "studio"));
    registry.register(workspace("fixture:tasks"));
    registry.register(workspace("fixture:notes"));

    expect(registry.withdraw("fixture", "fixture:tasks")).toBe(true);
    expect(registry.get("fixture:tasks")).toBeUndefined();
    expect(registry.get("fixture:notes")).toBeDefined();
    expect(registry.withdraw("fixture", "fixture:unknown")).toBe(false);

    expect(registry.withdraw("studio")).toBe(false);
    expect(registry.get("studio:overview")).toBeDefined();
  });

  it("takes an unloaded plugin's workspaces away, the host's with its mount", () => {
    const registry = new StudioWorkspaceRegistry();
    registry.mountHost(host);
    registry.register(workspace("studio:overview", "studio"));
    registry.register(workspace("fixture:tasks"));

    registry.unregisterPlugin("studio");

    expect(registry.get("studio:overview")).toBeUndefined();
    expect(registry.workspaceUrlOf("fixture:tasks")).toBeUndefined();
    expect(registry.get("fixture:tasks")).toBeDefined();
  });
});
