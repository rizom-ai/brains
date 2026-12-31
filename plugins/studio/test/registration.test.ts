import { describe, expect, it, spyOn } from "bun:test";
import {
  ENTITY_CHANNELS,
  consoleJumpDestinationsContract,
} from "@brains/contracts";
import {
  baseEntitySchema,
  studioOverviewContributionRegisterContract,
  studioOverviewContributionUnregisterContract,
  type Plugin,
  type PluginCapabilities,
} from "@brains/plugins";
import {
  createMockShell,
  createTestEntityAdapter,
  type MockShell,
  registerAll,
} from "@brains/plugins/test";
import { EntityRegistry } from "@brains/entity-service";
import { createSilentLogger } from "@brains/test-utils";
import { createStudioPlugins } from "./studio-plugins";

interface Installed {
  shell: MockShell;
  plugins: Plugin[];
  capabilities: PluginCapabilities[];
}

/** One brain process with a note type, with or without browser chat. */
async function installed(
  options: { executionOnly?: boolean; webChat?: boolean } = {},
): Promise<Installed> {
  const shell = createMockShell({ domain: "brain.test" });
  // The brain's own registry, which holds grouping sources.
  const registry = EntityRegistry.createFresh(createSilentLogger());
  spyOn(shell, "getEntityRegistry").mockReturnValue(registry);
  // The entity service answers for the registry it stores through.
  spyOn(shell.getEntityService(), "getEntityTypes").mockImplementation(() =>
    registry.getAllEntityTypes(),
  );
  shell
    .getEntityRegistry()
    .registerEntityType(
      "note",
      baseEntitySchema,
      createTestEntityAdapter("note"),
    );
  if (options.webChat)
    spyOn(shell, "hasPlugin").mockImplementation((id) => id === "web-chat");
  const plugins = createStudioPlugins();
  const capabilities = await registerAll(shell, plugins, options);
  return { shell, plugins, capabilities };
}

/**
 * What Studio registers, pinned as its service class registered it: the
 * editor's routes, its endpoints and ways in, the Inbox follow-ups it
 * offers, its answers to the workspace and jump contracts, the activity it
 * hears, and the grouping definitions type it owns: the class registered
 * the type once every plugin had registered; the package installs it as
 * its own plugin, grouping-definitions, and installs the definitions
 * source and its validators once every plugin has registered.
 */
describe("the Studio package's registered surface", () => {
  it("is the grouping-definitions type and the studio service, with the editor's routes", async () => {
    const { plugins, capabilities } = await installed();
    expect(
      plugins.map(({ id, type, packageName, dependencies }) => [
        id,
        type,
        packageName,
        dependencies ?? [],
      ]),
    ).toEqual([
      ["grouping-definitions", "entity", "@brains/studio", []],
      ["project", "entity", "@brains/studio", []],
      ["review", "entity", "@brains/studio", []],
      ["assignment", "entity", "@brains/studio", []],
      ["milestone", "entity", "@brains/studio", []],
      ["studio", "service", "@brains/studio", []],
    ]);
    // The agent's workspace tools are the shell's, Studio or not. Studio adds
    // the link to a connection's form, for Admins only.
    expect(
      capabilities.flatMap(({ tools }) =>
        tools.map(({ name, visibility, sideEffects }) => [
          name,
          visibility,
          sideEffects,
        ]),
      ),
    ).toEqual([
      ["studio_project-review", "trusted", "none"],
      ["studio_connection-setup", "admin", "none"],
    ]);
    expect(capabilities.flatMap(({ resources }) => resources)).toEqual([]);
    const routes = plugins.flatMap((plugin) => plugin.getWebRoutes?.() ?? []);
    expect(
      routes.map(
        ({ method, path, match }) =>
          `${method ?? "GET"} ${path} ${match ?? "exact"}`,
      ),
    ).toEqual([
      "GET /chat exact",
      "GET /studio exact",
      "GET /studio/entities prefix",
      "GET /studio/groups prefix",
      "GET /studio/images exact",
      "GET /studio/documents exact",
      "GET /studio/workspaces prefix",
      "GET /studio/assets prefix",
      "GET /studio/app.webmanifest exact",
      "GET /studio/icons/favicon.svg exact",
      "GET /studio/icons/apple-touch-icon.png exact",
      "GET /studio/icons/icon-192.png exact",
      "GET /studio/icons/icon-512.png exact",
      "GET /studio/sw.js exact",
      "POST /studio/api/push exact",
      "GET /studio/api/rooms exact",
      "GET /studio/api/room-messages exact",
      "POST /studio/api/room-pickup exact",
      "POST /studio/api/room-missed exact",
      "POST /studio/api/room-review exact",
      "POST /studio/api/room-plan exact",
      "POST /studio/api/room-assignment exact",
      "POST /studio/api/room-assignment-update exact",
      "GET /studio/api/room-readers exact",
      "GET /studio/api/room-news exact",
      "GET /studio/api/room-file exact",
      "POST /studio/api/room-files exact",
      "POST /studio/api/rooms exact",
      "POST /studio/api/room-invitation exact",
      "POST /studio/api/room-people exact",
      "POST /studio/api/room-leave exact",
      "POST /studio/api/room-withdraw exact",
      "GET /studio/api/room-doors exact",
      "GET /studio/api/room-notes exact",
      "POST /studio/api/room-doors exact",
      "POST /studio/api/room-activity exact",
      "POST /studio/api/room-seen exact",
      "POST /studio/api/room-messages exact",
      "GET /studio/api/comments exact",
      "GET /studio/api/comment-news exact",
      "POST /studio/api/comments exact",
      "GET /studio/api/changes exact",
      "GET /studio/api/cleanup exact",
      "POST /studio/api/cleanup exact",
      "GET /studio/api/shared-records exact",
      "POST /studio/api/shared-search exact",
      "POST /studio/api/shared-chat exact",
      "GET /studio/api/shared-file exact",
      "GET /studio/api/published-records exact",
      "GET /studio/api/published-file exact",
      "POST /studio/api/record-sharing exact",
      "POST /studio/api/clear-from-brains exact",
      "GET /studio/api/types exact",
      "GET /studio/api/palette exact",
      "POST /studio/api/related-entries exact",
      "GET /studio/api/entry-link exact",
      "GET /studio/api/workspace exact",
      "POST /studio/api/workspace exact",
      "POST /studio/api/project-carrier exact",
      "GET /studio/api/members exact",
      "GET /studio/api/home exact",
      "GET /studio/api/section exact",
      "POST /studio/api/form-trial exact",
      "POST /studio/api/form-file exact",
      "GET /studio/api/schema exact",
      "GET /studio/api/images exact",
      "GET /studio/api/image-details exact",
      "GET /studio/api/image-library exact",
      "PUT /studio/api/image-details exact",
      "GET /studio/api/document exact",
      "GET /studio/api/document-library exact",
      "GET /studio/api/document-details exact",
      "PUT /studio/api/document-details exact",
      "POST /studio/api/destination exact",
      "GET /studio/api/groups/catalog exact",
      "GET /studio/api/groups/members exact",
      "GET /studio/api/groups/usage exact",
      "GET /studio/api/collection-members exact",
      "GET /studio/api/library-context exact",
      "POST /studio/api/library-context exact",
      "GET /studio/api/hierarchy exact",
      "GET /studio/api/entities exact",
      "PUT /studio/api/entities exact",
      "PUT /studio/api/translations exact",
      "POST /studio/api/conflicts exact",
      "POST /studio/api/entities exact",
      "DELETE /studio/api/entities exact",
      "POST /studio/api/upload exact",
      "POST /studio/api/assist exact",
      "GET /studio/api/agents exact",
      "POST /studio/api/ask-agent exact",
      "POST /studio/api/refine exact",
      "GET /studio/api/sync-status exact",
    ]);
    // Every one public, answered by the editor's own session gate.
    expect(routes.every((route) => route.public === true)).toBe(true);
    for (const plugin of plugins)
      expect(plugin.getApiRoutes?.() ?? []).toEqual([]);
  });

  it("offers Studio, and Chat with browser chat, as endpoints and ways in", async () => {
    for (const webChat of [false, true]) {
      const { shell } = await installed({ webChat });
      expect(
        shell
          .listEndpoints()
          .map(({ label, url, visibility }) => [label, url, visibility]),
      ).toEqual([
        ...(webChat ? [["Chat", "/chat", "trusted"]] : []),
        ["Studio", "/studio", "public"],
      ]);
      expect(
        (await shell.getAppInfo()).interactions
          .filter(({ pluginId }) => pluginId === "studio")
          .map(({ id, href, kind }) => [id, href, kind]),
      ).toEqual([
        ...(webChat ? [["chat", "/chat", "human"]] : []),
        ["studio", "/studio", "admin"],
      ]);
      shell.getInboxFollowUpRegistry().finalize();
      expect(
        shell
          .getInboxFollowUpRegistry()
          .listKinds()
          .map(({ kind }) => kind)
          .sort(),
      ).toEqual(
        [
          ...(webChat ? ["discuss-in-chat"] : []),
          "capture-as-note",
          "open-entity",
        ].sort(),
      );
    }
  });

  it("answers the workspace and jump contracts and hears entity and job activity", async () => {
    for (const executionOnly of [false, true]) {
      const { shell } = await installed({ executionOnly });
      const bus = shell.getMessageBus();
      const count = (name: string): number => bus.getHandlerCount(name);
      const expected = executionOnly ? 0 : 1;
      expect({
        executionOnly,
        jump: count(consoleJumpDestinationsContract.name),
        contribute: count(studioOverviewContributionRegisterContract.name),
        withdraw: count(studioOverviewContributionUnregisterContract.name),
        jobProgress: count("job-progress"),
        created: count(ENTITY_CHANNELS.created),
        updated: count(ENTITY_CHANNELS.updated),
        deleted: count(ENTITY_CHANNELS.deleted),
      }).toEqual({
        executionOnly,
        jump: expected,
        contribute: expected,
        withdraw: expected,
        jobProgress: expected,
        // Home's activity, and the pages that are open.
        created: expected * 2,
        updated: expected * 2,
        deleted: expected * 2,
      });
    }
  });

  it("owns the grouping definitions type, and its source once every plugin has registered", async () => {
    const { shell, plugins } = await installed();
    const registry = shell.getEntityRegistry();
    expect(registry.hasEntityType("grouping-definitions")).toBe(true);
    expect(registry.getGroupingSourceType()).toBeUndefined();
    expect(
      registry.getPersistValidator("grouping-definitions"),
    ).toBeUndefined();
    expect(registry.getPersistValidator("note")).toBeUndefined();
    for (const plugin of plugins) await plugin.finalizeRegistration?.();
    expect(registry.getGroupingSourceType()).toBe("grouping-definitions");
    expect(registry.getEntityTypeConfig("grouping-definitions")).toMatchObject({
      classification: "system",
      embeddable: false,
      projectionSource: false,
      // The editors the definitions constrain must be able to read them.
      fixedVisibility: "shared",
      actionPolicy: {
        create: "admin",
        update: "admin",
        delete: "admin",
        publish: "never",
      },
    });
    expect(registry.getPersistValidator("grouping-definitions")).toBeFunction();
    // And keeps every grouping contributor's grouping fields valid on write.
    expect(registry.getPersistValidator("note")).toBeFunction();
  });
});
