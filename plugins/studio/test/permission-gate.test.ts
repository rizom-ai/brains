import { enableChatCapability } from "./fixtures/chat-capability";
import { directorySyncStatusContract } from "@brains/contracts";
import { studioAssetManifestSchema } from "../src/ui-assets";
import {
  createMockShell,
  createTempDataDir,
  type MockShell,
} from "@brains/plugins/test";
import { describe, expect, it, spyOn } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type { WebRouteDefinition } from "@brains/plugins";

import { z, type ZodType } from "@brains/utils/zod";
import { studioPlugin, type StudioPlugin } from "./studio-plugins";

interface SessionMatrix {
  admin: string;
  trusted: string;
  public: string;
  invited: string;
  suspended: string;
}

interface RouteRequest {
  routePath: string;
  method?: WebRouteDefinition["method"];
  request: (cookie?: string) => Request;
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

function request(
  path: string,
  options: {
    cookie?: string | undefined;
    method?: string;
    body?: unknown;
  } = {},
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

function uploadRequest(cookie?: string): Request {
  const form = new FormData();
  form.set(
    "file",
    new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "photo.png", {
      type: "image/png",
    }),
  );
  return new Request("https://yeehaa.io/studio/api/upload", {
    method: "POST",
    headers: cookie ? { Cookie: cookie, Origin: "https://yeehaa.io" } : {},
    body: form,
  });
}

function apiRouteRequests(): RouteRequest[] {
  return [
    {
      routePath: "/studio/api/push",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/push", {
          cookie,
          method: "POST",
          body: { action: "status", endpoint: null },
        }),
    },
    {
      routePath: "/studio/api/rooms",
      request: (cookie) => request("/studio/api/rooms", { cookie }),
    },
    {
      routePath: "/studio/api/room-messages",
      request: (cookie) => request("/studio/api/room-messages", { cookie }),
    },
    {
      routePath: "/studio/api/room-pickup",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-pickup", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/room-missed",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-missed", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/room-review",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-review", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/room-plan",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-plan", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/room-assignment",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-assignment", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/room-assignment-update",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-assignment-update", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/room-readers",
      request: (cookie) => request("/studio/api/room-readers", { cookie }),
    },
    {
      routePath: "/studio/api/room-news",
      request: (cookie) => request("/studio/api/room-news", { cookie }),
    },
    {
      routePath: "/studio/api/room-file",
      request: (cookie) => request("/studio/api/room-file", { cookie }),
    },
    {
      routePath: "/studio/api/room-files",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-files", { cookie, method: "POST", body: {} }),
    },
    {
      routePath: "/studio/api/rooms",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/rooms", { cookie, method: "POST", body: {} }),
    },
    {
      routePath: "/studio/api/room-invitation",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-invitation", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/room-people",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-people", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/room-leave",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-leave", { cookie, method: "POST", body: {} }),
    },
    {
      routePath: "/studio/api/room-withdraw",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-withdraw", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/room-doors",
      request: (cookie) => request("/studio/api/room-doors", { cookie }),
    },
    {
      routePath: "/studio/api/room-notes",
      request: (cookie) => request("/studio/api/room-notes", { cookie }),
    },
    {
      routePath: "/studio/api/room-doors",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-doors", { cookie, method: "POST", body: {} }),
    },
    {
      routePath: "/studio/api/room-activity",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-activity", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/room-seen",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-seen", { cookie, method: "POST", body: {} }),
    },
    {
      routePath: "/studio/api/room-messages",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/room-messages", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/comments",
      request: (cookie) => request("/studio/api/comments", { cookie }),
    },
    {
      routePath: "/studio/api/comment-news",
      request: (cookie) => request("/studio/api/comment-news", { cookie }),
    },
    {
      routePath: "/studio/api/comments",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/comments", { cookie, method: "POST", body: {} }),
    },
    {
      routePath: "/studio/api/changes",
      request: (cookie) => request("/studio/api/changes", { cookie }),
    },
    {
      routePath: "/studio/api/cleanup",
      request: (cookie) => request("/studio/api/cleanup", { cookie }),
    },
    {
      routePath: "/studio/api/cleanup",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/cleanup", { cookie, method: "POST", body: {} }),
    },
    {
      routePath: "/studio/api/shared-records",
      request: (cookie) => request("/studio/api/shared-records", { cookie }),
    },
    {
      routePath: "/studio/api/shared-search",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/shared-search", {
          cookie,
          method: "POST",
          body: { mode: "keyword", query: "forecast" },
        }),
    },
    {
      routePath: "/studio/api/shared-chat",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/shared-chat", {
          cookie,
          method: "POST",
          body: { action: "history" },
        }),
    },
    {
      routePath: "/studio/api/shared-file",
      request: (cookie) =>
        request("/studio/api/shared-file?grant=missing", { cookie }),
    },
    {
      routePath: "/studio/api/published-records",
      request: (cookie) =>
        request("/studio/api/published-records?type=missing", { cookie }),
    },
    {
      routePath: "/studio/api/published-file",
      request: (cookie) =>
        request("/studio/api/published-file?type=missing&id=x", { cookie }),
    },
    {
      routePath: "/studio/api/record-sharing",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/record-sharing", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/clear-from-brains",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/clear-from-brains", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/types",
      request: (cookie) => request("/studio/api/types", { cookie }),
    },
    {
      routePath: "/studio/api/palette",
      request: (cookie) => request("/studio/api/palette?q=", { cookie }),
    },
    {
      routePath: "/studio/api/related-entries",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/related-entries", {
          cookie,
          method: "POST",
          body: { query: "meeting" },
        }),
    },
    {
      routePath: "/studio/api/entry-link",
      request: (cookie) =>
        request("/studio/api/entry-link?address=@yeehaa.io/post/tea", {
          cookie,
        }),
    },
    {
      routePath: "/studio/api/workspace",
      request: (cookie) => request("/studio/api/workspace", { cookie }),
    },
    {
      routePath: "/studio/api/workspace",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/workspace", { cookie, method: "POST", body: {} }),
    },
    {
      routePath: "/studio/api/project-carrier",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/project-carrier", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/members",
      request: (cookie) => request("/studio/api/members", { cookie }),
    },
    {
      routePath: "/studio/api/home",
      request: (cookie) => request("/studio/api/home", { cookie }),
    },
    {
      routePath: "/studio/api/section",
      request: (cookie) => request("/studio/api/section?id=work", { cookie }),
    },
    {
      routePath: "/studio/api/form-trial",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/form-trial", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/form-file",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/form-file", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/schema",
      request: (cookie) => request("/studio/api/schema", { cookie }),
    },
    {
      routePath: "/studio/api/images",
      request: (cookie) => request("/studio/api/images?id=example", { cookie }),
    },
    {
      routePath: "/studio/api/image-details",
      request: (cookie) =>
        request("/studio/api/image-details?id=example", { cookie }),
    },
    {
      routePath: "/studio/api/image-library",
      request: (cookie) => request("/studio/api/image-library", { cookie }),
    },
    {
      routePath: "/studio/api/image-details",
      method: "PUT",
      request: (cookie) =>
        request("/studio/api/image-details", {
          cookie,
          method: "PUT",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/document",
      request: (cookie) =>
        request("/studio/api/document?id=example", { cookie }),
    },
    {
      routePath: "/studio/api/document-library",
      request: (cookie) => request("/studio/api/document-library", { cookie }),
    },
    {
      routePath: "/studio/api/document-details",
      request: (cookie) =>
        request("/studio/api/document-details?id=example", { cookie }),
    },
    {
      routePath: "/studio/api/document-details",
      method: "PUT",
      request: (cookie) =>
        request("/studio/api/document-details", {
          cookie,
          method: "PUT",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/destination",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/destination", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/groups/catalog",
      request: (cookie) => request("/studio/api/groups/catalog", { cookie }),
    },
    {
      routePath: "/studio/api/groups/members",
      request: (cookie) => request("/studio/api/groups/members", { cookie }),
    },
    {
      routePath: "/studio/api/groups/usage",
      request: (cookie) => request("/studio/api/groups/usage", { cookie }),
    },
    {
      routePath: "/studio/api/collection-members",
      request: (cookie) =>
        request("/studio/api/collection-members", { cookie }),
    },
    {
      routePath: "/studio/api/library-context",
      request: (cookie) => request("/studio/api/library-context", { cookie }),
    },
    {
      routePath: "/studio/api/library-context",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/library-context", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/hierarchy",
      request: (cookie) => request("/studio/api/hierarchy", { cookie }),
    },
    {
      routePath: "/studio/api/entities",
      request: (cookie) => request("/studio/api/entities", { cookie }),
    },
    {
      routePath: "/studio/api/entities",
      method: "PUT",
      request: (cookie) =>
        request("/studio/api/entities", { cookie, method: "PUT", body: {} }),
    },
    {
      routePath: "/studio/api/translations",
      method: "PUT",
      request: (cookie) =>
        request("/studio/api/translations", {
          cookie,
          method: "PUT",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/conflicts",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/conflicts", { cookie, method: "POST", body: {} }),
    },
    {
      routePath: "/studio/api/entities",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/entities", { cookie, method: "POST", body: {} }),
    },
    {
      routePath: "/studio/api/entities",
      method: "DELETE",
      request: (cookie) =>
        request("/studio/api/entities", { cookie, method: "DELETE" }),
    },
    {
      routePath: "/studio/api/upload",
      method: "POST",
      request: uploadRequest,
    },
    {
      routePath: "/studio/api/assist",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/assist", { cookie, method: "POST", body: {} }),
    },
    {
      routePath: "/studio/api/agents",
      request: (cookie) => request("/studio/api/agents", { cookie }),
    },
    {
      routePath: "/studio/api/ask-agent",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/ask-agent", {
          cookie,
          method: "POST",
          body: {},
        }),
    },
    {
      routePath: "/studio/api/refine",
      method: "POST",
      request: (cookie) =>
        request("/studio/api/refine", { cookie, method: "POST", body: {} }),
    },
    {
      routePath: "/studio/api/sync-status",
      request: (cookie) => request("/studio/api/sync-status", { cookie }),
    },
  ];
}

async function createSessionMatrix(shell: MockShell): Promise<SessionMatrix> {
  const authPlugin = authServicePlugin({
    storageDir: await createTempDataDir("brains-studio-permission-gate-"),
  });
  await authPlugin.register(shell);
  const service = authServiceOf(shell.getAuthRegistry());
  const admin = await service.createAuthSession();

  const trustedUser = await service.createUser({
    displayName: "Trusted editor",
    role: "trusted",
    status: "active",
  });
  const publicUser = await service.createUser({
    displayName: "Public reader",
    role: "public",
    status: "active",
  });
  const invitedUser = await service.createUser({
    displayName: "Invited editor",
    role: "trusted",
    status: "invited",
  });
  const suspendedUser = await service.createUser({
    displayName: "Suspended admin",
    role: "admin",
    status: "active",
  });

  const [trusted, publicSession, invited, suspended] = await Promise.all([
    service.createAuthSession(trustedUser.userId),
    service.createAuthSession(publicUser.userId),
    service.createAuthSession(invitedUser.userId),
    service.createAuthSession(suspendedUser.userId),
  ]);
  await service.suspendUser(suspendedUser.userId);

  return {
    admin: admin.cookie,
    trusted: trusted.cookie,
    public: publicSession.cookie,
    invited: invited.cookie,
    suspended: suspended.cookie,
  };
}

async function setup(): Promise<{
  shell: MockShell;
  plugin: StudioPlugin;
  sessions: SessionMatrix;
}> {
  const shell = createMockShell({ domain: "yeehaa.io" });
  const sessions = await createSessionMatrix(shell);
  const plugin = studioPlugin();
  await plugin.register(shell);
  return { shell, plugin, sessions };
}

describe("Studio active-session gate inversion", () => {
  it("discloses Chat to Trusted operators but not active Public sessions", async () => {
    const shell = createMockShell({ domain: "yeehaa.io" });
    const sessions = await createSessionMatrix(shell);
    enableChatCapability(shell);
    const plugin = studioPlugin();
    await plugin.register(shell);
    const route = findRoute(plugin, "/studio/api/types");

    const trustedResponse = await route.handler(
      request("/studio/api/types", { cookie: sessions.trusted }),
    );
    const workspaceListSchema = z.looseObject({
      workspaces: z.array(z.looseObject({ id: z.string() })),
    });
    const trustedPayload = workspaceListSchema.parse(
      await trustedResponse.json(),
    );
    const publicResponse = await route.handler(
      request("/studio/api/types", { cookie: sessions.public }),
    );
    const publicPayload = workspaceListSchema.parse(
      await publicResponse.json(),
    );

    expect(trustedResponse.status).toBe(200);
    expect(trustedPayload.workspaces.map(({ id }) => id)).toContain(
      "web-chat:chat",
    );
    expect(publicResponse.status).toBe(200);
    expect(publicPayload.workspaces.map(({ id }) => id)).not.toContain(
      "web-chat:chat",
    );
  });

  it("requires encrypted storage even for a Trusted reader with Chat", async () => {
    const { shell, plugin, sessions } = await setup();
    enableChatCapability(shell);
    const path = "/studio/api/shared-chat";
    const result = await findRoute(plugin, path, "POST").handler(
      request(path, {
        cookie: sessions.trusted,
        method: "POST",
        body: { action: "history" },
      }),
    );
    expect(result.status).toBe(404);
    const list = "/studio/api/shared-records";
    const response = await findRoute(plugin, list).handler(
      request(list, { cookie: sessions.trusted }),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain("canChat");
  });

  it("inventories every API route under its exact capability floor", async () => {
    const { plugin, sessions } = await setup();
    const apiRoutes = apiRouteRequests();

    expect(
      plugin
        .getWebRoutes()
        .filter((route) => route.path.startsWith("/studio/api/"))
        .map((route) => `${route.method ?? "GET"} ${route.path}`),
    ).toEqual(
      apiRoutes.map((route) => `${route.method ?? "GET"} ${route.routePath}`),
    );

    for (const routeCase of apiRoutes) {
      const route = findRoute(
        plugin,
        routeCase.routePath,
        routeCase.method ?? "GET",
      );
      const adminResponse = await route.handler(
        routeCase.request(sessions.admin),
      );
      expect(adminResponse.status).not.toBe(401);

      const trustedResponse = await route.handler(
        routeCase.request(sessions.trusted),
      );
      expect(trustedResponse.status).not.toBe(401);
      const adminOnly =
        routeCase.routePath === "/studio/api/sync-status" ||
        routeCase.routePath === "/studio/api/cleanup" ||
        routeCase.routePath === "/studio/api/room-invitation" ||
        routeCase.routePath === "/studio/api/room-doors" ||
        routeCase.routePath === "/studio/api/room-notes" ||
        routeCase.routePath === "/studio/api/record-sharing" ||
        routeCase.routePath === "/studio/api/clear-from-brains";
      if (adminOnly) {
        expect(trustedResponse.status).toBe(403);
        expect(await trustedResponse.json()).toEqual({
          error: "Admin Studio capability required",
        });
      }

      const publicResponse = await route.handler(
        routeCase.request(sessions.public),
      );
      if (routeCase.routePath === "/studio/api/types") {
        expect(publicResponse.status).toBe(200);
        expect(await publicResponse.json()).toEqual({
          mediaCounts: {},
          groupings: [],
          types: [],
          workspaces: [
            {
              id: "studio:account",
              pluginId: "studio",
              label: "Account",
              description:
                "Your sign-in, devices and apps, and how Studio looks.",
              rendererName: "StudioAccountWorkspace",
              priority: 0,
              permission: "public",
              entityTypes: [],
              section: "settings",
            },
            {
              id: "studio:shared",
              pluginId: "studio",
              label: "Shared with me",
              description: "What others gave you to read.",
              rendererName: "StudioSharedWithMe",
              priority: 1,
              permission: "public",
              entityTypes: [],
              section: "library",
            },
          ],
        });
      } else if (
        routeCase.routePath === "/studio/api/shared-records" ||
        routeCase.routePath === "/studio/api/shared-search"
      ) {
        expect(publicResponse.status).toBe(200);
        expect(await publicResponse.json()).toMatchObject({ records: [] });
      } else if (
        routeCase.routePath === "/studio/api/shared-file" ||
        routeCase.routePath === "/studio/api/published-records" ||
        routeCase.routePath === "/studio/api/published-file"
      ) {
        expect(publicResponse.status).toBe(404);
      } else if (routeCase.routePath === "/studio/api/workspace") {
        // Workspace discovery and execution pass the active-session perimeter;
        // the registry applies each workspace's own floor before providers.
        expect(publicResponse.status).toBe(400);
      } else {
        expect(publicResponse.status).toBe(403);
        expect(await publicResponse.json()).toEqual({
          error: adminOnly
            ? "Admin Studio capability required"
            : "Trusted Studio capability required",
        });
      }

      for (const cookie of [undefined, sessions.invited, sessions.suspended]) {
        const response = await route.handler(routeCase.request(cookie));
        expect(response.status).toBe(401);
        expect(await response.json()).toEqual({
          error: "Authentication required",
        });
      }
    }
  });

  it("keeps only static assets as an anonymous non-data exception", async () => {
    const { plugin } = await setup();

    const manifest = studioAssetManifestSchema.parse(
      await Bun.file(
        new URL("../dist/ui/studio-asset-manifest.json", import.meta.url),
      ).json(),
    );
    const asset = await findRoute(plugin, "/studio/assets").handler(
      request(`/studio/assets/${manifest.entrypoints.script}`),
    );
    expect(asset.status).toBe(200);
  });

  it("admits every active session to shell entries", async () => {
    const { plugin, sessions } = await setup();
    const shellRoutes = [
      { routePath: "/studio", requestPath: "/studio" },
      {
        routePath: "/studio/entities",
        requestPath: "/studio/entities/post/shared-draft",
      },
      {
        routePath: "/studio/groups",
        requestPath: "/studio/groups/clients?value=Acme",
      },
      {
        routePath: "/studio/workspaces",
        requestPath: "/studio/workspaces/publishing",
      },
    ];

    for (const shellRoute of shellRoutes) {
      const route = findRoute(plugin, shellRoute.routePath);
      const adminResponse = await route.handler(
        request(shellRoute.requestPath, { cookie: sessions.admin }),
      );
      expect(adminResponse.status).toBe(200);

      const trustedResponse = await route.handler(
        request(shellRoute.requestPath, { cookie: sessions.trusted }),
      );
      expect(trustedResponse.status).toBe(200);
      expect(trustedResponse.headers.get("cache-control")).toBe("no-store");

      const publicResponse = await route.handler(
        request(shellRoute.requestPath, { cookie: sessions.public }),
      );
      expect(publicResponse.status).toBe(200);
      expect(publicResponse.headers.get("cache-control")).toBe("no-store");

      for (const cookie of [undefined, sessions.invited, sessions.suspended]) {
        const response = await route.handler(
          request(shellRoute.requestPath, { cookie }),
        );
        expect(response.status).toBe(302);
        expect(response.headers.get("location")).toStartWith(
          "/login?return_to=",
        );
      }
    }
  });

  it("keeps Account and administration inside the single Studio shell", async () => {
    const { plugin, sessions } = await setup();
    const route = findRoute(plugin, "/studio");

    for (const cookie of [sessions.admin, sessions.trusted, sessions.public]) {
      const html = await (
        await route.handler(request("/studio", { cookie }))
      ).text();
      expect(html).toContain('data-studio-base-path="/studio"');
      expect(html).not.toContain('class="console-strip"');
      expect(html).not.toContain("data-console-surface=");
    }
  });

  it("denies Public editor requests before mutation or private capability code", async () => {
    const { shell, plugin, sessions } = await setup();
    let schemaLookups = 0;
    let workspaceAccessChecks = 0;
    let workspaceReads = 0;
    let workspaceActions = 0;
    let uploadPromotions = 0;
    let assistCalls = 0;

    const registry = shell.getEntityRegistry();
    const getSchema = registry.getEffectiveFrontmatterSchema.bind(registry);
    registry.getEffectiveFrontmatterSchema = (
      entityType,
    ): ReturnType<typeof getSchema> => {
      schemaLookups += 1;
      return getSchema(entityType);
    };

    const getEntitySpy = spyOn(shell.getEntityService(), "getEntity");

    registry.registerUploadSaveHandler({
      entityType: "image",
      mediaTypes: ["image/*"],
      handler: async () => {
        uploadPromotions += 1;
        return {
          success: true,
          data: { entityId: "image-1", status: "created" },
        };
      },
    });
    shell.generateObject = async <T>(
      _prompt: string,
      schema: ZodType<T>,
    ): Promise<{ object: T }> => {
      assistCalls += 1;
      return { object: schema.parse({ suggestion: "Never reached" }) };
    };
    shell.getStudioWorkspaceRegistry().register({
      id: "test-workspace",
      pluginId: "test-workspace",
      label: "Test workspace",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 1,
      accessHandler: () => {
        workspaceAccessChecks += 1;
        return true;
      },
      dataProvider: async () => {
        workspaceReads += 1;
        return {};
      },
      actionHandler: async () => {
        workspaceActions += 1;
        return {};
      },
    });

    const publicRequests: Array<[WebRouteDefinition, Request]> = [
      [
        findRoute(plugin, "/studio/api/entities", "POST"),
        request("/studio/api/entities", {
          cookie: sessions.public,
          method: "POST",
          body: { entityType: "post", frontmatter: { title: "Draft" } },
        }),
      ],
      [
        findRoute(plugin, "/studio/api/entities", "PUT"),
        request("/studio/api/entities", {
          cookie: sessions.public,
          method: "PUT",
          body: {
            entityType: "post",
            id: "shared-draft",
            frontmatter: { title: "Draft" },
          },
        }),
      ],
      [
        findRoute(plugin, "/studio/api/entities", "DELETE"),
        request("/studio/api/entities?type=post&id=shared-draft", {
          cookie: sessions.public,
          method: "DELETE",
        }),
      ],
      [
        findRoute(plugin, "/studio/api/assist", "POST"),
        request("/studio/api/assist", {
          cookie: sessions.public,
          method: "POST",
          body: {
            entityType: "post",
            instruction: "Tighten",
            selection: "Draft body",
            body: "Draft body",
            frontmatter: { title: "Draft" },
          },
        }),
      ],
      [
        findRoute(plugin, "/studio/api/upload", "POST"),
        uploadRequest(sessions.public),
      ],
      [
        findRoute(plugin, "/studio/api/workspace"),
        request("/studio/api/workspace?id=test-workspace", {
          cookie: sessions.public,
        }),
      ],
      [
        findRoute(plugin, "/studio/api/workspace", "POST"),
        request("/studio/api/workspace", {
          cookie: sessions.public,
          method: "POST",
          body: { id: "test-workspace", action: { type: "run" } },
        }),
      ],
    ];

    for (const [route, publicRequest] of publicRequests) {
      const response = await route.handler(publicRequest);
      expect(response.status).toBe(
        route.path === "/studio/api/workspace" ? 404 : 403,
      );
    }
    expect(getEntitySpy).not.toHaveBeenCalled();
    expect({
      schemaLookups,
      workspaceAccessChecks,
      workspaceReads,
      workspaceActions,
      uploadPromotions,
      assistCalls,
    }).toEqual({
      schemaLookups: 0,
      workspaceAccessChecks: 0,
      workspaceReads: 0,
      workspaceActions: 0,
      uploadPromotions: 0,
      assistCalls: 0,
    });
  });

  it("keeps repository sync metadata Admin-only after gate inversion", async () => {
    const { shell, plugin, sessions } = await setup();
    let syncReads = 0;
    shell
      .getMessageBus()
      .subscribe(directorySyncStatusContract.name, async () => {
        syncReads += 1;
        return { success: true, data: {} };
      });

    for (const cookie of [sessions.public, sessions.trusted]) {
      const response = await findRoute(
        plugin,
        "/studio/api/sync-status",
      ).handler(request("/studio/api/sync-status", { cookie }));

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: "Admin Studio capability required",
      });
    }
    expect(syncReads).toBe(0);
  });

  it("requires a same-origin request on every API write and on no read", async () => {
    const { plugin, sessions } = await setup();
    const verdicts: string[] = [];
    for (const routeCase of apiRouteRequests()) {
      const method = routeCase.method ?? "GET";
      const route = findRoute(plugin, routeCase.routePath, method);
      const crossOrigin = routeCase.request(sessions.admin);
      crossOrigin.headers.set("Origin", "https://evil.example.com");
      const response = await route.handler(crossOrigin);
      const refused =
        response.status === 403 &&
        (await response.json().catch(() => null))?.error ===
          "Same-origin request required";
      verdicts.push(`${method} ${routeCase.routePath} ${refused}`);
    }
    expect(verdicts).toEqual(
      apiRouteRequests().map(
        (routeCase) =>
          `${routeCase.method ?? "GET"} ${routeCase.routePath} ${(routeCase.method ?? "GET") !== "GET"}`,
      ),
    );
  });

  it("rejects cross-origin requests on every cookie-authenticated mutation", async () => {
    const { plugin, sessions } = await setup();
    const mutationRequests: Array<[WebRouteDefinition, Request]> = [
      [
        findRoute(plugin, "/studio/api/workspace", "POST"),
        request("/studio/api/workspace", {
          cookie: sessions.admin,
          method: "POST",
          body: {},
        }),
      ],
      [
        findRoute(plugin, "/studio/api/entities", "PUT"),
        request("/studio/api/entities", {
          cookie: sessions.admin,
          method: "PUT",
          body: {},
        }),
      ],
      [
        findRoute(plugin, "/studio/api/entities", "POST"),
        request("/studio/api/entities", {
          cookie: sessions.admin,
          method: "POST",
          body: {},
        }),
      ],
      [
        findRoute(plugin, "/studio/api/entities", "DELETE"),
        request("/studio/api/entities?type=post&id=draft", {
          cookie: sessions.admin,
          method: "DELETE",
          body: { confirmed: true },
        }),
      ],
      [
        findRoute(plugin, "/studio/api/upload", "POST"),
        uploadRequest(sessions.admin),
      ],
      [
        findRoute(plugin, "/studio/api/assist", "POST"),
        request("/studio/api/assist", {
          cookie: sessions.admin,
          method: "POST",
          body: {},
        }),
      ],
      [
        findRoute(plugin, "/studio/api/ask-agent", "POST"),
        request("/studio/api/ask-agent", {
          cookie: sessions.admin,
          method: "POST",
          body: {},
        }),
      ],
    ];

    for (const [route, crossOriginRequest] of mutationRequests) {
      crossOriginRequest.headers.set("Origin", "https://evil.example.com");
      const response = await route.handler(crossOriginRequest);
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: "Same-origin request required",
      });
    }
  });
});
