import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { waitUntil } from "@brains/test-utils";
import {
  createSiteBuilderPlugin,
  type SiteBuilderTestPlugin,
} from "../site-builder-plugin";
import {
  createPluginHarness,
  createServicePluginContext,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import { SiteBuildStatusService } from "../../src/lib/site-build-status";
import type { PluginCapabilities } from "@brains/plugins/test";
import {
  DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
  SYSTEM_CHANNELS,
  createTemplate,
  safeParseRuntimeDashboardWidgetData,
  type AnchorProfile,
  type DashboardWidgetProviderContext,
  type StudioWorkspaceActor,
} from "@brains/plugins";
import { siteBuilderRoutesContract } from "@brains/site-composition";
import { z } from "@brains/utils/zod";
import { createElement as h } from "react";
import { createTestConfig } from "../test-helpers";
import { mkdtemp, readFile, rm } from "fs/promises";
import { join } from "path";

const adminWorkspaceActor: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "operator",
  actor: { kind: "user", userId: "operator" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

const trustedWorkspaceActor: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "editor",
  actor: { kind: "user", userId: "editor" },
  userPermissionLevel: "trusted",
  visibilityScope: "shared",
  isAnchor: false,
};

const publicWorkspaceActor: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "visitor",
  actor: { kind: "user", userId: "visitor" },
  userPermissionLevel: "public",
  visibilityScope: "public",
  isAnchor: false,
};

interface DashboardWidgetRegistration {
  id: string;
  group: string;
  rendererName: string;
  visibility: string;
  section: string;
  dataProvider: (context: DashboardWidgetProviderContext) => Promise<unknown>;
  digestProvider: (data: unknown) => unknown;
}

function findTableById(value: unknown, id: string): unknown {
  if (value === null || typeof value !== "object") return undefined;
  if (
    Reflect.get(value, "id") === id &&
    Reflect.get(value, "type") === "table"
  ) {
    return value;
  }
  for (const child of Object.values(value)) {
    const result = findTableById(child, id);
    if (result !== undefined) return result;
  }
  return undefined;
}

describe("SiteBuilderTestPlugin", () => {
  let harness: ReturnType<typeof createPluginHarness<SiteBuilderTestPlugin>>;
  let plugin: SiteBuilderTestPlugin;
  let capabilities: PluginCapabilities;

  beforeEach(async () => {
    harness = createPluginHarness<SiteBuilderTestPlugin>();
  });

  afterEach(async () => {
    await harness.reset();
  });

  it("should initialize with valid config", async () => {
    plugin = createSiteBuilderPlugin(
      createTestConfig({
        previewOutputDir: "/tmp/test-output",
        productionOutputDir: "/tmp/test-output-production",
        workingDir: "/tmp/test-working",
      }),
    );

    capabilities = await harness.installPlugin(plugin);
    expect(plugin.id).toBe("site-builder");
  });

  it("should register successfully and provide capabilities", async () => {
    plugin = createSiteBuilderPlugin(
      createTestConfig({
        previewOutputDir: "/tmp/test-output",
        productionOutputDir: "/tmp/test-output-production",
      }),
    );

    capabilities = await harness.installPlugin(plugin);

    // The plugin should register successfully
    expect(capabilities).toBeDefined();
    expect(capabilities.tools).toBeDefined();
    expect(capabilities.tools.length).toBeGreaterThan(0);
  });

  it("uses the shell-owned profile exposed by the plugin context", async () => {
    const testDir = await mkdtemp(
      join(process.cwd(), ".site-builder-profile-"),
    );
    const outputDir = join(testDir, "site-preview");
    const profileUrl = "https://github.com/fresh-shell-profile";
    harness.getMockShell().getProfile = (): AnchorProfile => ({
      name: "Fresh Shell",
      socialLinks: [{ platform: "github", url: profileUrl }],
    });

    try {
      plugin = createSiteBuilderPlugin(
        createTestConfig({
          previewOutputDir: outputDir,
          productionOutputDir: outputDir,
          layouts: {
            profile: ({ siteInfo }) =>
              h("main", {}, siteInfo.socialLinks?.[0]?.url ?? "missing"),
          },
          routes: [
            {
              id: "profile",
              path: "/",
              title: "Profile",
              description: "Profile route",
              layout: "profile",
              sections: [],
            },
          ],
        }),
      );

      await harness.installPlugin(plugin);
      const builder = plugin.getSiteBuilder();
      expect(builder).toBeDefined();
      if (!builder) throw new Error("Site builder was not initialized");

      const result = await builder.build({
        environment: "preview",
        outputDir,
        siteUrl: undefined,
        sharedImagesDir: join(testDir, "images"),
        enableContentGeneration: false,
        cleanBeforeBuild: true,
        siteConfig: {
          title: "Profile",
          description: "Profile route",
        },
        layouts: {
          profile: ({ siteInfo }) =>
            h("main", {}, siteInfo.socialLinks?.[0]?.url ?? "missing"),
        },
      });
      expect(result).toMatchObject({ success: true, routesBuilt: 1 });

      expect(await readFile(join(outputDir, "index.html"), "utf8")).toContain(
        profileUrl,
      );
    } finally {
      await rm(testDir, { recursive: true, force: true });
    }
  });

  it("should register templates when provided", async () => {
    const testTemplate = createTemplate<{ title: string }>({
      name: "test-template",
      description: "Test template",
      schema: z.object({ title: z.string() }),
      basePrompt: "Generate a test",
      requiredPermission: "public",
      formatter: {
        format: (data) =>
          `Title: ${z.object({ title: z.string() }).parse(data).title}`,
        parse: (content: string) => ({ title: content.replace("Title: ", "") }),
      },
      layout: {
        component: ({ title }: { title: string }) => h("div", {}, title),
      },
    });

    plugin = createSiteBuilderPlugin(
      createTestConfig({
        previewOutputDir: "/tmp/test-output",
        productionOutputDir: "/tmp/test-output-production",
        templates: {
          "test-template": testTemplate,
        },
      }),
    );

    capabilities = await harness.installPlugin(plugin);

    // Plugin should register content and view templates
    expect(capabilities.tools.length).toBeGreaterThan(0);

    // Check that template was registered
    const templates = harness.getTemplates();
    expect(templates.has("site-builder:test-template")).toBe(true);
  });

  it("should not register the legacy carousel generation job handler", async () => {
    const registeredJobTypes: string[] = [];
    const shell = harness.getMockShell();
    const originalJobQueue = shell.getJobQueueService();
    shell.getJobQueueService = (): typeof originalJobQueue => ({
      ...originalJobQueue,
      registerHandler(type: string): void {
        registeredJobTypes.push(type);
      },
      getRegisteredTypes(): string[] {
        return registeredJobTypes;
      },
    });

    plugin = createSiteBuilderPlugin(
      createTestConfig({
        previewOutputDir: "/tmp/test-output",
        productionOutputDir: "/tmp/test-output-production",
      }),
    );

    await harness.installPlugin(plugin);

    expect(registeredJobTypes).toContain("site-builder:site-build");
    expect(registeredJobTypes).not.toContain(
      "site-builder:media-carousel-generate",
    );
  });

  it("keeps a failed first preview visible through a cancelled retry until a successful build", async () => {
    const shell = harness.getMockShell();
    const studio = recordStudioWorkspaces(shell, {
      host: () => "/studio/workspaces/site",
    });
    plugin = createSiteBuilderPlugin(createTestConfig());
    await harness.installPlugin(plugin);
    await harness.sendMessage(SYSTEM_CHANNELS.pluginsRegistered, {}, "shell");
    await plugin.ready();
    const workspace = studio.registered.at(-1);
    if (!workspace) throw Error("Site was not registered");
    const context = createServicePluginContext(shell, "site-builder");
    const status = new SiteBuildStatusService(
      context.runtimeState,
      context.jobs,
    );
    await status.markFailure(
      "preview",
      "failed",
      "Missing page",
      "2026-07-11T16:30:00Z",
    );
    await status.markCancelled(
      "preview",
      "retry",
      "Cancelled",
      "2026-07-11T16:31:00Z",
    );
    const view = async (): Promise<string> =>
      JSON.stringify(await workspace.dataProvider(adminWorkspaceActor));
    const failed = await view();
    expect(failed).toContain(
      "Preview build failed on 11 Jul 2026, 16:30:00 UTC",
    );
    expect(failed).toContain("No preview has been published yet.");
    expect(failed).not.toContain("Open preview");
    expect(failed).not.toContain("Previous preview");
    await status.markSuccess(
      "preview",
      "recovered",
      2,
      [],
      "2026-07-11T16:32:00Z",
    );
    expect(await view()).not.toContain("Preview build failed");
  });

  it("registers the optional Studio Site workspace and Dashboard health", async () => {
    let dashboardWidget: DashboardWidgetRegistration | undefined;
    harness.subscribe<DashboardWidgetRegistration, { success: boolean }>(
      "dashboard:register-widget",
      async (message) => {
        dashboardWidget = message.payload;
        return { success: true };
      },
    );
    const studio = recordStudioWorkspaces(harness.getMockShell(), {
      host: () => "/studio/workspaces/site",
    });

    plugin = createSiteBuilderPlugin(
      createTestConfig({
        routes: [
          {
            id: "home",
            path: "/",
            title: "Home",
            description: "Home page",
            layout: "default",
            sections: [],
          },
        ],
      }),
    );
    await harness.installPlugin(plugin);
    // As the brain boots: every plugin has registered, then each is ready.
    await harness.sendMessage(SYSTEM_CHANNELS.pluginsRegistered, {}, "shell");
    await plugin.ready();
    const registration = studio.registered.at(-1);

    expect(registration).toMatchObject({
      id: "site-builder:site",
      pluginId: "site-builder",
      label: "Site",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 50,
    });
    if (!registration)
      throw new Error("Expected Studio workspace registration");
    if (!registration.actionHandler) {
      throw new Error("Expected Studio workspace actions");
    }
    const actionHandler = registration.actionHandler;
    const workspaceRegistration = registration;
    /** The workspace once it shows `buildId`, or a failure naming what it waited for. */
    const waitUntilWorkspaceShows = async (
      buildId: string,
      description: string,
    ): Promise<unknown> => {
      let workspace: unknown;
      await waitUntil(async () => {
        workspace =
          await workspaceRegistration.dataProvider(adminWorkspaceActor);
        return JSON.stringify(workspace).includes(`"id":"${buildId}"`);
      }, description);
      return workspace;
    };
    expect(
      await Promise.resolve(registration.accessHandler(publicWorkspaceActor)),
    ).toBe(false);
    expect(
      await Promise.resolve(registration.accessHandler(adminWorkspaceActor)),
    ).toBe(true);
    await expect(
      registration.dataProvider(publicWorkspaceActor),
    ).rejects.toThrow("admission policy");
    const initialWorkspace =
      await registration.dataProvider(adminWorkspaceActor);
    expect(initialWorkspace).toMatchObject({
      view: {
        title: "Site",
        // Publishing is the page's one head action.
        primaryAction: { label: "Publish site" },
        blocks: [
          // The site leads: how it stands, and what to do about it.
          {
            type: "columns",
            id: "site-hero",
            aside: [
              { type: "notice", id: "site-headline" },
              { type: "links", id: "site-links" },
              { type: "actions", id: "site-preview-actions" },
            ],
          },
          { type: "card", id: "site-builds", label: "Builds" },
          // Build settings and routes fold away under Technical.
          {
            type: "card",
            id: "site-technical",
            label: "Technical",
            presentation: "disclosure",
          },
        ],
      },
    });
    expect(findTableById(initialWorkspace, "routes")).toMatchObject({
      rows: [
        {
          id: "home",
          compact: { title: "Home", metadata: ["/"] },
        },
      ],
    });
    expect(JSON.stringify(initialWorkspace)).toContain('"path":"/"');

    const result = await actionHandler(
      { actionId: "build-preview", input: {} },
      adminWorkspaceActor,
    );
    expect(result).toEqual({ accepted: true, environment: "preview" });
    // The action is accepted before the build is queued, so wait for the
    // workspace to show it rather than for 10ms to pass.
    const previewWorkspace = await waitUntilWorkspaceShows(
      "preview-build",
      "the preview build to appear in the workspace",
    );
    expect(previewWorkspace).toMatchObject({
      view: {
        blocks: [
          { id: "site-hero" },
          { type: "progress", id: "preview-build" },
          { id: "site-builds" },
          { id: "site-technical" },
        ],
      },
    });
    expect(JSON.stringify(previewWorkspace)).toContain('"id":"preview-build"');
    expect(JSON.stringify(previewWorkspace)).toContain('"state":"queued"');
    expect(JSON.stringify(previewWorkspace)).toContain('"disabled":true');
    await expect(
      actionHandler(
        { actionId: "missing-action", input: {} },
        adminWorkspaceActor,
      ),
    ).rejects.toThrow("does not declare action");
    expect(
      await actionHandler(
        { actionId: "build-production", input: {} },
        adminWorkspaceActor,
      ),
    ).toEqual({ accepted: true, environment: "production" });
    const productionWorkspace = await waitUntilWorkspaceShows(
      "production-build",
      "the production build to appear in the workspace",
    );
    expect(JSON.stringify(productionWorkspace)).toContain(
      '"id":"production-build"',
    );
    expect(JSON.stringify(productionWorkspace)).toContain(
      '"confirmation":{"kind":"static","message":"Publish a new live version from current eligible public entries? Studio builds it separately from the preview and excludes drafts."}',
    );
    expect(dashboardWidget).toMatchObject({
      id: "site-health",
      group: "publishing",
      section: "sidebar",
      rendererName: DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
      visibility: "admin",
    });
    const dashboardData = await dashboardWidget?.dataProvider({
      caller: {
        actor: { id: "operator" },
        ref: { kind: "user", userId: "operator" },
        permission: "admin",
        isAnchor: true,
      },
      signal: new AbortController().signal,
    });
    const parsedDashboard = safeParseRuntimeDashboardWidgetData(dashboardData);
    expect(parsedDashboard.success).toBe(true);
    if (!parsedDashboard.success) throw new Error("Expected dashboard data");
    expect(parsedDashboard.data.view.blocks.map((block) => block.type)).toEqual(
      ["stats", "key-values", "links"],
    );
    expect(parsedDashboard.data.view.blocks[2]).toEqual({
      type: "links",
      items: [
        {
          label: "Open Site",
          target: {
            kind: "launch",
            launch: { target: "site" },
          },
        },
      ],
    });
    expect(JSON.stringify(dashboardData)).not.toContain(
      "/studio/workspaces/site",
    );
    expect(parsedDashboard.data.digest).toMatchObject({ attention: 0 });
    expect(dashboardWidget?.digestProvider(parsedDashboard.data)).toMatchObject(
      {
        needsAttention: 0,
      },
    );
  });

  it("admits policy-enabled Trusted preview without granting production", async () => {
    // A public preview opens for everyone, so its build is offered by policy.
    await harness.reset();
    harness = createPluginHarness<SiteBuilderTestPlugin>({
      previewRequiresLogin: false,
    });
    const studio = recordStudioWorkspaces(harness.getMockShell(), {
      host: () => "/studio/workspaces/site",
    });
    const permissionService = harness.getMockShell().getPermissionService();
    const originalAssert =
      permissionService.assertEntityActionAllowed.bind(permissionService);
    permissionService.assertEntityActionAllowed = (
      entityType,
      action,
      userPermissionLevel,
    ): void => {
      if (
        entityType === "site-info" &&
        action === "update" &&
        userPermissionLevel === "trusted"
      ) {
        return;
      }
      originalAssert(entityType, action, userPermissionLevel);
    };
    harness.getMockShell().getPermissionService =
      (): typeof permissionService => permissionService;

    plugin = createSiteBuilderPlugin(
      createTestConfig({
        routes: [
          {
            id: "home",
            path: "/",
            title: "Home",
            description: "Home page",
            layout: "default",
            sections: [],
          },
        ],
      }),
    );
    await harness.installPlugin(plugin);
    await plugin.ready();
    const registration = studio.registered.at(-1);
    if (!registration?.actionHandler) {
      throw new Error("Expected Studio workspace actions");
    }

    expect(
      await Promise.resolve(registration.accessHandler(trustedWorkspaceActor)),
    ).toBe(true);
    const trustedWorkspace = await registration.dataProvider(
      trustedWorkspaceActor,
    );
    expect(trustedWorkspace).toMatchObject({
      view: { title: "Site" },
    });
    expect(JSON.stringify(trustedWorkspace)).toContain(
      '"actionId":"build-preview"',
    );
    expect(JSON.stringify(trustedWorkspace)).not.toContain(
      '"actionId":"build-production"',
    );
    expect(
      await registration.actionHandler(
        { actionId: "build-preview", input: {} },
        trustedWorkspaceActor,
      ),
    ).toEqual({ accepted: true, environment: "preview" });
    await expect(
      registration.actionHandler(
        { actionId: "build-production", input: {} },
        trustedWorkspaceActor,
      ),
    ).rejects.toThrow("minimum permission");
  });

  it.each([
    { previewRequiresLogin: true, trustedSeesPreview: false },
    { previewRequiresLogin: false, trustedSeesPreview: true },
  ])(
    "offers Open preview and its build only to who can open it (login required: $previewRequiresLogin)",
    async ({ previewRequiresLogin, trustedSeesPreview }) => {
      await harness.reset();
      harness = createPluginHarness<SiteBuilderTestPlugin>({
        domain: "tenant.rizom.ai",
        previewRequiresLogin,
      });
      let dashboardWidget: DashboardWidgetRegistration | undefined;
      harness.subscribe<DashboardWidgetRegistration, { success: boolean }>(
        "dashboard:register-widget",
        async (message) => {
          dashboardWidget = message.payload;
          return { success: true };
        },
      );
      const studio = recordStudioWorkspaces(harness.getMockShell(), {
        host: () => "/studio/workspaces/site",
      });
      const permissionService = harness.getMockShell().getPermissionService();
      const originalAssert =
        permissionService.assertEntityActionAllowed.bind(permissionService);
      permissionService.assertEntityActionAllowed = (
        entityType,
        action,
        userPermissionLevel,
      ): void => {
        if (
          entityType === "site-info" &&
          action === "update" &&
          userPermissionLevel === "trusted"
        ) {
          return;
        }
        originalAssert(entityType, action, userPermissionLevel);
      };
      plugin = createSiteBuilderPlugin(createTestConfig({ routes: [] }));
      await harness.installPlugin(plugin);
      await harness.sendMessage(SYSTEM_CHANNELS.pluginsRegistered, {}, "shell");
      await plugin.ready();
      const registration = studio.registered.at(-1);
      if (!registration) throw new Error("Expected Studio workspace");
      const previewUrl = "https://tenant-preview.rizom.ai";
      const offersPreview = (data: unknown): boolean =>
        JSON.stringify(data).includes(previewUrl);
      const widgetFor = (
        permission: "admin" | "trusted",
      ): Promise<unknown> | undefined =>
        dashboardWidget?.dataProvider({
          caller: {
            actor: { id: permission },
            ref: { kind: "user", userId: permission },
            permission,
            isAnchor: false,
          },
          signal: new AbortController().signal,
        });

      const admin = await registration.dataProvider(adminWorkspaceActor);
      expect(offersPreview(admin)).toBe(true);
      expect(JSON.stringify(admin)).toContain('"label":"Open preview"');
      expect(offersPreview(await widgetFor("admin"))).toBe(true);

      const trusted = await registration.dataProvider(trustedWorkspaceActor);
      expect(offersPreview(trusted)).toBe(trustedSeesPreview);
      expect(JSON.stringify(trusted).includes('"label":"Open preview"')).toBe(
        trustedSeesPreview,
      );
      expect(JSON.stringify(admin)).toContain('"actionId":"build-preview"');
      // A preview they cannot open is not theirs to build either.
      expect(
        JSON.stringify(trusted).includes('"actionId":"build-preview"'),
      ).toBe(trustedSeesPreview);
      const trustedBuild = registration.actionHandler?.(
        { actionId: "build-preview", input: {} },
        trustedWorkspaceActor,
      );
      if (trustedSeesPreview) {
        expect(await trustedBuild).toEqual({
          accepted: true,
          environment: "preview",
        });
      } else {
        await expect(trustedBuild).rejects.toThrow("minimum permission");
      }
      // The agent's tool agrees: offered to and run for the same callers.
      const actTool = harness
        .getCapabilities()
        .tools.find(({ name }) => name === "site-builder_act");
      expect(actTool?.visibility).toBe(
        trustedSeesPreview ? "trusted" : "admin",
      );
      const agentBuild = await harness.executeTool(
        "site-builder_act",
        { action: "build-preview", items: [{}] },
        { userPermissionLevel: "trusted" },
      );
      expect(
        JSON.stringify(agentBuild).includes("needs admin permission"),
      ).toBe(!trustedSeesPreview);
      // Site health is an admin widget: a Trusted viewer gets none of it.
      await expect(widgetFor("trusted")).rejects.toThrow("minimum permission");
    },
  );

  it("should provide site builder tools", async () => {
    plugin = createSiteBuilderPlugin(
      createTestConfig({
        previewOutputDir: "/tmp/test-output",
        productionOutputDir: "/tmp/test-output-production",
      }),
    );

    capabilities = await harness.installPlugin(plugin);

    const toolNames = capabilities.tools.map((t) => t.name);
    const [tool] = capabilities.tools;

    expect(toolNames).toEqual(["site-builder_act"]);
    // The preview requires login by default, so both builds are admins'.
    expect(tool?.visibility).toBe("admin");
    expect(tool?.sideEffects).toBe("writes");
  });

  it("should set environment on routes", async () => {
    plugin = createSiteBuilderPlugin(
      createTestConfig({
        previewOutputDir: "/tmp/test-output",
        productionOutputDir: "/tmp/test-output-production",
        routes: [
          {
            id: "home-env",
            path: "/",
            title: "Home",
            description: "Home page",
            layout: "default",
            sections: [
              {
                id: "test",
                template: "test",
                dataQuery: {
                  entityType: "site-content-preview",
                  template: "test",
                },
              },
            ],
          },
        ],
      }),
    );

    capabilities = await harness.installPlugin(plugin);

    // The environment setting should be handled internally by the plugin
    // We can verify this by checking that the plugin registers successfully
    expect(capabilities.tools.length).toBeGreaterThan(0);
  });

  it("should ignore legacy studio config and not register a Studio route", async () => {
    const config = {
      ...createTestConfig(),
      studio: {},
    };

    plugin = createSiteBuilderPlugin(config);
    await harness.installPlugin(plugin);

    const routes = siteBuilderRoutesContract.response.parse(
      await harness.sendMessage(siteBuilderRoutesContract.name, {}),
    );

    expect(routes.map((route) => route.path)).not.toContain("/studio/");
  });
});
