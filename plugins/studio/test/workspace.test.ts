import type { Plugin } from "@brains/plugins";
import { toSdkError } from "@brains/contracts";
import { enableChatCapability } from "./fixtures/chat-capability";
import {
  createMockShell,
  createTempDataDir,
  type MockShell,
} from "@brains/plugins/test";
import { afterEach, describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import {
  BaseEntityAdapter,
  DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
  baseEntitySchema,
  createServicePluginContext,
  type BaseEntity,
  type StudioWorkspaceRegistration,
  type WebRouteDefinition,
} from "@brains/plugins";

import { PermissionService } from "@brains/templates";
import { z } from "@brains/utils/zod";
import { studioPlugin, type StudioPlugin } from "./studio-plugins";
import { contributedWorkspaces } from "./contributed-workspaces";

const authPlugins: Plugin[] = [];

afterEach(async () => {
  for (const plugin of authPlugins.splice(0).reverse()) {
    await plugin.shutdown?.();
  }
});

class NoteTestAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "note",
      purpose: "Test notes",
      schema: baseEntitySchema,
      frontmatterSchema: z.object({ title: z.string().optional() }),
    });
  }

  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }

  public override fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { entityType: "note", content: markdown };
  }
}

function findRoute(
  plugin: StudioPlugin,
  path: string,
  method: WebRouteDefinition["method"] = "GET",
): WebRouteDefinition {
  const route = plugin
    .getWebRoutes()
    .find(
      (candidate) =>
        candidate.path === path && (candidate.method ?? "GET") === method,
    );
  if (!route) throw new Error(`Missing ${method} route: ${path}`);
  return route;
}

async function createSessionCookie(shell: MockShell): Promise<string> {
  const authPlugin = authServicePlugin({
    storageDir: await createTempDataDir("brains-studio-workspace-auth-"),
  });
  await authPlugin.register(shell);
  authPlugins.push(authPlugin);
  return (await authServiceOf(shell.getAuthRegistry()).createAuthSession())
    .cookie;
}

function request(
  path: string,
  options: { cookie?: string; method?: string; body?: unknown } = {},
): Request {
  return new Request(`https://yeehaa.io${path}`, {
    method: options.method ?? "GET",
    headers: {
      ...(options.cookie ? { Cookie: options.cookie } : {}),
      ...(options.body !== undefined
        ? {
            "Content-Type": "application/json",
            Origin: "https://yeehaa.io",
          }
        : {}),
    },
    ...(options.body !== undefined
      ? { body: JSON.stringify(options.body) }
      : {}),
  });
}

/** Register as the plugin would, through its context: the reply or the refusal. */
async function registerWorkspace(
  shell: MockShell,
  registration: StudioWorkspaceRegistration,
): Promise<unknown> {
  const { pluginId, ...workspace } = registration;
  try {
    const data = await createServicePluginContext(
      shell,
      pluginId,
    ).studio.registerWorkspace(workspace);
    return { success: true, data };
  } catch (error) {
    const refusal = toSdkError(error, "handler_failed").toJSON();
    return { success: false, error: refusal.message, code: refusal.code };
  }
}

async function unregisterWorkspace(
  shell: MockShell,
  pluginId: string,
  workspaceId?: string,
): Promise<unknown> {
  await createServicePluginContext(shell, pluginId).studio.unregisterWorkspace(
    workspaceId,
  );
  return { success: true };
}

describe("optional Studio workspaces", () => {
  it("lists Home, Account, the section pages, Capacity, Cleanup and Activity when no provider registers", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin();
    await plugin.register(shell);

    const response = await findRoute(plugin, "/studio/api/types").handler(
      request("/studio/api/types", { cookie }),
    );
    const payload = z
      .object({ workspaces: z.array(z.object({ id: z.string() })).optional() })
      .parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.workspaces).toEqual([
      { id: "studio:overview" },
      { id: "studio:account" },
      { id: "studio:brain" },
      { id: "studio:library" },
      { id: "studio:publishing" },
      { id: "studio:settings" },
      { id: "studio:types" },
      { id: "studio:work" },
      { id: "studio:capacity" },
      { id: "studio:cleanup" },
      { id: "studio:history" },
    ]);
  });

  it("admits the host-owned Chat workspace only when Chat is active", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    enableChatCapability(shell);
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin();
    await plugin.register(shell);

    const response = await findRoute(plugin, "/studio/api/types").handler(
      request("/studio/api/types", { cookie }),
    );
    const payload = z
      .object({
        workspaces: z.array(
          z.object({
            id: z.string(),
            pluginId: z.string(),
            label: z.string(),
            rendererName: z.string(),
            priority: z.number(),
            permission: z.string(),
            chatApiPath: z.string().optional(),
          }),
        ),
      })
      .parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.workspaces).toContainEqual({
      id: "web-chat:chat",
      pluginId: "studio",
      label: "Chat",
      rendererName: "StudioChatWorkspace",
      priority: -80,
      permission: "trusted",
      chatApiPath: "/api/chat",
    });
  });

  it("registers universal Studio follow-ups at a non-default mount", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    shell
      .getEntityRegistry()
      .registerEntityType("note", baseEntitySchema, new NoteTestAdapter());
    const plugin = studioPlugin({ routePath: "/studio" });
    await plugin.register(shell);
    shell.getInboxFollowUpRegistry().finalize();

    expect(
      await shell.getInboxFollowUpRegistry().resolveUniversal({
        sourceId: "email-workflows",
        actor: { permissionLevel: "admin" },
        item: {
          id: "mail-1",
          title: "Review the proposal",
          summary: "A collaboration proposal needs an operator decision.",
          receivedAt: "2026-08-13T08:00:00.000Z",
          urgency: "high",
          entityRef: { entityType: "note", entityId: "new" },
          actions: [],
        },
      }),
    ).toEqual([
      {
        kind: "capture-as-note",
        label: "Capture as note",
        href: "/studio/entities/note?mode=create",
        state: {
          studioCreatePrefill: {
            version: 3,
            entityType: "note",
            title: "Review the proposal",
            body: "A collaboration proposal needs an operator decision.",
            visibility: "restricted",
            source: { label: "Open the Inbox item", href: "entity://note/new" },
          },
        },
      },
      {
        kind: "open-entity",
        label: "Open source entity",
        href: "/studio/entities/note/new",
      },
    ]);
  });

  it("hides note capture when the note entity capability is absent", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const plugin = studioPlugin();
    await plugin.register(shell);
    shell.getInboxFollowUpRegistry().finalize();

    const resolved = await shell.getInboxFollowUpRegistry().resolveUniversal({
      sourceId: "recurring-checks",
      actor: { permissionLevel: "admin" },
      item: {
        id: "alert-1",
        title: "Check the import",
        receivedAt: "2026-08-13T08:00:00.000Z",
        urgency: "high",
        entityRef: { entityType: "operation-status", entityId: "sync-1" },
        actions: [],
      },
    });

    expect(resolved.map((entry) => entry.kind)).toEqual(["open-entity"]);
  });

  it("hides note capture when entity policy forbids creation", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    shell
      .getEntityRegistry()
      .registerEntityType("note", baseEntitySchema, new NoteTestAdapter());
    const permissionService = new PermissionService({
      entityActions: { note: { create: "never" } },
    });
    shell.getPermissionService = (): PermissionService => permissionService;
    const plugin = studioPlugin();
    await plugin.register(shell);
    shell.getInboxFollowUpRegistry().finalize();

    const resolved = await shell.getInboxFollowUpRegistry().resolveUniversal({
      sourceId: "email-workflows",
      actor: { permissionLevel: "admin" },
      item: {
        id: "mail-1",
        title: "Review the proposal",
        receivedAt: "2026-08-13T08:00:00.000Z",
        urgency: "high",
        entityRef: { entityType: "mail-item", entityId: "mail-1" },
        actions: [],
      },
    });

    expect(resolved.map((entry) => entry.kind)).toEqual(["open-entity"]);
  });

  it("registers a workspace and returns its configured Studio URL", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const plugin = studioPlugin({ routePath: "/studio" });
    await plugin.register(shell);

    const response = await registerWorkspace(shell, {
      id: "publishing",
      pluginId: "content-pipeline",
      label: "Publishing",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 40,
      entityTypes: ["post", "newsletter"],
      accessHandler: () => true,
      dataProvider: async () => ({ summary: { queued: 2 } }),
    });

    expect(response).toEqual({
      success: true,
      data: { workspaceUrl: "/studio/workspaces/publishing" },
    });
  });

  it("unregisters only workspaces owned by the requesting plugin", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const plugin = studioPlugin();
    await plugin.register(shell);
    const registration: StudioWorkspaceRegistration = {
      id: "publishing",
      pluginId: "content-pipeline",
      label: "Publishing",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 40,
      accessHandler: () => true,
      dataProvider: async () => ({}),
    };

    expect(await registerWorkspace(shell, registration)).toMatchObject({
      success: true,
    });
    expect(
      await unregisterWorkspace(shell, "other-plugin", registration.id),
    ).toMatchObject({ success: true });
    expect(await registerWorkspace(shell, registration)).toMatchObject({
      success: false,
    });

    expect(
      await unregisterWorkspace(shell, registration.pluginId, registration.id),
    ).toMatchObject({ success: true });
    expect(await registerWorkspace(shell, registration)).toMatchObject({
      success: true,
    });
  });

  it("rejects the retired Email Triage workspace renderer", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const plugin = studioPlugin();
    await plugin.register(shell);
    const legacyRegistration: StudioWorkspaceRegistration = {
      id: "email-workflows",
      pluginId: "email-workflows",
      label: "Email Triage",
      // @ts-expect-error EmailTriageWorkspace was retired from the renderer
      // union, and this asserts the runtime check still turns it away — a
      // plugin compiled against an older release can still send it. An
      // expect-error rather than a cast, so it fails the build if the name is
      // ever reinstated.
      rendererName: "EmailTriageWorkspace",
      priority: 30,
      entityTypes: ["mail-item"],
      accessHandler: () => true,
      dataProvider: async () => ({ items: [] }),
    };

    expect(await registerWorkspace(shell, legacyRegistration)).toMatchObject({
      success: false,
    });
  });

  it("accepts the host-owned declarative workspace renderer", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const plugin = studioPlugin();
    await plugin.register(shell);

    expect(
      await registerWorkspace(shell, {
        id: "reading",
        pluginId: "reading-operator",
        label: "Reading",
        rendererName: DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
        priority: 50,
        accessHandler: () => true,
        dataProvider: async () => ({ view: { blocks: [] } }),
      }),
    ).toMatchObject({ success: true });
  });

  it("rejects the retired email reply draft workspace renderer", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const plugin = studioPlugin();
    await plugin.register(shell);

    expect(
      await registerWorkspace(shell, {
        id: "email-reply-drafts",
        pluginId: "email-workflows",
        label: "Reply drafts",
        // @ts-expect-error the retired renderer, as an older plugin still sends it
        rendererName: "EmailReplyDraftWorkspace",
        priority: 21,
        urlQuery: true,
        accessHandler: () => true,
        dataProvider: async () => ({ mailItemId: null }),
      }),
    ).toMatchObject({ success: false });
  });

  it("exposes URL query capability only for opted-in workspaces", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin();
    await plugin.register(shell);
    await registerWorkspace(shell, {
      id: "inbox",
      pluginId: "unified-inbox",
      label: "Inbox",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 20,
      urlQuery: true,
      accessHandler: () => true,
      dataProvider: async () => ({ entries: [] }),
    });
    await registerWorkspace(shell, {
      id: "publishing",
      pluginId: "content-pipeline",
      label: "Publishing",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 40,
      accessHandler: () => true,
      dataProvider: async () => ({ queue: [] }),
    });

    const response = await findRoute(plugin, "/studio/api/types").handler(
      request("/studio/api/types", { cookie }),
    );

    expect(contributedWorkspaces(await response.json())).toMatchObject({
      workspaces: [
        { id: "studio:overview" },
        { id: "studio:account" },
        { id: "inbox", urlQuery: true },
        { id: "publishing" },
        { id: "studio:capacity" },
        { id: "studio:cleanup" },
        { id: "studio:history" },
      ],
    });
    const payload = await findRoute(plugin, "/studio/api/types").handler(
      request("/studio/api/types", { cookie }),
    );
    const descriptors = z
      .object({ workspaces: z.array(z.record(z.string(), z.unknown())) })
      .parse(await payload.json()).workspaces;
    expect(
      descriptors.find((descriptor) => descriptor["id"] === "publishing"),
    ).not.toHaveProperty("urlQuery");
  });

  it("tells the browser which workspace publishes its entity types", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin();
    await plugin.register(shell);
    await registerWorkspace(shell, {
      id: "publishing",
      pluginId: "content-pipeline",
      label: "Publishing",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 40,
      entityTypes: ["post"],
      lifecycle: {
        field: "status",
        initial: "draft",
        states: [
          { id: "draft", label: "Draft" },
          { id: "published", label: "Published" },
        ],
        steps: [
          {
            action: "publish",
            label: "Publish now",
            from: ["draft"],
            to: "published",
          },
        ],
      },
      accessHandler: () => true,
      dataProvider: async () => ({ queue: [] }),
    });
    await registerWorkspace(shell, {
      id: "traffic",
      pluginId: "analytics",
      label: "Traffic",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 45,
      entityTypes: ["post"],
      accessHandler: () => true,
      dataProvider: async () => ({ pages: [] }),
    });

    const response = await findRoute(plugin, "/studio/api/types").handler(
      request("/studio/api/types", { cookie }),
    );
    const descriptors = z
      .object({ workspaces: z.array(z.record(z.string(), z.unknown())) })
      .parse(await response.json()).workspaces;

    expect(
      descriptors.find((descriptor) => descriptor["id"] === "publishing"),
    ).toMatchObject({
      entityTypes: ["post"],
      lifecycle: { initial: "draft" },
    });
    expect(
      descriptors.find((descriptor) => descriptor["id"] === "traffic"),
    ).not.toHaveProperty("lifecycle");
  });

  it("places each workspace in its section, Brain when it names none", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin();
    await plugin.register(shell);
    await registerWorkspace(shell, {
      id: "publishing",
      pluginId: "content-pipeline",
      label: "Publishing",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 40,
      section: "publish",
      accessHandler: () => true,
      dataProvider: async () => ({ queue: [] }),
    });
    await registerWorkspace(shell, {
      id: "sync",
      pluginId: "directory-sync",
      label: "Content sync",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 50,
      accessHandler: () => true,
      dataProvider: async () => ({}),
    });
    const rejected = await registerWorkspace(shell, {
      id: "elsewhere",
      pluginId: "anywhere",
      label: "Elsewhere",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 50,
      // @ts-expect-error a plugin cannot add a section, typed or not
      section: "attic",
      accessHandler: () => true,
      dataProvider: async () => ({}),
    });

    const response = await findRoute(plugin, "/studio/api/types").handler(
      request("/studio/api/types", { cookie }),
    );
    const descriptors = z
      .object({ workspaces: z.array(z.record(z.string(), z.unknown())) })
      .parse(await response.json()).workspaces;
    const sectionOf = (id: string): unknown =>
      descriptors.find((descriptor) => descriptor["id"] === id)?.["section"];

    expect(sectionOf("publishing")).toBe("publish");
    expect(sectionOf("sync")).toBe("brain");
    // A plugin cannot add a section.
    expect(rejected).toMatchObject({ success: false });
  });

  it("rejects a publication declaration that is not literally true", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const plugin = studioPlugin();
    await plugin.register(shell);

    const response = await registerWorkspace(shell, {
      id: "publishing",
      pluginId: "content-pipeline",
      label: "Publishing",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 40,
      entityTypes: ["post"],
      // @ts-expect-error a plugin built against no types can still send it
      lifecycle: "yes",
      accessHandler: () => true,
      dataProvider: async () => ({ queue: [] }),
    });

    expect(response).toMatchObject({ success: false });
  });

  it("exposes registered descriptors and provider data to the browser", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin();
    await plugin.register(shell);
    await registerWorkspace(shell, {
      id: "publishing",
      pluginId: "content-pipeline",
      label: "Publishing",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 40,
      entityTypes: ["post"],
      accessHandler: () => true,
      dataProvider: async () => ({ summary: { queued: 2 } }),
    });

    const typesResponse = await findRoute(plugin, "/studio/api/types").handler(
      request("/studio/api/types", { cookie }),
    );
    const typesPayload = contributedWorkspaces(await typesResponse.json());
    expect(typesPayload.workspaces).toEqual([
      {
        id: "studio:overview",
        pluginId: "studio",
        label: "Home",
        rendererName: "DeclarativeOperatorWorkspace",
        priority: -100,
        permission: "trusted",
        entityTypes: [],
        section: "home",
        badge: 0,
      },
      {
        id: "studio:account",
        pluginId: "studio",
        label: "Account",
        description: "Your sign-in, devices and apps, and how Studio looks.",
        rendererName: "StudioAccountWorkspace",
        priority: 0,
        permission: "public",
        entityTypes: [],
        section: "settings",
      },
      {
        id: "publishing",
        pluginId: "content-pipeline",
        label: "Publishing",
        rendererName: "DeclarativeOperatorWorkspace",
        priority: 40,
        permission: "trusted",
        entityTypes: ["post"],
        section: "brain",
      },
      {
        id: "studio:capacity",
        pluginId: "studio",
        label: "Capacity",
        description: "Every limit the brain runs under, and how full it is.",
        rendererName: "DeclarativeOperatorWorkspace",
        priority: 900,
        permission: "admin",
        entityTypes: [],
        section: "settings",
      },
      {
        id: "studio:cleanup",
        pluginId: "studio",
        label: "Cleanup",
        description: "What can go, and what stays.",
        rendererName: "DeclarativeOperatorWorkspace",
        priority: 950,
        permission: "admin",
        entityTypes: [],
        section: "library",
      },
      {
        id: "studio:history",
        pluginId: "studio",
        label: "Activity",
        description: "What happened in the last week.",
        rendererName: "DeclarativeOperatorWorkspace",
        priority: 1000,
        permission: "trusted",
        entityTypes: [],
        section: "home",
      },
    ]);

    const route = findRoute(plugin, "/studio/api/workspace");
    const denied = await route.handler(
      request("/studio/api/workspace?id=publishing"),
    );
    expect(denied.status).toBe(401);

    const response = await route.handler(
      request("/studio/api/workspace?id=publishing", { cookie }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      workspace: {
        id: "publishing",
        rendererName: "DeclarativeOperatorWorkspace",
        data: { summary: { queued: 2 } },
      },
    });
  });

  it("resolves actor-aware entityTypes when listing descriptors", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin();
    await plugin.register(shell);
    await registerWorkspace(shell, {
      id: "publishing",
      pluginId: "content-pipeline",
      label: "Publishing",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 40,
      // Providers with per-actor publishable types resolve them against the
      // real caller instead of disclosing the full registered list.
      entityTypes: (actor) =>
        actor.userPermissionLevel === "admin" ? ["post", "newsletter"] : [],
      accessHandler: () => true,
      dataProvider: async () => ({ summary: { queued: 2 } }),
    });

    const typesResponse = await findRoute(plugin, "/studio/api/types").handler(
      request("/studio/api/types", { cookie }),
    );
    const typesPayload = contributedWorkspaces(await typesResponse.json());
    expect(
      typesPayload.workspaces.map(({ entityTypes }) => ({ entityTypes })),
    ).toEqual([
      { entityTypes: [] },
      { entityTypes: [] },
      { entityTypes: ["post", "newsletter"] },
      { entityTypes: [] },
      { entityTypes: [] },
      { entityTypes: [] },
    ]);
  });

  it("passes authorized workspace query parameters to the provider", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin();
    await plugin.register(shell);
    const queries: unknown[] = [];
    await registerWorkspace(shell, {
      id: "inbox",
      pluginId: "unified-inbox",
      label: "Inbox",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 20,
      accessHandler: () => true,
      dataProvider: async (_actor, query) => {
        queries.push(query);
        return { entries: [] };
      },
    });

    const response = await findRoute(plugin, "/studio/api/workspace").handler(
      request(
        "/studio/api/workspace?id=inbox&sourceId=mail-items&urgency=high&offset=50&limit=50",
        { cookie },
      ),
    );

    expect(response.status).toBe(200);
    expect(queries).toEqual([
      {
        sourceId: "mail-items",
        urgency: "high",
        offset: "50",
        limit: "50",
      },
    ]);
  });

  it("access-checks and failure-isolates workspace badges", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin();
    await plugin.register(shell);
    let deniedBadgeCalls = 0;
    await registerWorkspace(shell, {
      id: "inbox",
      pluginId: "unified-inbox",
      label: "Inbox",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 20,
      accessHandler: () => true,
      dataProvider: async () => ({}),
      badgeProvider: async () => 7,
    });
    await registerWorkspace(shell, {
      id: "broken",
      pluginId: "broken-plugin",
      label: "Broken",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 21,
      accessHandler: () => true,
      dataProvider: async () => ({}),
      badgeProvider: async () => {
        throw new Error("private badge failure");
      },
    });
    await registerWorkspace(shell, {
      id: "denied",
      pluginId: "denied-plugin",
      label: "Denied",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 22,
      accessHandler: () => false,
      dataProvider: async () => ({}),
      badgeProvider: async () => {
        deniedBadgeCalls += 1;
        return 99;
      },
    });

    const response = await findRoute(plugin, "/studio/api/types").handler(
      request("/studio/api/types", { cookie }),
    );
    const payload = await response.json();

    expect(contributedWorkspaces(payload)).toMatchObject({
      workspaces: [
        { id: "studio:overview", badge: 0 },
        { id: "studio:account" },
        { id: "inbox", badge: 7 },
        { id: "broken" },
        { id: "studio:capacity" },
        { id: "studio:cleanup" },
        { id: "studio:history" },
      ],
    });
    expect(JSON.stringify(payload)).not.toContain("private badge failure");
    expect(JSON.stringify(payload)).not.toContain("denied");
    expect(deniedBadgeCalls).toBe(0);
  });

  it("orders multiple workspaces deterministically", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin();
    await plugin.register(shell);

    await registerWorkspace(shell, {
      id: "site",
      pluginId: "site-builder",
      label: "Site",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 50,
      accessHandler: () => true,
      dataProvider: async () => ({}),
    });
    await registerWorkspace(shell, {
      id: "sync",
      pluginId: "directory-sync",
      label: "Sync",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 60,
      accessHandler: () => true,
      dataProvider: async () => ({}),
    });
    await registerWorkspace(shell, {
      id: "publishing",
      pluginId: "content-pipeline",
      label: "Publishing",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 40,
      accessHandler: () => true,
      dataProvider: async () => ({}),
    });

    const response = await findRoute(plugin, "/studio/api/types").handler(
      request("/studio/api/types", { cookie }),
    );
    expect(contributedWorkspaces(await response.json())).toMatchObject({
      workspaces: [
        { id: "studio:overview" },
        { id: "studio:account" },
        { id: "publishing" },
        { id: "site" },
        { id: "sync" },
        { id: "studio:capacity" },
        { id: "studio:cleanup" },
        { id: "studio:history" },
      ],
    });
  });

  it("rejects duplicate workspace ids without replacing the provider", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const plugin = studioPlugin();
    await plugin.register(shell);

    await registerWorkspace(shell, {
      id: "site",
      pluginId: "site-builder",
      label: "Site",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 50,
      accessHandler: () => true,
      dataProvider: async () => ({ source: "original" }),
    });
    const duplicate = await registerWorkspace(shell, {
      id: "site",
      pluginId: "other-plugin",
      label: "Other site",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 10,
      accessHandler: () => true,
      dataProvider: async () => ({ source: "duplicate" }),
    });

    expect(duplicate).toEqual({
      success: false,
      error: "Studio workspace already registered: site",
      code: "conflict",
    });
  });

  it("derives the authenticated Studio actor for registered actions", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin();
    await plugin.register(shell);
    const calls: Array<{
      action: unknown;
      actor: unknown;
      signal: AbortSignal | undefined;
    }> = [];
    await registerWorkspace(shell, {
      id: "publishing",
      pluginId: "content-pipeline",
      label: "Publishing",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 40,
      accessHandler: () => true,
      dataProvider: async () => ({}),
      actionHandler: async (action, actor, signal) => {
        calls.push({ action, actor, signal });
        return { accepted: true };
      },
    });

    const route = findRoute(plugin, "/studio/api/workspace", "POST");
    const denied = await route.handler(
      request("/studio/api/workspace", {
        method: "POST",
        body: { id: "publishing", action: { type: "retry" } },
      }),
    );
    expect(denied.status).toBe(401);

    const response = await route.handler(
      request("/studio/api/workspace", {
        cookie,
        method: "POST",
        body: { id: "publishing", action: { type: "retry" } },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ result: { accepted: true } });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual({
      action: { type: "retry" },
      actor: expect.objectContaining({
        interfaceType: "studio",
        actor: expect.objectContaining({ kind: "user" }),
        userPermissionLevel: "admin",
        visibilityScope: "restricted",
        isAnchor: true,
      }),
      signal: expect.any(AbortSignal),
    });
  });
});

describe("Studio namespace on the workspace contracts", () => {
  const publishing = {
    id: "publishing",
    label: "Publishing",
    rendererName: DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
    priority: 40,
    accessHandler: (): boolean => true,
    dataProvider: async (): Promise<unknown> => ({}),
  } satisfies Omit<StudioWorkspaceRegistration, "pluginId">;

  it("registers a workspace and returns its Studio URL", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    await studioPlugin({ routePath: "/studio" }).register(shell);
    const context = createServicePluginContext(shell, "content-pipeline");

    expect(context.studio.isAvailable()).toBe(true);
    expect(await context.studio.registerWorkspace(publishing)).toEqual({
      workspaceUrl: "/studio/workspaces/publishing",
    });
  });

  it("serves a workspace placed on the Account as an Account section", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    await studioPlugin({ routePath: "/studio" }).register(shell);
    const context = createServicePluginContext(shell, "matrix-server");

    expect(
      await context.studio.registerWorkspace({
        ...publishing,
        id: "matrix-server:matrix",
        section: "account",
      }),
    ).toEqual({
      workspaceUrl:
        "/studio/workspaces/studio%3Aaccount?section=matrix-server%3Amatrix",
    });
  });

  it("registers without a Studio, at no URL", async () => {
    const context = createServicePluginContext(
      createMockShell({ domain: "yeehaa.io" }),
      "content-pipeline",
    );

    expect(context.studio.isAvailable()).toBe(true);
    expect(await context.studio.registerWorkspace(publishing)).toEqual({});
    expect(await context.studio.unregisterWorkspace("publishing")).toBe(true);
  });

  it("throws the host's refusal of a reserved workspace id", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    await studioPlugin().register(shell);
    const context = createServicePluginContext(shell, "content-pipeline");

    const refusal: unknown = await context.studio
      .registerWorkspace({ ...publishing, id: "studio:account" })
      .catch((error: unknown) => error);
    expect(refusal).toMatchObject({
      code: "invalid_input",
      publicMessage:
        "Studio workspace id is reserved by the host: studio:account",
    });
  });

  it("unregisters the plugin's workspace so its id is free again", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    await studioPlugin().register(shell);
    const context = createServicePluginContext(shell, "content-pipeline");
    await context.studio.registerWorkspace(publishing);

    const refusal: unknown = await context.studio
      .registerWorkspace(publishing)
      .catch((error: unknown) => error);
    expect(refusal).toMatchObject({
      code: "conflict",
      publicMessage: "Studio workspace already registered: publishing",
    });
    expect(await context.studio.unregisterWorkspace("publishing")).toBe(true);
    expect(await context.studio.registerWorkspace(publishing)).toEqual({
      workspaceUrl: "/studio/workspaces/publishing",
    });
  });
});
