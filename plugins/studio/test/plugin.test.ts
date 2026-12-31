import { describe, expect, it, spyOn } from "bun:test";
import {
  createMockShell,
  createTempDataDir,
  type MockShell,
} from "@brains/plugins/test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type { WebRouteDefinition } from "@brains/plugins";

import { studioPlugin } from "./studio-plugins";

function createStudioTestShell(): MockShell {
  return createMockShell({ domain: "yeehaa.io" });
}

function findRoute(
  routes: WebRouteDefinition[],
  path: string,
  method: WebRouteDefinition["method"] = "GET",
): WebRouteDefinition {
  const route = routes.find((candidate) => {
    return candidate.path === path && (candidate.method ?? "GET") === method;
  });
  if (!route) throw new Error(`Missing Studio route: ${path}`);
  return route;
}

describe("studio plugin", () => {
  it("uses the canonical Studio identity and leaves the retired surface paths free", async () => {
    const shell = createStudioTestShell();
    const plugin = studioPlugin();

    await plugin.register(shell);

    const paths = plugin.getWebRoutes().map((route) => route.path);
    expect(paths).toContain("/chat");
    expect(paths).toContain("/studio");
    expect(paths).toContain("/studio/api/entities");
    for (const retired of ["/cms", "/account", "/admin"]) {
      expect(
        plugin
          .getWebRoutes()
          .some(
            (route) =>
              route.path === retired || route.path.startsWith(`${retired}/`),
          ),
      ).toBe(false);
    }

    expect(shell.listEndpoints()).toContainEqual(
      expect.objectContaining({
        label: "Studio",
        pluginId: "studio",
        url: "/studio",
      }),
    );
  });

  it("registers exactly the editor routes", async () => {
    const shell = createStudioTestShell();
    const plugin = studioPlugin();

    await plugin.register(shell);

    const routes = plugin.getWebRoutes();
    expect(
      routes.map(
        (route) =>
          `${route.method ?? "GET"} ${route.path} ${route.match ?? "exact"}`,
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
  });

  it.each(["/studio", "/tools/authoring"])(
    "serves public install metadata at %s without Chat",
    async (base) => {
      const shell = createStudioTestShell();
      const plugin = studioPlugin({ routePath: `${base}/` });
      await plugin.register(shell);
      const routes = plugin.getWebRoutes();
      const get = async (path: string): Promise<Response> => {
        const request = new Request(`https://yeehaa.io${path}`);
        const route = findRoute(routes, new URL(request.url).pathname);
        expect(route.public).toBe(true);
        return route.handler(request);
      };
      const response = await get(`${base}/app.webmanifest`);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain(
        "application/manifest+json",
      );
      expect(response.headers.get("cache-control")).toContain("no-cache");
      const name = shell.getProfile().name.trim() || "Brain";
      expect(await response.json()).toEqual({
        id: base,
        start_url: base,
        scope: "/",
        display: "standalone",
        name: `${name} Studio`,
        short_name: name,
        theme_color: "#f5f3eb",
        background_color: "#f5f3eb",
        shortcuts: [{ name: "Home", url: base }],
        icons: [
          {
            src: expect.stringContaining(`${base}/icons/favicon.svg?v=`),
            sizes: "any",
            type: "image/svg+xml",
          },
          ...[192, 512].map((size) => ({
            src: expect.stringContaining(`${base}/icons/icon-${size}.png?v=`),
            sizes: `${size}x${size}`,
            type: "image/png",
          })),
        ],
      });
      const svg = await get(`${base}/icons/favicon.svg`);
      expect(svg.headers.get("content-type")).toContain("image/svg+xml");
      expect(svg.headers.get("cache-control")).toContain("immutable");
      for (const size of [180, 192, 512]) {
        const icon = await get(
          `${base}/icons/${size === 180 ? "apple-touch-icon" : `icon-${size}`}.png`,
        );
        expect(icon.status).toBe(200);
        expect(icon.headers.get("content-type")).toBe("image/png");
        expect(icon.headers.get("cache-control")).toContain("immutable");
        expect(
          await new Bun.Image(await icon.arrayBuffer()).metadata(),
        ).toMatchObject({ width: size, height: size, format: "png" });
      }
    },
  );

  it("always gates the Studio and canonical Chat shells on an auth session", async () => {
    const shell = createStudioTestShell();
    const plugin = studioPlugin();

    await plugin.register(shell);

    const studioResponse = await findRoute(
      plugin.getWebRoutes(),
      "/studio",
    ).handler(new Request("https://yeehaa.io/studio"));
    const chatResponse = await findRoute(
      plugin.getWebRoutes(),
      "/chat",
    ).handler(new Request("https://yeehaa.io/chat?session=thread-1"));

    expect(studioResponse.status).toBe(302);
    expect(studioResponse.headers.get("location")).toBe(
      "/login?return_to=%2Fstudio",
    );
    expect(chatResponse.status).toBe(302);
    expect(chatResponse.headers.get("location")).toBe(
      "/login?return_to=%2Fchat%3Fsession%3Dthread-1",
    );
  });

  it("grants Studio access to an active Trusted session", async () => {
    const shell = createStudioTestShell();
    const authPlugin = authServicePlugin({
      storageDir: await createTempDataDir("brains-studio-auth-"),
    });
    await authPlugin.register(shell);
    const trusted = await authServiceOf(shell.getAuthRegistry()).createUser({
      displayName: "Trusted editor",
      role: "trusted",
    });
    const session = await authServiceOf(
      shell.getAuthRegistry(),
    ).createAuthSession(trusted.userId);
    const plugin = studioPlugin();
    await plugin.register(shell);

    const request = new Request("https://yeehaa.io/studio", {
      headers: { Cookie: session.cookie },
    });
    const [shellResponse, apiResponse] = await Promise.all([
      findRoute(plugin.getWebRoutes(), "/studio").handler(request),
      findRoute(plugin.getWebRoutes(), "/studio/api/types").handler(request),
    ]);

    expect(shellResponse.status).toBe(200);
    expect(apiResponse.status).toBe(200);
    for (const response of [shellResponse, apiResponse]) {
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
  });

  it.each(["expired", "revoked"])(
    "rejects a session that has been %s on the next API call and launch",
    async (state) => {
      const shell = createStudioTestShell();
      const authPlugin = authServicePlugin({
        storageDir: await createTempDataDir("brains-studio-auth-"),
        issuer: "https://yeehaa.io",
      });
      await authPlugin.register(shell);
      const auth = authServiceOf(shell.getAuthRegistry());
      const session = await auth.createAuthSession();
      const plugin = studioPlugin();
      await plugin.register(shell);
      const get = async (path: string): Promise<Response> =>
        findRoute(plugin.getWebRoutes(), path).handler(
          new Request(`https://yeehaa.io${path}`, {
            headers: { Cookie: session.cookie },
          }),
        );
      expect((await get("/studio")).status).toBe(200);
      if (state === "revoked") {
        const logout = await auth.handleRequest(
          new Request("https://yeehaa.io/logout?return_to=%2Fstudio", {
            method: "POST",
            headers: { Origin: "https://yeehaa.io", Cookie: session.cookie },
          }),
        );
        expect(logout.headers.get("Location")).toBe("/studio");
      }
      const clock =
        state === "expired"
          ? spyOn(Date, "now").mockReturnValue((session.expiresAt + 1) * 1000)
          : undefined;
      try {
        const api = await get("/studio/api/types");
        expect(api.status).toBe(401);
        expect(api.headers.get("cache-control")).toBe("no-store");
        const launch = await get("/studio");
        expect(launch.headers.get("location")).toBe(
          "/login?return_to=%2Fstudio",
        );
        expect(launch.headers.get("cache-control")).toBe("no-store");
      } finally {
        clock?.mockRestore();
      }
    },
  );

  it("preserves a deep Studio path through authentication", async () => {
    const shell = createStudioTestShell();
    const plugin = studioPlugin();

    await plugin.register(shell);

    const route = findRoute(plugin.getWebRoutes(), "/studio/entities");
    expect(route.match).toBe("prefix");
    const response = await route.handler(
      new Request(
        "https://yeehaa.io/studio/entities/note/journal%2Fday-one?view=edit",
      ),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "/login?return_to=%2Fstudio%2Fentities%2Fnote%2Fjournal%252Fday-one%3Fview%3Dedit",
    );
  });

  it("mounts at a retired surface path like any other", async () => {
    const shell = createStudioTestShell();
    const plugin = studioPlugin({ routePath: "/admin" });

    await plugin.register(shell);

    const paths = plugin.getWebRoutes().map((route) => route.path);
    expect(paths).toContain("/admin");
    expect(paths).toContain("/admin/api/entities");
  });

  it("respects a custom route path", async () => {
    const shell = createStudioTestShell();
    const plugin = studioPlugin({ routePath: "/authoring" });

    await plugin.register(shell);

    const paths = plugin.getWebRoutes().map((route) => route.path);
    expect(paths).toContain("/authoring");
    expect(paths).toContain("/authoring/api/entities");
  });

  it("advertises the Studio endpoint so the dashboard can link to it", async () => {
    const shell = createStudioTestShell();
    const plugin = studioPlugin();

    await plugin.register(shell);

    const endpoints = shell.listEndpoints();
    const studio = endpoints.find((e) => e.label === "Studio");
    expect(studio).toBeDefined();
    expect(studio?.url).toBe("/studio");
    expect(studio?.pluginId).toBe("studio");
    expect(studio).toMatchObject({
      visibility: "public",
      requiresActiveSession: true,
    });
    expect(
      shell
        .listInteractions()
        .find((interaction) => interaction.id === "studio"),
    ).toMatchObject({
      visibility: "public",
      requiresActiveSession: true,
    });
  });
});
