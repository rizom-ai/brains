import { describe, expect, it } from "bun:test";
import {
  PluginManager,
  type ApiRouteDefinition,
  type Plugin,
  type PluginCapabilities,
  type WebRouteDefinition,
} from "@brains/plugins";
import { createSilentLogger } from "@brains/test-utils";
import { DaemonRegistry } from "../src/daemon-registry";
import {
  collectHttpRouteContributors,
  HttpRouteRegistry,
  type HttpRouteContributor,
} from "../src/http-route-registry";

function webRoute(
  path: string,
  options: Partial<Omit<WebRouteDefinition, "path" | "handler">> = {},
): WebRouteDefinition {
  return {
    path,
    handler: () => new Response("ok"),
    ...options,
  };
}

function contributor(
  pluginId: string,
  options: Omit<HttpRouteContributor, "pluginId"> = {
    apiRoutes: [],
    webRoutes: [],
  },
): HttpRouteContributor {
  return { pluginId, ...options };
}

describe("HttpRouteRegistry", () => {
  it("preserves preview reachability separately from public admission", () => {
    const registry = HttpRouteRegistry.createFresh();
    const routes = registry.finalize([
      contributor("guest", {
        webRoutes: [webRoute("/ask", { preview: true })],
        apiRoutes: [],
      }),
    ]);
    expect(routes[0]).toMatchObject({
      preview: true,
      sharedHostAdmission: "deny",
    });
  });

  it("normalizes getter declarations into one immutable snapshot", () => {
    const registry = HttpRouteRegistry.createFresh();

    const snapshot = registry.finalize([
      contributor("example", {
        webRoutes: [webRoute("/example")],
        apiRoutes: [
          {
            path: "/run",
            method: "POST",
            tool: "run",
            public: true,
          },
        ],
      }),
    ]);

    expect(snapshot).toEqual([
      {
        kind: "handler",
        ownerPluginId: "example",
        fullPath: "/example",
        method: "GET",
        match: "exact",
        sharedHostAdmission: "deny",
        handler: expect.any(Function),
      },
      {
        kind: "tool",
        ownerPluginId: "example",
        fullPath: "/api/example/run",
        method: "POST",
        match: "exact",
        sharedHostAdmission: "admit",
        definition: {
          path: "/run",
          method: "POST",
          tool: "run",
          public: true,
        },
      },
    ]);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot[0])).toBe(true);
  });

  it("takes a route that claims paths per request, never a reserved one", () => {
    const registry = HttpRouteRegistry.createFresh();
    const claimed = new Set(["/brand-test", "/health", "/images/x.png"]);
    const [route] = registry.finalize([
      contributor("quiz", {
        webRoutes: [
          webRoute("/quiz", {
            match: "claim",
            claims: (path) => claimed.has(path),
            public: true,
          }),
        ],
        apiRoutes: [],
      }),
    ]);
    if (route?.kind !== "handler" || !route.claims)
      throw new Error("Missing claim route");
    expect(route.match).toBe("claim");
    expect(route.claims("/brand-test")).toBe(true);
    expect(route.claims("/other")).toBe(false);
    expect(route.claims("/health")).toBe(false);
    expect(route.claims("/images/x.png")).toBe(false);
  });

  it("refuses a claim route without its claims, and claims on another match", () => {
    expect(() =>
      HttpRouteRegistry.createFresh().finalize([
        contributor("quiz", {
          webRoutes: [webRoute("/quiz", { match: "claim" })],
          apiRoutes: [],
        }),
      ]),
    ).toThrow('Invalid HTTP route match "claim" declared by plugin "quiz"');
    expect(() =>
      HttpRouteRegistry.createFresh().finalize([
        contributor("quiz", {
          webRoutes: [webRoute("/quiz", { claims: () => true })],
          apiRoutes: [],
        }),
      ]),
    ).toThrow('Invalid HTTP route match "exact" declared by plugin "quiz"');
  });

  it("rejects duplicate method/path keys across handler and tool routes", () => {
    const registry = HttpRouteRegistry.createFresh();

    expect(() =>
      registry.finalize([
        contributor("first", {
          webRoutes: [
            webRoute("/api/second/run", {
              method: "POST",
              match: "prefix",
              public: true,
            }),
          ],
          apiRoutes: [],
        }),
        contributor("second", {
          webRoutes: [],
          apiRoutes: [
            {
              path: "/run",
              method: "POST",
              tool: "run",
              public: true,
            },
          ],
        }),
      ]),
    ).toThrow(
      'HTTP route conflict for POST /api/second/run between plugins "first" and "second"; give one declaration a different method or path',
    );
  });

  it("applies reserved namespaces to mounted API paths, not suffixes", () => {
    const registry = HttpRouteRegistry.createFresh();

    expect(() =>
      registry.finalize([
        contributor("example", {
          webRoutes: [],
          apiRoutes: [
            {
              path: "/health",
              method: "GET",
              tool: "health",
              public: true,
            },
          ],
        }),
      ]),
    ).not.toThrow();
    expect(registry.getSnapshot()[0]?.fullPath).toBe("/api/example/health");
  });

  it("allows one path to use different methods", () => {
    const registry = HttpRouteRegistry.createFresh();

    expect(() =>
      registry.finalize([
        contributor("example", {
          webRoutes: [
            webRoute("/example", { method: "GET", public: true }),
            webRoute("/example", { method: "POST", public: true }),
          ],
          apiRoutes: [],
        }),
      ]),
    ).not.toThrow();
  });

  it("rejects invalid runtime methods and match modes", () => {
    const invalidMethod = webRoute("/invalid-method", { public: true });
    Reflect.set(invalidMethod, "method", "PATCH");
    expect(() =>
      HttpRouteRegistry.createFresh().finalize([
        contributor("example", {
          webRoutes: [invalidMethod],
          apiRoutes: [],
        }),
      ]),
    ).toThrow('Invalid HTTP route method "PATCH" declared by plugin "example"');

    const invalidMatch = webRoute("/invalid-match", { public: true });
    Reflect.set(invalidMatch, "match", "wildcard");
    expect(() =>
      HttpRouteRegistry.createFresh().finalize([
        contributor("example", {
          webRoutes: [invalidMatch],
          apiRoutes: [],
        }),
      ]),
    ).toThrow(
      'Invalid HTTP route match "wildcard" declared by plugin "example"',
    );
  });

  it("accepts HEAD and the WebDAV methods on web routes only", () => {
    const methods = [
      "HEAD",
      "PROPFIND",
      "PROPPATCH",
      "MKCOL",
      "COPY",
      "MOVE",
      "LOCK",
      "UNLOCK",
    ] as const;

    const routes = HttpRouteRegistry.createFresh().finalize([
      contributor("webdav", {
        webRoutes: methods.map((method) =>
          webRoute("/dav", { method, match: "prefix", public: true }),
        ),
        apiRoutes: [],
      }),
    ]);
    expect(routes.map((route) => route.method)).toEqual([...methods]);

    methods.forEach((method) => {
      const toolRoute: ApiRouteDefinition = {
        path: "/run",
        method: "POST",
        tool: "run",
        public: true,
      };
      Reflect.set(toolRoute, "method", method);
      expect(() =>
        HttpRouteRegistry.createFresh().finalize([
          contributor("example", { webRoutes: [], apiRoutes: [toolRoute] }),
        ]),
      ).toThrow(
        `Invalid HTTP route method "${method}" declared by plugin "example"`,
      );
    });
  });

  it("rejects OPTIONS for tool-backed routes", () => {
    const invalidMethod: ApiRouteDefinition = {
      path: "/run",
      method: "POST",
      tool: "run",
      public: true,
    };
    Reflect.set(invalidMethod, "method", "OPTIONS");

    expect(() =>
      HttpRouteRegistry.createFresh().finalize([
        contributor("example", {
          webRoutes: [],
          apiRoutes: [invalidMethod],
        }),
      ]),
    ).toThrow(
      'Invalid HTTP route method "OPTIONS" declared by plugin "example"',
    );
  });

  it("rejects an invalid runtime tool name", () => {
    const invalidTool: ApiRouteDefinition = {
      path: "/run",
      method: "POST",
      tool: "run",
      public: true,
    };
    Reflect.set(invalidTool, "tool", "");

    expect(() =>
      HttpRouteRegistry.createFresh().finalize([
        contributor("example", {
          webRoutes: [],
          apiRoutes: [invalidTool],
        }),
      ]),
    ).toThrow(
      'Invalid HTTP route tool for "/api/example/run" declared by plugin "example"',
    );
  });

  it("rejects a missing runtime handler", () => {
    const missingHandler = webRoute("/missing-handler", { public: true });
    Reflect.deleteProperty(missingHandler, "handler");

    expect(() =>
      HttpRouteRegistry.createFresh().finalize([
        contributor("example", {
          webRoutes: [missingHandler],
          apiRoutes: [],
        }),
      ]),
    ).toThrow(
      'Invalid HTTP route handler for "/missing-handler" declared by plugin "example"',
    );
  });

  for (const path of [
    "relative",
    "//authority",
    "/with?query=true",
    "/with#fragment",
    "/with space",
    "/one/../two",
    "/trailing/",
    "/encoded%20segment",
    "/double//slash",
    "/health",
    "/health/ready",
    "/images/file.png",
    "/.site-build-manifest.json",
  ]) {
    it(`rejects malformed or reserved path ${path}`, () => {
      const registry = HttpRouteRegistry.createFresh();
      expect(() =>
        registry.finalize([
          contributor("example", {
            webRoutes: [webRoute(path, { public: true })],
            apiRoutes: [],
          }),
        ]),
      ).toThrow(
        `Invalid HTTP route path "${path}" declared by plugin "example"`,
      );
    });
  }

  it("collects each plugin getter once at the composition boundary", () => {
    const logger = createSilentLogger("http-route-registry-test");
    const manager = PluginManager.createFresh(
      logger,
      DaemonRegistry.createFresh(logger),
    );
    let webReads = 0;
    let apiReads = 0;
    const plugin: Plugin = {
      id: "example",
      packageName: "@test/example",
      type: "service",
      version: "1.0.0",
      register: async (): Promise<PluginCapabilities> => ({
        tools: [],
        resources: [],
      }),
      getWebRoutes: (): WebRouteDefinition[] => {
        webReads += 1;
        return [webRoute("/example", { public: true })];
      },
      getApiRoutes: (): ApiRouteDefinition[] => {
        apiReads += 1;
        return [];
      },
    };
    manager.registerPlugin(plugin);

    const registry = HttpRouteRegistry.createFresh();
    registry.finalize(collectHttpRouteContributors(manager));
    registry.getSnapshot();
    registry.getManifest();

    expect(webReads).toBe(1);
    expect(apiReads).toBe(1);
  });

  it("carries a route's own body allowance, and refuses one that is no size", () => {
    const finalized = (maxBodyBytes: number): unknown =>
      HttpRouteRegistry.createFresh().finalize([
        contributor("example", {
          webRoutes: [webRoute("/upload", { method: "POST", maxBodyBytes })],
          apiRoutes: [],
        }),
      ]);
    expect(finalized(5000)).toMatchObject([{ maxBodyBytes: 5000 }]);
    for (const size of [0, -1, 1.5, Infinity])
      expect(() => finalized(size)).toThrow("body allowance");
  });

  it("exposes a handler-free diagnostic manifest", () => {
    const registry = HttpRouteRegistry.createFresh();
    registry.finalize([
      contributor("example", {
        webRoutes: [webRoute("/example", { public: true })],
        apiRoutes: [],
      }),
    ]);

    expect(registry.getManifest()).toEqual([
      {
        ownerPluginId: "example",
        kind: "handler",
        method: "GET",
        fullPath: "/example",
        match: "exact",
        sharedHostAdmission: "admit",
      },
    ]);
    expect(Object.isFrozen(registry.getManifest())).toBe(true);
  });

  it("can only finalize once", () => {
    const registry = HttpRouteRegistry.createFresh();
    registry.finalize([]);

    expect(() => registry.finalize([])).toThrow(
      "HTTP route registry has already been finalized",
    );
  });
});
