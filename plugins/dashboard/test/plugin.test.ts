import { describe, expect, it, beforeEach, afterEach, spyOn } from "bun:test";
import {
  consoleJumpDestinationsContract,
  directorySyncStatusContract,
} from "@brains/contracts";
import {
  DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
  dashboardWidgetRegisterContract,
  dashboardWidgetUnregisterContract,
  type DashboardWidgetProviderContext,
  type WebRouteDefinition,
} from "@brains/plugins";
import type {
  BaseEntity,
  EntitySchema,
  EntitySearchRequest,
  SearchResult,
} from "@brains/plugins";
import { createTempDir } from "@brains/test-utils";
import { publicPagePolicy } from "@brains/utils/page-policy";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import { dashboardPlugin, type DashboardPlugin } from "./dashboard-plugins";
import { consoleJumpResponseSchema } from "../src/console-jump";
import {
  baseEntitySchema,
  createPluginHarness,
  createTestEntityAdapter,
} from "@brains/plugins/test";

describe("DashboardPlugin", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let plugin: DashboardPlugin;

  beforeEach(async () => {
    harness = createPluginHarness({ dataDir: "/tmp/test-datadir" });
    plugin = dashboardPlugin();
    await harness.installPlugin(plugin);
  });

  afterEach(async () => {
    await harness.reset();
  });

  describe("Plugin Registration", () => {
    it("should register plugin with correct metadata", () => {
      expect(plugin.id).toBe("dashboard");
      expect(plugin.type).toBe("service");
      expect(plugin.version).toBeDefined();
    });

    it("should not require site-builder as a plugin dependency", () => {
      expect(plugin.dependencies ?? []).toEqual([]);
    });

    it("keeps its dashboard data off the shared data-source registry", () => {
      expect(
        harness
          .getMockShell()
          .getDataSourceRegistry()
          .has("dashboard:dashboard"),
      ).toBe(false);
    });

    it("should expose no tools", async () => {
      const fresh = createPluginHarness({ dataDir: "/tmp/test-datadir" });
      const capabilities = await fresh.installPlugin(dashboardPlugin());
      expect(capabilities.tools).toHaveLength(0);
      await fresh.reset();
    });

    it("should advertise the dashboard endpoint and interaction", () => {
      const shell = harness.getMockShell();
      const dashboardEndpoint = shell
        .listEndpoints()
        .find((endpoint) => endpoint.pluginId === "dashboard");
      const dashboardInteraction = shell
        .listInteractions()
        .find((interaction) => interaction.id === "dashboard");

      expect(dashboardEndpoint).toMatchObject({
        label: "Dashboard",
        url: "/dashboard",
        pluginId: "dashboard",
        visibility: "public",
      });
      expect(dashboardInteraction).toMatchObject({
        id: "dashboard",
        label: "Dashboard",
        href: "/dashboard",
        kind: "human",
        pluginId: "dashboard",
        visibility: "public",
      });
    });
  });

  describe("Web routes", () => {
    it("should expose the dashboard page and console jump routes", async () => {
      const routes = plugin.getWebRoutes();
      expect(routes).toHaveLength(8);
      const pageRoute = routes.find((route) => route.path === "/dashboard");
      expect(pageRoute).toMatchObject({
        path: "/dashboard",
        method: "GET",
        public: true,
      } satisfies Partial<WebRouteDefinition>);
      expect(
        routes.find((route) => route.path === "/api/console/jump"),
      ).toBeDefined();

      const response = await pageRoute?.handler(
        new Request("http://brain/dashboard"),
      );
      expect(response?.status).toBe(200);
      expect(response?.headers.get("content-type")).toContain("text/html");
      expect(response?.headers.get("cache-control")).toBe("private, no-store");
      // No other site may frame the page and overlay a click on it.
      expect(response?.headers.get("x-frame-options")).toBe("DENY");
      const policy = response?.headers.get("content-security-policy") ?? "";
      const nonce = /'nonce-([\w-]{36})'/.exec(policy)?.[1];
      expect(nonce).toBeDefined();
      expect(policy).toBe(publicPagePolicy(nonce ?? ""));
      const html = await response?.text();
      // Each inline script of the page is one the policy names.
      const inline = html?.match(/<script(?![^>]*\ssrc=)[^>]*>/g) ?? [];
      expect(inline.length).toBeGreaterThan(0);
      expect(inline.filter((tag) => !tag.includes(`nonce="${nonce}"`))).toEqual(
        [],
      );
      expect(html).toContain("Test Owner");
      expect(html).toContain("What I hold");
      expect(html).toContain("Public brain");
      expect(html).toContain("dashboard:dashboard");
      expect(html).not.toContain("data-studio-frame");
      expect(html).toMatch(
        /<link[^>]*data-dashboard-styles[^>]*href="\/dashboard\/assets\/dashboard\.[a-f0-9]{64}\.css"/,
      );
      expect(html).toMatch(
        /<script[^>]*data-dashboard-script[^>]*src="\/dashboard\/assets\/dashboard\.[a-f0-9]{64}\.js"/,
      );
      expect(html).not.toContain("<style data-dashboard-styles");

      // The external client bundle still ships the jump palette wired to ⌘K.
      const scriptPath = html?.match(
        /data-dashboard-script[^>]*src="([^"]+)"/,
      )?.[1];
      const scriptResponse = await plugin
        .getWebRoutes()
        .find((route) => route.path === scriptPath)
        ?.handler(new Request(`http://brain${scriptPath}`));
      expect(await scriptResponse?.text()).toContain("/api/console/jump");
    });

    it("serves the site's fonts and theme cascade without its page rules", async () => {
      const themedPlugin = dashboardPlugin();
      const themed = createPluginHarness({ dataDir: "/tmp/test-datadir" });
      themed.getMockShell().getThemeCSS = (): string => `
        @layer theme { :root { --color-accent: teal; --font-heading: Garden; } }
        @import url("/garden.css");
        @font-face { font-family: Garden; src: url(/garden.woff2); }
        :root[data-theme="dark"] { --color-accent: cyan; overflow: hidden; }
        header { display: none; }
        @theme inline { --font-display: var(--font-heading); }
      `;
      await themed.installPlugin(themedPlugin);

      const routes = themedPlugin.getWebRoutes();
      const pageRoute = routes.find((route) => route.path === "/dashboard");
      const pageResponse = await pageRoute?.handler(
        new Request("http://brain/dashboard"),
      );
      const html = await pageResponse?.text();
      const themePath = html?.match(
        /data-dashboard-theme[^>]*href="([^"]+)"/,
      )?.[1];

      expect(themePath).toMatch(
        /^\/dashboard\/assets\/theme\.[a-f0-9]{64}\.css$/,
      );
      const themeRoute = routes.find((route) => route.path === themePath);
      expect(themeRoute).toBeDefined();

      const themeResponse = await themeRoute?.handler(
        new Request(`http://brain${themePath}`),
      );
      expect(themeResponse?.status).toBe(200);
      expect(themeResponse?.headers.get("Content-Type")).toBe(
        "text/css; charset=utf-8",
      );
      const css = await themeResponse?.text();
      expect(css?.trimStart()).toStartWith('@import url("/garden.css");');
      expect(css).toContain("@font-face");
      expect(css).toContain("--font-heading: Garden");
      expect(css).toContain("--color-accent: teal");
      expect(css).toContain(':root[data-theme="dark"] { --color-accent: cyan;');
      expect(css).not.toMatch(
        /Bricolage Grotesque|overflow: hidden|display: none|@theme/,
      );
      await themed.reset();
    });

    it("builds anonymous card holdings from published public records only", async () => {
      harness
        .getEntityRegistry()
        .registerEntityType(
          "public-note",
          baseEntitySchema,
          createTestEntityAdapter("public-note"),
        );
      for (const [id, status, visibility] of [
        ["published", "published", "public"],
        ["statusless", undefined, "public"],
        ["draft", "draft", "public"],
        ["private", "published", "restricted"],
      ] as const) {
        await harness.getEntityService().createEntity({
          entity: {
            id,
            entityType: "public-note",
            content: id,
            metadata: status ? { status } : {},
            visibility,
          },
        });
      }

      const response = await plugin
        .getWebRoutes()[0]
        ?.handler(new Request("http://brain/dashboard"));
      const html = await response?.text();

      expect(response?.status).toBe(200);
      // The published and the statusless note; never the draft or the private one.
      expect(html).toContain("2 public");
      expect(html).toContain("Public notes");
      expect(html).toContain("What I hold");
    });

    it("should require an authenticated session for the console jump", async () => {
      const route = plugin
        .getWebRoutes()
        .find((r) => r.path === "/api/console/jump");

      const response = await route?.handler(
        new Request("http://brain/api/console/jump?q=verd"),
      );

      expect(response?.status).toBe(401);
    });

    it("should require Admin access for the console jump", async () => {
      const authPlugin = authServicePlugin({
        storageDir: await createTempDir("dashboard-jump-trusted-"),
      });
      await harness.installPlugin(authPlugin);
      const trusted = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createUser({
        displayName: "Trusted user",
        role: "trusted",
      });
      const session = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createAuthSession(trusted.userId);
      const cookie = session.cookie.split(";")[0] ?? session.cookie;
      const route = plugin
        .getWebRoutes()
        .find((r) => r.path === "/api/console/jump");

      const response = await route?.handler(
        new Request("http://brain/api/console/jump?q=system", {
          headers: { Cookie: cookie },
        }),
      );

      expect(response?.status).toBe(403);
    });

    it("should return grouped jump doors for an authenticated user", async () => {
      const authPlugin = authServicePlugin({
        storageDir: await createTempDir("dashboard-jump-auth-"),
      });
      await harness.installPlugin(authPlugin);
      const session = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createAuthSession();
      const cookie = session.cookie.split(";")[0] ?? session.cookie;
      harness.getMockShell().registerPlugin({
        id: "studio",
        version: "1.0.0",
        type: "service" as const,
        packageName: "@brains/studio",
        // A real registration: the jump palette only reads getWebRoutes, but
        // registerPlugin takes a whole Plugin, and supplying one keeps this
        // checked against the interface instead of asserted past it.
        register: async () => ({
          tools: [],
          resources: [],
          commands: [],
          handlers: [],
        }),
        getWebRoutes: () => [
          {
            path: "/studio",
            role: "studio",
            method: "GET" as const,
            public: true,
            handler: async (): Promise<Response> => new Response("ok"),
          },
        ],
      });
      const asked: unknown[] = [];
      harness
        .getMockShell()
        .getMessageBus()
        .subscribe(consoleJumpDestinationsContract.name, async (message) => {
          asked.push(message.payload);
          return {
            success: true,
            data: [
              {
                id: "studio/overview",
                title: "Overview",
                sub: "Studio",
                href: "/studio",
                primary: true,
              },
            ],
          };
        });

      const route = plugin
        .getWebRoutes()
        .find((r) => r.path === "/api/console/jump");
      const response = await route?.handler(
        new Request("http://brain/api/console/jump?q=", {
          headers: { Cookie: cookie },
        }),
      );

      expect(response?.status).toBe(200);
      const data = consoleJumpResponseSchema.parse(await response?.json());
      const sections = data.groups.find((group) => group.id === "sections");
      expect(sections?.items.map((item) => item.href)).toEqual([
        "/dashboard#overview",
        "/dashboard#knowledge",
        "/dashboard#network",
        "/dashboard#connect",
        "/dashboard#system",
      ]);
      expect(asked).toEqual([{ permissionLevel: "admin" }]);
      expect(data.groups[0]).toEqual({
        id: "studio",
        label: "Studio",
        items: [
          {
            id: "studio/overview",
            title: "Overview",
            sub: "Studio",
            href: "/studio",
            tag: "studio",
          },
        ],
      });
      // No search hits in this harness, so there are no entity doors.
      expect(data.groups.find((group) => group.id === "entities")).toBe(
        undefined,
      );
    });

    it("should map search hits to Studio doors, falling back to ids", async () => {
      const authPlugin = authServicePlugin({
        storageDir: await createTempDir("dashboard-jump-entities-"),
      });
      await harness.installPlugin(authPlugin);
      const session = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createAuthSession();
      const cookie = session.cookie.split(";")[0] ?? session.cookie;

      const shell = harness.getMockShell();
      shell.registerPlugin({
        id: "studio",
        version: "1.0.0",
        type: "service" as const,
        packageName: "@brains/studio",
        register: async () => ({
          tools: [],
          resources: [],
          commands: [],
          handlers: [],
        }),
        getWebRoutes: () => [
          {
            path: "/studio",
            role: "studio",
            method: "GET" as const,
            public: true,
            handler: async (): Promise<Response> => new Response("ok"),
          },
        ],
      });

      const entityService = shell.getEntityService();
      const titledNote = {
        id: "verdigris-pigments",
        entityType: "note",
        content: "",
        created: "",
        updated: "",
        visibility: "public" as const,
        metadata: { title: "Verdigris pigments" },
        contentHash: "",
      };
      const untitledNote = {
        id: "untitled-note",
        entityType: "note",
        content: "",
        created: "",
        updated: "",
        visibility: "public" as const,
        metadata: {},
        contentHash: "",
      };
      // A singleton whose name only its adapter reads from the content.
      const character = {
        id: "brain-character",
        entityType: "brain-character",
        content: "",
        created: "",
        updated: "",
        visibility: "public" as const,
        metadata: {},
        contentHash: "",
      };
      const characterAdapter = createTestEntityAdapter("brain-character", {
        isSingleton: true,
      });
      characterAdapter.extractMetadata = (): Record<string, unknown> => ({
        name: "Profound Specialist",
      });
      harness
        .getEntityRegistry()
        .registerEntityType(
          "brain-character",
          baseEntitySchema,
          characterAdapter,
        );
      function searchStub(
        request: EntitySearchRequest,
      ): Promise<SearchResult<BaseEntity>[]>;
      function searchStub<T extends BaseEntity>(
        request: EntitySearchRequest,
        schema: EntitySchema<T>,
      ): Promise<SearchResult<T>[]>;
      async function searchStub(
        _request: EntitySearchRequest,
        schema?: EntitySchema<BaseEntity>,
      ): Promise<SearchResult<BaseEntity>[]> {
        const results = [
          { entity: titledNote, score: 1, excerpt: "" },
          { entity: untitledNote, score: 0.5, excerpt: "" },
          { entity: character, score: 0.4, excerpt: "" },
        ];
        return schema
          ? results.map((result) => ({
              ...result,
              entity: schema.parse(result.entity),
            }))
          : results;
      }
      entityService.search = searchStub;

      const route = plugin
        .getWebRoutes()
        .find((r) => r.path === "/api/console/jump");
      const response = await route?.handler(
        new Request("http://brain/api/console/jump?q=verd", {
          headers: { Cookie: cookie },
        }),
      );

      expect(response?.status).toBe(200);
      const data = consoleJumpResponseSchema.parse(await response?.json());
      const entities = data.groups.find((group) => group.id === "entities");
      expect(entities?.items).toEqual([
        {
          id: "note/verdigris-pigments",
          title: "Verdigris pigments",
          sub: "Note",
          href: "/studio/entities/note/verdigris-pigments",
          tag: "studio",
        },
        {
          id: "note/untitled-note",
          title: "untitled-note",
          sub: "Note",
          href: "/studio/entities/note/untitled-note",
          tag: "studio",
        },
        {
          id: "brain-character/brain-character",
          title: "Profound Specialist",
          sub: "Brain character",
          href: "/studio/entities/brain-character/brain-character",
          tag: "studio",
        },
      ]);
    });

    it("should still offer section links when search fails", async () => {
      const authPlugin = authServicePlugin({
        storageDir: await createTempDir("dashboard-jump-degrade-"),
      });
      await harness.installPlugin(authPlugin);
      const session = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createAuthSession();
      const cookie = session.cookie.split(";")[0] ?? session.cookie;

      const shell = harness.getMockShell();
      const entityService = shell.getEntityService();
      entityService.search = async (): Promise<never> => {
        throw new Error("index warming");
      };

      const route = plugin
        .getWebRoutes()
        .find((r) => r.path === "/api/console/jump");
      // "net" matches the Network section and is long enough to trigger the
      // (failing) entity search — the response degrades, never errors.
      const response = await route?.handler(
        new Request("http://brain/api/console/jump?q=net", {
          headers: { Cookie: cookie },
        }),
      );

      expect(response?.status).toBe(200);
      const data = consoleJumpResponseSchema.parse(await response?.json());
      expect(data.groups.find((group) => group.id === "entities")).toBe(
        undefined,
      );
      expect(
        data.groups.find((group) => group.id === "sections"),
      ).toBeDefined();
    });

    it("should hide restricted endpoints and interactions from public visitors", async () => {
      const shell = harness.getMockShell();
      shell.registerEndpoint({
        label: "Public Site",
        url: "https://brain.test",
        pluginId: "webserver",
        priority: 10,
      });
      shell.registerEndpoint({
        label: "MCP",
        url: "/mcp",
        pluginId: "mcp",
        priority: 30,
        visibility: "trusted",
      });
      shell.registerEndpoint({
        label: "Member Studio endpoint",
        url: "/studio",
        pluginId: "studio",
        priority: 40,
        visibility: "public",
        requiresActiveSession: true,
      });
      shell.registerInteraction({
        id: "a2a",
        label: "A2A",
        href: "/a2a",
        kind: "agent",
        pluginId: "a2a",
        priority: 20,
      });
      shell.registerInteraction({
        id: "studio",
        label: "Studio",
        href: "/studio",
        kind: "admin",
        pluginId: "studio",
        priority: 40,
        visibility: "public",
        requiresActiveSession: true,
      });

      const routes = plugin.getWebRoutes();
      const response = await routes[0]?.handler(
        new Request("http://brain/dashboard"),
      );
      const html = await response?.text();

      expect(html).toContain("Public Site");
      expect(html).toContain("A2A");
      expect(html).not.toContain("MCP");
      expect(html).not.toContain("Member Studio Endpoint");
      expect(html).not.toContain(
        'interaction-link--admin" href="http://brain/studio"',
      );
    });

    it("shows the brain's version and uptime to an admin only", async () => {
      await harness.installPlugin(
        authServicePlugin({
          storageDir: await createTempDir("dashboard-runtime-auth-"),
        }),
      );
      const auth = authServiceOf(harness.getMockShell().getAuthRegistry());
      const pageFor = async (
        role?: "admin" | "trusted",
      ): Promise<string | undefined> => {
        const person = role
          ? await auth.createUser({ displayName: role, role, status: "active" })
          : undefined;
        const session = person
          ? await auth.createAuthSession(person.userId)
          : undefined;
        const response = await plugin.getWebRoutes()[0]?.handler(
          new Request("http://brain/dashboard?view=public", {
            headers: session ? { Cookie: session.cookie } : {},
          }),
        );
        return response?.text();
      };
      const { version } = await harness.getMockShell().getAppInfo();

      const adminPage = await pageFor("admin");
      expect(adminPage).toContain(`v${version}`);
      expect(adminPage).toContain("Uptime");
      for (const page of [await pageFor(), await pageFor("trusted")]) {
        expect(page).toContain("System status");
        expect(page).not.toContain(`v${version}`);
        expect(page).not.toContain("Uptime");
      }
    });

    it("redirects every active person from the public Dashboard into Studio", async () => {
      const authPlugin = authServicePlugin({
        storageDir: await createTempDir("dashboard-public-session-auth-"),
      });
      await harness.installPlugin(authPlugin);
      const person = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createUser({
        displayName: "Public member",
        role: "public",
        status: "active",
      });
      const session = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createAuthSession(person.userId);
      const shell = harness.getMockShell();
      shell.registerEndpoint({
        label: "Member Studio endpoint",
        url: "/studio",
        pluginId: "studio",
        priority: 40,
        visibility: "public",
        requiresActiveSession: true,
      });
      shell.registerInteraction({
        id: "studio",
        label: "Studio",
        href: "/studio",
        kind: "admin",
        pluginId: "studio",
        priority: 40,
        visibility: "public",
        requiresActiveSession: true,
      });
      shell.registerPlugin({
        id: "studio",
        version: "1.0.0",
        type: "service",
        packageName: "@brains/studio",
        register: async () => ({
          tools: [],
          resources: [],
          commands: [],
          handlers: [],
        }),
        getWebRoutes: (): WebRouteDefinition[] => [
          {
            path: "/studio",
            role: "studio",
            method: "GET",
            public: true,
            handler: async (): Promise<Response> => new Response("ok"),
          },
        ],
      });

      const pageRoute = plugin.getWebRoutes()[0];
      const anonymousResponse = await pageRoute?.handler(
        new Request("http://brain/dashboard"),
      );
      const anonymousHtml = await anonymousResponse?.text();
      expect(anonymousHtml).not.toContain('data-console-surface="studio"');
      expect(anonymousHtml).not.toContain("Operators → Studio");

      const response = await pageRoute?.handler(
        new Request("http://brain/dashboard", {
          headers: { Cookie: session.cookie },
        }),
      );

      expect(response?.status).toBe(302);
      expect(response?.headers.get("location")).toBe("/studio");
      expect(response?.headers.get("cache-control")).toBe("no-store");

      const previewResponse = await pageRoute?.handler(
        new Request("http://brain/dashboard?view=public", {
          headers: { Cookie: session.cookie },
        }),
      );
      const previewHtml = await previewResponse?.text();
      expect(previewResponse?.status).toBe(200);
      expect(previewHtml).toContain('class="public-header ');
      expect(previewHtml).not.toContain("Public member");
    });

    it("keeps hidden widget groups out of public navigation", async () => {
      await harness.sendMessage(dashboardWidgetRegisterContract.name, {
        id: "pipeline",
        pluginId: "content-pipeline",
        title: "Publication Pipeline",
        group: "publishing",
        section: "primary",
        priority: 10,
        rendererName: "DeclarativeOperatorWidget",
        visibility: "admin",
        dataProvider: async () => ({ summary: {}, items: [] }),
      });

      const routes = plugin.getWebRoutes();
      const response = await routes[0]?.handler(
        new Request("http://brain/dashboard"),
      );
      const html = await response?.text();

      expect(html).toContain('href="#overview"');
      expect(html).not.toContain('href="#publishing"');
      expect(html).not.toContain("Publication Pipeline");
    });

    it("should keep non-public widgets off the Dashboard for an Admin session", async () => {
      const authPlugin = authServicePlugin({
        storageDir: await createTempDir("dashboard-public-widgets-only-"),
      });
      await harness.installPlugin(authPlugin);
      const session = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createAuthSession();
      let privateProviderCalls = 0;
      await harness.sendMessage(dashboardWidgetRegisterContract.name, {
        id: "private-operations",
        pluginId: "operations",
        title: "Private operations",
        group: "system",
        section: "primary",
        priority: 10,
        rendererName: DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
        visibility: "trusted",
        dataProvider: async () => {
          privateProviderCalls += 1;
          return { view: { blocks: [] } };
        },
      });

      const response = await plugin.getWebRoutes()[0]?.handler(
        new Request("http://brain/dashboard", {
          headers: { Cookie: session.cookie },
        }),
      );
      const html = await response?.text();

      expect(privateProviderCalls).toBe(0);
      expect(html).not.toContain("Private operations");
      expect(html).not.toContain("private console widget is hidden");
    });

    it("keeps private operator diagnostics out of public System status", async () => {
      let syncStatusCalls = 0;
      harness.subscribe(directorySyncStatusContract.name, async () => {
        syncStatusCalls += 1;
        return {
          success: true,
          data: {
            syncPath: "/private/content",
            isInitialized: true,
            watchEnabled: true,
          },
        };
      });

      const response = await plugin
        .getWebRoutes()[0]
        ?.handler(new Request("http://brain/dashboard"));
      const html = await response?.text();

      expect(syncStatusCalls).toBe(0);
      expect(html).not.toContain("/private/content");
      expect(html).not.toContain("Content sync");
      expect(html).not.toContain("Job queue");
      expect(html).toContain("Knowledge map");
      expect(html).toContain("public topics");
    });

    it("offers Ask while Web Chat's public Ask door is open, with the Dashboard's own Ask off", async () => {
      const shell = harness.getMockShell();
      shell.registerPlugin({
        id: "web-chat",
        version: "1.0.0",
        type: "interface",
        packageName: "@brains/web-chat",
        register: async () => ({
          tools: [],
          resources: [],
          commands: [],
          handlers: [],
        }),
        getWebRoutes: (): WebRouteDefinition[] => [
          {
            path: "/ask",
            role: "ask",
            method: "GET",
            public: true,
            handler: async (): Promise<Response> => new Response("ok"),
          },
        ],
      });
      const askDoor = (status: "available" | "disabled"): void =>
        shell.registerInteraction({
          id: "public-ask",
          label: "Ask",
          href: "/ask",
          kind: "human",
          pluginId: "web-chat",
          priority: 15,
          visibility: "public",
          status,
        });
      const page = async (): Promise<string> =>
        (await (
          await plugin
            .getWebRoutes()[0]
            ?.handler(new Request("http://brain/dashboard"))
        )?.text()) ?? "";

      askDoor("available");
      const on = await page();
      expect(on).toContain('class="public-header-ask ');
      expect(on).toContain('href="/ask"');
      // The invitation links out without embedding a guest session.
      expect(on).not.toContain("data-guest-dashboard");

      askDoor("disabled");
      const off = await page();
      expect(off).not.toContain('class="public-header-ask ');
      expect(off).not.toContain('href="/ask"');
    });

    it("reports the brain's own readiness, and says so when it cannot read it", async () => {
      const shell = harness.getMockShell();
      const reported = await shell.getRuntimeReadiness();
      const read = spyOn(shell, "getRuntimeReadiness").mockResolvedValue({
        ...reported,
        operationalStatus: "degraded",
        checkedAt: "2026-12-06T08:00:00.000Z",
        checks: [
          { name: "private-probe", status: "degraded", message: "secret" },
        ],
      });
      const page = async (): Promise<string> =>
        (await (
          await plugin
            .getWebRoutes()[0]
            ?.handler(new Request("http://brain/dashboard"))
        )?.text()) ?? "";

      const degraded = await page();
      expect(degraded).toContain("degraded · public only");
      expect(degraded).toContain("The brain reports degraded operation");
      expect(degraded).toContain('dateTime="2026-12-06T08:00:00.000Z"');
      expect(degraded).not.toContain("private-probe");
      expect(degraded).not.toContain("secret");

      read.mockRejectedValue(new Error("database locked"));
      const unread = await page();
      expect(unread).toContain("status unknown · public only");
      expect(unread).not.toContain("database locked");
      read.mockRestore();
    });

    it("does not project authenticated identity into the public page", async () => {
      const authPlugin = authServicePlugin({
        storageDir: await createTempDir("dashboard-trusted-auth-"),
      });
      await harness.installPlugin(authPlugin);
      const trustedUser = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createUser({
        displayName: "Mira Reyes",
        role: "trusted",
        status: "active",
      });
      const session = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createAuthSession(trustedUser.userId);
      const cookie = session.cookie.split(";")[0] ?? session.cookie;
      const shell = harness.getMockShell();
      shell.registerEndpoint({
        label: "MCP",
        url: "/mcp",
        pluginId: "mcp",
        priority: 30,
        visibility: "trusted",
      });
      shell.registerEndpoint({
        label: "Studio",
        url: "/studio",
        pluginId: "studio",
        priority: 40,
        visibility: "admin",
      });

      const routes = plugin.getWebRoutes();
      const response = await routes[0]?.handler(
        new Request("http://brain/dashboard", {
          headers: { Cookie: cookie },
        }),
      );
      const html = await response?.text();

      expect(html).not.toContain("Mira Reyes");
      expect(html).not.toContain("MCP");
      expect(html).not.toContain('href="http://brain/studio"');
      expect(html).not.toContain('href="#people"');
    });

    it("keeps public providers anonymous while forwarding request cancellation", async () => {
      const authPlugin = authServicePlugin({
        storageDir: `/tmp/dashboard-declarative-auth-${Date.now()}`,
      });
      await harness.installPlugin(authPlugin);
      const trustedUser = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createUser({
        displayName: "Mira Reyes",
        role: "trusted",
        status: "active",
      });
      const session = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createAuthSession(trustedUser.userId);
      const cookie = session.cookie.split(";")[0] ?? session.cookie;
      const providerContexts: DashboardWidgetProviderContext[] = [];
      let hiddenProviderCalls = 0;

      await harness.sendMessage(dashboardWidgetRegisterContract.name, {
        id: "skills",
        pluginId: "reader",
        group: "network",
        title: "Reader skills",
        visibility: "public",
        rendererName: DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
        dataProvider: async (context: DashboardWidgetProviderContext) => {
          providerContexts.push(context);
          return {
            view: {
              blocks: [
                {
                  type: "list",
                  id: "skills",
                  empty: "No skills advertised yet.",
                  items: [
                    {
                      id: "reading",
                      title: "Reading <script>alert('nope')</script>",
                      description: "3 public sources saved",
                    },
                  ],
                },
              ],
            },
          };
        },
      });
      await harness.sendMessage(dashboardWidgetRegisterContract.name, {
        id: "anchor-only",
        pluginId: "reader",
        group: "knowledge",
        title: "Anchor only",
        visibility: "admin",
        rendererName: DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
        dataProvider: async () => {
          hiddenProviderCalls += 1;
          return { view: { blocks: [] } };
        },
      });

      const route = plugin
        .getWebRoutes()
        .find((candidate) => candidate.path === "/dashboard");
      const abortController = new AbortController();
      const response = await route?.handler(
        new Request("http://brain/dashboard", {
          headers: { Cookie: cookie },
          signal: abortController.signal,
        }),
      );
      const html = await response?.text();

      expect(providerContexts).toHaveLength(1);
      expect(providerContexts[0]?.caller).toBeNull();
      expect(hiddenProviderCalls).toBe(0);
      expect(html).toContain(
        "Reading &lt;script&gt;alert(&#x27;nope&#x27;)&lt;/script&gt;",
      );
      expect(html).toContain("3 public sources saved");
      expect(html).not.toContain("<script>alert('nope')</script>");
      abortController.abort();
      expect(providerContexts[0]?.signal.aborted).toBeTrue();
    });

    it("keeps Admin-only descriptors out of the public card", async () => {
      const authPlugin = authServicePlugin({
        storageDir: await createTempDir("dashboard-auth-"),
      });
      await harness.installPlugin(authPlugin);
      const adminUser = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createUser({
        displayName: "Yeehaa",
        role: "admin",
        status: "active",
      });
      const session = await authServiceOf(
        harness.getMockShell().getAuthRegistry(),
      ).createAuthSession(adminUser.userId);
      const cookie = session.cookie.split(";")[0] ?? session.cookie;
      const shell = harness.getMockShell();
      shell.registerEndpoint({
        label: "MCP",
        url: "/mcp",
        pluginId: "mcp",
        priority: 30,
        visibility: "trusted",
      });
      shell.registerEndpoint({
        label: "Studio",
        url: "/studio",
        pluginId: "studio",
        priority: 40,
        visibility: "admin",
      });
      shell.registerInteraction({
        id: "studio",
        label: "Studio",
        href: "/studio",
        kind: "admin",
        pluginId: "studio",
        priority: 40,
        visibility: "admin",
      });

      const routes = plugin.getWebRoutes();
      const response = await routes[0]?.handler(
        new Request("http://brain/dashboard", {
          headers: { Cookie: cookie },
        }),
      );
      const html = await response?.text();

      expect(html).not.toContain("Yeehaa");
      expect(html).not.toContain("MCP");
      expect(html).toContain("Studio");
      expect(html).not.toContain('href="#people"');
      expect(html).not.toContain('id="people"');
      expect(html).not.toContain("/auth/admin/users");
      expect(html).not.toContain("restricted widget is hidden");
    });
  });

  describe("Widget Registration via Messaging", () => {
    it("answers the widget contracts as their one owner", () => {
      const imposter = harness.getServiceContext("imposter");

      expect(() =>
        imposter.messaging.answer(
          dashboardWidgetRegisterContract,
          async () => undefined,
        ),
      ).toThrow("already has an owner");
      expect(() =>
        imposter.messaging.answer(
          dashboardWidgetUnregisterContract,
          async () => undefined,
        ),
      ).toThrow("already has an owner");
    });

    it("registers and withdraws a widget through the dashboard namespace", async () => {
      const context = harness.getServiceContext("reading");
      const registry = plugin.getWidgetRegistry();

      expect(context.dashboard.isAvailable()).toBe(true);
      expect(
        await context.dashboard.registerWidget({
          id: "library",
          title: "Library",
          group: "knowledge",
          rendererName: DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
          renderer: { component: () => null, clientStyles: ".library {}" },
          dataProvider: async () => ({ view: { blocks: [] } }),
        }),
      ).toBe(true);
      expect(registry?.get("reading", "library")).toMatchObject({
        id: "library",
        pluginId: "reading",
        priority: 50,
        section: "primary",
        visibility: "public",
        renderer: { clientStyles: ".library {}" },
      });

      expect(await context.dashboard.unregisterWidget("library")).toBe(true);
      expect(registry?.get("reading", "library")).toBeUndefined();
    });

    it("refuses an invalid widget before it reaches the dashboard", async () => {
      const context = harness.getServiceContext("reading");

      await expect(
        context.dashboard.registerWidget({
          id: "library",
          title: "Library",
          group: "",
          rendererName: DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
          dataProvider: async () => ({ view: { blocks: [] } }),
        }),
      ).rejects.toThrow("group");
      expect(plugin.getWidgetRegistry()?.get("reading", "library")).toBe(
        undefined,
      );
    });

    it("should register widget when receiving dashboard:register-widget message", async () => {
      await harness.sendMessage(dashboardWidgetRegisterContract.name, {
        id: "test-widget",
        pluginId: "test-plugin",
        group: "knowledge",
        title: "Test Widget",
        section: "primary",
        priority: 10,
        rendererName: "DeclarativeOperatorWidget",
        dataProvider: async () => ({ count: 42 }),
      });

      const registry = plugin.getWidgetRegistry();
      expect(registry).toBeDefined();
      const testPluginWidgets =
        registry?.list().filter((w) => w.pluginId === "test-plugin") ?? [];
      expect(testPluginWidgets).toHaveLength(1);
      expect(testPluginWidgets[0]).toMatchObject({
        id: "test-widget",
        pluginId: "test-plugin",
      });
    });

    it("should unregister widget when receiving dashboard:unregister-widget message", async () => {
      await harness.sendMessage(dashboardWidgetRegisterContract.name, {
        id: "test-widget",
        pluginId: "test-plugin",
        group: "knowledge",
        title: "Test Widget",
        section: "primary",
        priority: 10,
        rendererName: "DeclarativeOperatorWidget",
        dataProvider: async () => ({ count: 42 }),
      });

      await harness.sendMessage(dashboardWidgetUnregisterContract.name, {
        pluginId: "test-plugin",
        widgetId: "test-widget",
      });

      const registry = plugin.getWidgetRegistry();
      const testPluginWidgets =
        registry?.list().filter((w) => w.pluginId === "test-plugin") ?? [];
      expect(testPluginWidgets).toHaveLength(0);
    });

    it("should unregister all widgets for a plugin", async () => {
      await harness.sendMessage(dashboardWidgetRegisterContract.name, {
        id: "widget-1",
        pluginId: "test-plugin",
        group: "knowledge",
        title: "Widget 1",
        section: "primary",
        priority: 10,
        rendererName: "DeclarativeOperatorWidget",
        dataProvider: async () => ({}),
      });

      await harness.sendMessage(dashboardWidgetRegisterContract.name, {
        id: "widget-2",
        pluginId: "test-plugin",
        group: "knowledge",
        title: "Widget 2",
        section: "secondary",
        priority: 20,
        rendererName: "DeclarativeOperatorWidget",
        dataProvider: async () => ({}),
      });

      const registry = plugin.getWidgetRegistry();
      const testPluginCount = (): number =>
        registry?.list().filter((w) => w.pluginId === "test-plugin").length ??
        0;

      expect(testPluginCount()).toBe(2);

      await harness.sendMessage(dashboardWidgetUnregisterContract.name, {
        pluginId: "test-plugin",
      });

      expect(testPluginCount()).toBe(0);
    });

    it("should return a structured error for a malformed unregister payload", async () => {
      const response = await harness
        .getMockShell()
        .getMessageBus()
        .send({
          type: dashboardWidgetUnregisterContract.name,
          payload: { widgetId: 42 },
          sender: "test",
        });

      expect(response).toEqual({
        success: false,
        error: "Invalid dashboard:unregister-widget request",
        code: "invalid_input",
      });
    });

    it("should reject a widget registration without a group", async () => {
      const response = await harness
        .getMockShell()
        .getMessageBus()
        .send({
          type: dashboardWidgetRegisterContract.name,
          payload: {
            id: "legacy-widget",
            pluginId: "test-plugin",
            title: "Legacy Widget",
            section: "primary",
            priority: 10,
            rendererName: "DeclarativeOperatorWidget",
            dataProvider: async () => ({ ok: true }),
          },
          sender: "test",
        });

      expect(response).toEqual({
        success: false,
        error: "Invalid dashboard:register-widget request",
        code: "invalid_input",
      });
      const registry = plugin.getWidgetRegistry();
      const testPluginWidgets =
        registry?.list().filter((w) => w.pluginId === "test-plugin") ?? [];
      expect(testPluginWidgets).toHaveLength(0);
    });

    it("should reject nondeclarative renderer names", async () => {
      await harness.sendMessage(dashboardWidgetRegisterContract.name, {
        id: "broken-widget",
        pluginId: "test-plugin",
        group: "knowledge",
        title: "Broken Widget",
        section: "secondary",
        priority: 14,
        rendererName: "BrokenWidget",
        dataProvider: async () => ({ ok: true }),
      });

      const registry = plugin.getWidgetRegistry();
      const testPluginWidgets =
        registry?.list().filter((w) => w.pluginId === "test-plugin") ?? [];
      expect(testPluginWidgets).toHaveLength(0);
    });

    it("should reject plugin-owned browser assets", async () => {
      await harness.sendMessage(dashboardWidgetRegisterContract.name, {
        id: "private-browser-widget",
        pluginId: "test-plugin",
        group: "knowledge",
        title: "Private browser widget",
        rendererName: "DeclarativeOperatorWidget",
        component: () => null,
        clientStyles: ".private-widget {}",
        clientScript: "window.privateWidget = true;",
        dataProvider: async () => ({ view: { blocks: [] } }),
      });

      expect(
        plugin
          .getWidgetRegistry()
          ?.get("test-plugin", "private-browser-widget"),
      ).toBeUndefined();
    });
  });
});
