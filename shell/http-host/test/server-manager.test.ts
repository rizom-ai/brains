import { describe, it, expect, afterEach, mock, spyOn } from "bun:test";
import { mkdirSync, writeFileSync, rmSync, existsSync, mkdtempSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import {
  createMockLogger,
  createSilentLogger,
  waitUntil,
} from "@brains/test-utils";
import { connect } from "node:net";
import type {
  ApiRouteDefinition,
  RuntimeReadiness,
  WebRouteHandler,
  WebRouteMatch,
  WebRouteMethod,
} from "@brains/plugins";
import type {
  RegisteredHttpRoute,
  SharedHostAdmission,
} from "@brains/plugins/internal/http-routes";
import { SitePageResponse } from "@brains/plugins";
import {
  ServerManager,
  type ServerManagerOptions,
  WEBSERVER_IDLE_TIMEOUT_SECONDS,
  isPathContained,
  type RunningServer,
  type ServeFn,
} from "../src/server-manager";

describe("ServerManager (in-process)", () => {
  let testDir: string;
  let manager: ServerManager | null = null;

  function handlerRoute(
    ownerPluginId: string,
    fullPath: string,
    handler: WebRouteHandler,
    options: {
      method?: WebRouteMethod;
      match?: WebRouteMatch;
      admission?: SharedHostAdmission;
      preview?: boolean;
      maxBodyBytes?: number;
      claims?: (path: string) => boolean;
    } = {},
  ): RegisteredHttpRoute {
    return {
      kind: "handler",
      ownerPluginId,
      fullPath,
      method: options.method ?? "GET",
      match: options.match ?? "exact",
      sharedHostAdmission: options.admission ?? "admit",
      handler,
      ...(options.preview ? { preview: true } : {}),
      ...(options.maxBodyBytes ? { maxBodyBytes: options.maxBodyBytes } : {}),
      ...(options.claims ? { claims: options.claims } : {}),
    };
  }

  function toolRoute(
    ownerPluginId: string,
    fullPath: string,
    definition: ApiRouteDefinition,
    admission: SharedHostAdmission = "admit",
  ): RegisteredHttpRoute {
    return {
      kind: "tool",
      ownerPluginId,
      fullPath,
      method: definition.method,
      match: "exact",
      sharedHostAdmission: admission,
      definition,
    };
  }

  afterEach(async () => {
    if (manager) {
      await manager.stop();
      manager = null;
    }
    if (testDir && existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });

  function testResourceSignals(): RuntimeReadiness["resources"] {
    return {
      memory: { rssBytes: 1, heapUsedBytes: 1, heapTotalBytes: 1 },
      fileDescriptors: 1,
      processes: { total: 1, zombies: 0 },
      queue: {
        totals: { pending: 0, processing: 0, completed: 0, failed: 0 },
        byType: [],
        oldestPendingAgeMs: null,
        duePending: 0,
        oldestDuePendingAgeMs: null,
        latestClaimAgeMs: null,
        oldestProcessingAgeMs: null,
        staleLeaseCount: 0,
        unclaimablePending: 0,
        workerSessions: {
          total: 1,
          active: 1,
          stale: 0,
          latestHeartbeatAgeMs: 1,
        },
      },
      projection: {
        initialized: true,
        trackedRoots: 0,
        openCircuits: [],
      },
      worker: {
        total: 1,
        active: 1,
        stale: 0,
        latestHeartbeatAgeMs: 1,
      },
    };
  }

  function setup(options?: {
    preview?: boolean;
    previewRequiresLogin?: boolean;
    authorizePreview?: ServerManagerOptions["authorizePreview"];
    getRoutes?: ServerManagerOptions["getRoutes"];
    getOperationalInfo?: ServerManagerOptions["getOperationalInfo"];
    getReadinessData?: () => Promise<RuntimeReadiness>;
    isOperator?: ServerManagerOptions["isOperator"];
    edgeCacheSeconds?: number;
    logger?: ServerManagerOptions["logger"];
  }): ServerManager {
    testDir = mkdtempSync(join(tmpdir(), "webserver-test-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });
    writeFileSync(join(prodDir, "index.html"), "<h1>Hello</h1>");

    const opts: ConstructorParameters<typeof ServerManager>[0] = {
      logger: options?.logger ?? createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0, // random port
      ...(options?.getRoutes ? { getRoutes: options.getRoutes } : {}),
      ...(options?.getOperationalInfo && {
        getOperationalInfo: options.getOperationalInfo,
      }),
      ...(options?.getReadinessData && {
        getReadinessData: options.getReadinessData,
      }),
      ...(options?.isOperator && { isOperator: options.isOperator }),
      ...(options?.edgeCacheSeconds && {
        edgeCacheSeconds: options.edgeCacheSeconds,
      }),
    };

    if (options?.preview) {
      const previewDir = join(testDir, "dist", "preview");
      mkdirSync(previewDir, { recursive: true });
      writeFileSync(join(previewDir, "index.html"), "<h1>Preview</h1>");
      opts.previewDistDir = previewDir;
      if (options.previewRequiresLogin !== undefined)
        opts.previewRequiresLogin = options.previewRequiresLogin;
      if (options.authorizePreview)
        opts.authorizePreview = options.authorizePreview;
    }

    manager = new ServerManager(opts);
    return manager;
  }

  describe("the size of a request's body", () => {
    const MB = 1024 * 1024;

    /** A body sent in pieces, with no length named ahead, and how much of it
     * was asked for. */
    function pieces(size: number): {
      body: ReadableStream<Uint8Array>;
      pulled: () => number;
    } {
      let sent = 0;
      return {
        pulled: () => sent,
        body: new ReadableStream<Uint8Array>({
          pull(controller): void {
            if (sent >= size) return controller.close();
            sent += 64 * 1024;
            controller.enqueue(new Uint8Array(64 * 1024).fill(97));
          },
        }),
      };
    }

    async function serving(): Promise<{
      url: string;
      read: number[];
      ran: unknown[];
    }> {
      const read: number[] = [];
      const ran: unknown[] = [];
      testDir = mkdtempSync(join(tmpdir(), "body-cap-"));
      const takes: WebRouteHandler = async (request) => {
        try {
          const { byteLength } = await request.arrayBuffer();
          read.push(byteLength);
          return Response.json({ byteLength });
        } catch {
          return new Response("Unreadable", { status: 400 });
        }
      };
      manager = new ServerManager({
        logger: createSilentLogger("test"),
        productionDistDir: testDir,
        sharedImagesDir: testDir,
        productionPort: 0,
        getRoutes: (): RegisteredHttpRoute[] => [
          handlerRoute("test", "/small", takes, { method: "POST" }),
          handlerRoute("test", "/upload", takes, {
            method: "POST",
            maxBodyBytes: 3 * MB,
          }),
          toolRoute("test", "/api/test/run", {
            path: "/run",
            method: "POST",
            tool: "run",
            public: true,
          }),
        ],
        executeTool: async (_route, args): Promise<unknown> => {
          ran.push(args);
          return { success: true, data: { success: true, data: {} } };
        },
      });
      await manager.start();
      return {
        url: manager.getStatus().productionUrl ?? "",
        read,
        ran,
      };
    }

    const post = (
      url: string,
      body: BodyInit,
      type = "application/octet-stream",
    ): Promise<Response> =>
      fetch(url, {
        method: "POST",
        body,
        headers: { "content-type": type },
      });

    it("is refused over 1 MB, before the route runs", async () => {
      const { url, read } = await serving();
      const kept = await post(`${url}/small`, new Uint8Array(MB));
      expect(await kept.json()).toEqual({ byteLength: MB });
      const refused = await post(`${url}/small`, new Uint8Array(MB + 1));
      expect(refused.status).toBe(413);
      expect(read).toEqual([MB]);
    });

    it("closes the connection of a refused request, not waiting for the rest", async () => {
      const { url } = await serving();
      const received = await new Promise<string>((resolve, reject) => {
        const chunks: string[] = [];
        const socket = connect(Number(new URL(url).port), "127.0.0.1");
        socket.setTimeout(2000, () => {
          socket.destroy();
          reject(new Error("The connection stayed open"));
        });
        socket.on("data", (chunk) => chunks.push(String(chunk)));
        socket.on("error", reject);
        socket.on("close", () => resolve(chunks.join("")));
        socket.write(
          `POST /small HTTP/1.1\r\nHost: localhost\r\nContent-Length: ${2 * MB}\r\n\r\nabc`,
        );
      });
      expect(received).toStartWith("HTTP/1.1 413");
    });

    it("is refused over 1 MB on a tool's route too", async () => {
      const { url, ran } = await serving();
      const run = (length: number): Promise<Response> =>
        post(
          `${url}/api/test/run`,
          JSON.stringify({ text: "x".repeat(length) }),
          "application/json",
        );
      expect((await run(10)).status).toBe(200);
      expect((await run(MB)).status).toBe(413);
      expect(ran).toEqual([{ text: "x".repeat(10) }]);
    });

    it("is cut off at the limit when it names no length", async () => {
      const { url, read, ran } = await serving();
      const small = pieces(256 * 1024);
      expect(await (await post(`${url}/small`, small.body)).json()).toEqual({
        byteLength: 256 * 1024,
      });
      for (const [path, type] of [
        ["/small", "application/octet-stream"],
        ["/api/test/run", "application/json"],
      ] as const) {
        const refused = await post(`${url}${path}`, pieces(2 * MB).body, type);
        expect(refused.status).toBe(413);
      }
      expect(read).toEqual([256 * 1024]);
      expect(ran).toEqual([]);
    });

    it("may be larger where a route says so, up to what it says", async () => {
      const { url, read } = await serving();
      const kept = await post(`${url}/upload`, new Uint8Array(3 * MB));
      expect(kept.status).toBe(200);
      const streamed = await post(`${url}/upload`, pieces(2 * MB).body);
      expect(streamed.status).toBe(200);
      const refused = await post(`${url}/upload`, new Uint8Array(3 * MB + 1));
      expect(refused.status).toBe(413);
      expect(read).toEqual([3 * MB, 2 * MB]);
    });

    it("still reaches a route as it was sent", async () => {
      testDir = mkdtempSync(join(tmpdir(), "body-cap-"));
      manager = new ServerManager({
        logger: createSilentLogger("test"),
        productionDistDir: testDir,
        sharedImagesDir: testDir,
        productionPort: 0,
        getRoutes: (): RegisteredHttpRoute[] => [
          handlerRoute(
            "test",
            "/form",
            async (request, transport) => {
              const form = await request.formData();
              return Response.json({
                url: new URL(request.url).search,
                name: form.get("name"),
                peer: transport?.remoteAddress !== undefined,
              });
            },
            { method: "POST" },
          ),
        ],
      });
      await manager.start();
      const sent = new Response(new URLSearchParams({ name: "Ada" }));
      const answered = await post(
        `${manager.getStatus().productionUrl}/form?a=1`,
        new ReadableStream({
          async start(controller): Promise<void> {
            controller.enqueue(new Uint8Array(await sent.arrayBuffer()));
            controller.close();
          },
        }),
        "application/x-www-form-urlencoded",
      );
      expect(await answered.json()).toEqual({
        url: "?a=1",
        name: "Ada",
        peer: true,
      });
    });
  });

  it("passes only Bun socket metadata to routes, never forwarded or Host headers", async () => {
    testDir = mkdtempSync(join(tmpdir(), "peer-routing-"));
    let dispatch: Parameters<ServeFn>[0]["fetch"] | undefined;
    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: testDir,
      sharedImagesDir: testDir,
      productionPort: 0,
      getRoutes: (): RegisteredHttpRoute[] => [
        handlerRoute("test", "/peer", (_request, transport) =>
          Response.json({ remoteAddress: transport?.remoteAddress ?? null }),
        ),
      ],
      serve: (options): ReturnType<ServeFn> => {
        dispatch = options.fetch;
        return { port: 0, stop(): void {} };
      },
    });
    await manager.start();
    if (!dispatch) throw new Error("Fetch handler missing");
    const request = (): Request =>
      new Request("http://127.0.0.1/peer", {
        headers: {
          Host: "localhost",
          Forwarded: "for=127.0.0.1",
          "X-Forwarded-For": "127.0.0.1",
          "X-Real-IP": "127.0.0.1",
        },
      });
    const remote = await dispatch(request(), {
      requestIP: () => ({ address: "192.0.2.1" }),
    });
    expect(await remote.json()).toEqual({ remoteAddress: "192.0.2.1" });
    const unknown = await dispatch(request());
    expect(await unknown.json()).toEqual({ remoteAddress: null });
    const absent = await dispatch(request(), { requestIP: () => null });
    expect(await absent.json()).toEqual({ remoteAddress: null });
  });

  it("passes the visitor's address beside the peer, read from headers only behind a private proxy", async () => {
    testDir = mkdtempSync(join(tmpdir(), "visitor-routing-"));
    let dispatch: Parameters<ServeFn>[0]["fetch"] | undefined;
    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: testDir,
      sharedImagesDir: testDir,
      productionPort: 0,
      getRoutes: (): RegisteredHttpRoute[] => [
        handlerRoute("test", "/peer", (_request, transport) =>
          Response.json({
            remoteAddress: transport?.remoteAddress ?? null,
            visitorAddress: transport?.visitorAddress ?? null,
          }),
        ),
      ],
      serve: (options): ReturnType<ServeFn> => {
        dispatch = options.fetch;
        return { port: 0, stop(): void {} };
      },
    });
    await manager.start();
    if (!dispatch) throw new Error("Fetch handler missing");
    const request = (): Request =>
      new Request("http://127.0.0.1/peer", {
        headers: { "CF-Connecting-IP": "203.0.113.7" },
      });
    const proxied = await dispatch(request(), {
      requestIP: () => ({ address: "172.18.0.2" }),
    });
    expect(await proxied.json()).toEqual({
      remoteAddress: "172.18.0.2",
      visitorAddress: "203.0.113.7",
    });
    const direct = await dispatch(request(), {
      requestIP: () => ({ address: "198.51.100.1" }),
    });
    expect(await direct.json()).toEqual({
      remoteAddress: "198.51.100.1",
      visitorAddress: "198.51.100.1",
    });
  });

  it("hands on X-Forwarded-Host only from where the configured proxy connects", async () => {
    testDir = mkdtempSync(join(tmpdir(), "forwarded-host-"));
    const seen = async (
      proxy: NonNullable<ServerManagerOptions["proxy"]>,
      address: string | undefined,
    ): Promise<unknown> => {
      let dispatch: Parameters<ServeFn>[0]["fetch"] | undefined;
      const configured = new ServerManager({
        logger: createSilentLogger("test"),
        productionDistDir: testDir,
        sharedImagesDir: testDir,
        productionPort: 0,
        proxy,
        getRoutes: (): RegisteredHttpRoute[] => [
          handlerRoute(
            "test",
            "/host",
            async (request, transport) =>
              Response.json({
                forwarded: request.headers.get("x-forwarded-host"),
                body: await request.text(),
                peer: transport?.remoteAddress ?? null,
              }),
            { method: "POST" },
          ),
        ],
        serve: (options): ReturnType<ServeFn> => {
          dispatch = options.fetch;
          return { port: 0, stop(): void {} };
        },
      });
      await configured.start();
      if (!dispatch) throw new Error("Fetch handler missing");
      const response = await dispatch(
        new Request("http://127.0.0.1/host", {
          method: "POST",
          headers: { "X-Forwarded-Host": "evil.test" },
          body: "kept",
        }),
        { requestIP: () => (address ? { address } : null) },
      );
      return response.json();
    };
    const body = "kept";
    const proxy = "172.18.0.2";
    const visitor = "198.51.100.1";
    expect(await seen("cloudflare", visitor)).toEqual({
      forwarded: null,
      body,
      peer: visitor,
    });
    expect(await seen("cloudflare", undefined)).toEqual({
      forwarded: null,
      body,
      peer: null,
    });
    expect(await seen("none", proxy)).toEqual({
      forwarded: null,
      body,
      peer: proxy,
    });
    expect(await seen("cloudflare", proxy)).toEqual({
      forwarded: "evil.test",
      body,
      peer: proxy,
    });
  });

  it("reads the visitor from the configured proxy's header only", async () => {
    testDir = mkdtempSync(join(tmpdir(), "visitor-proxy-"));
    const visitorFor = async (
      proxy: NonNullable<ServerManagerOptions["proxy"]>,
    ): Promise<unknown> => {
      let dispatch: Parameters<ServeFn>[0]["fetch"] | undefined;
      const configured = new ServerManager({
        logger: createSilentLogger("test"),
        productionDistDir: testDir,
        sharedImagesDir: testDir,
        productionPort: 0,
        proxy,
        getRoutes: (): RegisteredHttpRoute[] => [
          handlerRoute("test", "/peer", (_request, transport) =>
            Response.json(transport?.visitorAddress ?? null),
          ),
        ],
        serve: (options): ReturnType<ServeFn> => {
          dispatch = options.fetch;
          return { port: 0, stop(): void {} };
        },
      });
      await configured.start();
      if (!dispatch) throw new Error("Fetch handler missing");
      const response = await dispatch(
        new Request("http://127.0.0.1/peer", {
          headers: {
            "CF-Connecting-IP": "203.0.113.7",
            "X-Forwarded-For": "198.51.100.9, 203.0.113.8",
          },
        }),
        { requestIP: () => ({ address: "172.18.0.2" }) },
      );
      await configured.stop();
      return response.json();
    };

    expect(await visitorFor("cloudflare")).toBe("203.0.113.7");
    expect(await visitorFor("reverse-proxy")).toBe("203.0.113.8");
    expect(await visitorFor("none")).toBe("172.18.0.2");
  });

  it("passes the actual Bun socket peer through a running listener", async () => {
    testDir = mkdtempSync(join(tmpdir(), "peer-listener-"));
    manager = new ServerManager({
      logger: createSilentLogger("test"),
      hostname: "127.0.0.1",
      productionDistDir: testDir,
      sharedImagesDir: testDir,
      productionPort: 0,
      getRoutes: (): RegisteredHttpRoute[] => [
        handlerRoute("test", "/peer", (_request, transport) =>
          Response.json({ remoteAddress: transport?.remoteAddress ?? null }),
        ),
      ],
    });
    await manager.start();
    const url = manager.getStatus().productionUrl;
    if (!url) throw new Error("Listener missing");
    const response = await fetch(`${url}/peer`, {
      headers: { "X-Forwarded-For": "192.0.2.1" },
    });
    expect(await response.text()).toMatch(
      /"remoteAddress":"(?:::ffff:)?127\.0\.0\.1"/,
    );
  });

  it("should start and serve production site", async () => {
    const m = setup();
    await m.start();

    const status = m.getStatus();
    expect(status.running).toBe(true);
    expect(status.productionUrl).toBeDefined();

    const url = status.productionUrl;
    expect(url).toBeDefined();
    if (!url) return;
    const res = await fetch(url);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Hello");
  });

  it("hides build metadata while serving legitimate well-known assets", async () => {
    // The site build publishes `.site-build-manifest.json` into the generation
    // it commits, and the active output pointer resolves into that directory.
    // The manifest is build metadata — route inventory, artifact hashes,
    // diagnostics — and must not be reachable over HTTP.
    const m = setup();
    const productionDir = join(testDir, "dist", "production");
    writeFileSync(
      join(productionDir, ".site-build-manifest.json"),
      '{"buildId":"secret"}',
    );
    mkdirSync(join(productionDir, ".well-known"), { recursive: true });
    writeFileSync(
      join(productionDir, ".well-known", "site-canary.json"),
      '{"status":"ok"}',
    );
    await m.start();

    const url = m.getStatus().productionUrl;
    expect(url).toBeDefined();
    if (!url) return;

    const manifest = await fetch(`${url}/.site-build-manifest.json`);
    expect(manifest.status).toBe(404);
    expect(await manifest.text()).not.toContain("secret");

    // Dot-prefixed public paths are valid and used by discovery and site
    // verification assets; only the internal build manifest is reserved.
    const canary = await fetch(`${url}/.well-known/site-canary.json`);
    expect(canary.status).toBe(200);
    expect(await canary.json()).toEqual({ status: "ok" });

    const index = await fetch(`${url}/`);
    expect(index.status).toBe(200);
  });

  it("serves rebuilt-in-place assets (css/js) without immutable caching", async () => {
    // main.css and boot.js live at stable URLs and change on every site
    // rebuild. An immutable/max-age=1y header lets the CDN edge and browsers
    // hold a stale copy for up to a year — new pages then render against
    // old CSS (the /essays detail page shipped unstyled this way).
    const m = setup();
    const prodDir = join(testDir, "dist", "production");
    mkdirSync(join(prodDir, "styles"), { recursive: true });
    writeFileSync(join(prodDir, "styles", "main.css"), "body{}");
    writeFileSync(join(prodDir, "boot.js"), ";");
    writeFileSync(join(prodDir, "logo.png"), "png");
    await m.start();

    const url = m.getStatus().productionUrl;
    expect(url).toBeDefined();
    if (!url) return;

    for (const path of ["/styles/main.css", "/boot.js"]) {
      const res = await fetch(`${url}${path}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-cache");
    }

    // A site file at a stable URL is rebuilt in place too.
    const img = await fetch(`${url}/logo.png`);
    expect(img.headers.get("cache-control")).toBe("public, max-age=3600");
  });

  it("tells only the edge to keep the site's pages, when edge caching is on", async () => {
    const m = setup({
      edgeCacheSeconds: 300,
      getRoutes: (): RegisteredHttpRoute[] => [
        handlerRoute("test", "/form", () => new Response("form")),
      ],
    });
    const prodDir = join(testDir, "dist", "production");
    writeFileSync(join(prodDir, "boot.js"), ";");
    await m.start();
    const url = m.getStatus().productionUrl;
    if (!url) throw new Error("Listener missing");

    const page = await fetch(`${url}/`);
    expect(page.headers.get("cache-control")).toBe("public, max-age=60");
    expect(page.headers.get("cdn-cache-control")).toBe("max-age=300");
    // A brain's own routes decide for themselves; nothing marks them for the edge.
    const route = await fetch(`${url}/form`);
    expect(route.headers.get("cdn-cache-control")).toBeNull();
    for (const path of ["/boot.js", "/missing"]) {
      const res = await fetch(`${url}${path}`);
      expect(res.headers.get("cdn-cache-control")).toBeNull();
    }
  });

  it("sends no edge directive when edge caching is off", async () => {
    const m = setup();
    await m.start();
    const url = m.getStatus().productionUrl;
    if (!url) throw new Error("Listener missing");
    const page = await fetch(`${url}/`);
    expect(page.headers.get("cache-control")).toBe("public, max-age=3600");
    expect(page.headers.get("cdn-cache-control")).toBeNull();
  });

  it("never serves preview originals or variants on production, even at a formerly shared URL", async () => {
    // What production serves is the subject here, not preview login.
    const m = setup({ preview: true, previewRequiresLogin: false });
    const preview = join(testDir, "dist", "images");
    const production = join(testDir, "dist", "production", "images");
    mkdirSync(production);
    writeFileSync(join(production, "shared.png"), "published");
    writeFileSync(join(preview, "shared.png"), "replacement");
    const draftFiles = ["draft.png", "0123456789abcdef-480w.webp"];
    for (const name of draftFiles) writeFileSync(join(preview, name), "draft");
    await m.start();
    const base = `${m.getStatus().productionUrl}/images`;
    const headers = { host: "preview.localhost" };
    for (const name of draftFiles) {
      const url = `${base}/${name}`;
      expect(await (await fetch(url, { headers })).text()).toBe("draft");
      const response = await fetch(url);
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-cache");
    }
    expect(await (await fetch(`${base}/shared.png`)).text()).toBe("published");
    expect(await (await fetch(`${base}/shared.png`, { headers })).text()).toBe(
      "replacement",
    );
  });

  it("does not treat a preview-shaped host as preview when preview is off", async () => {
    const m = setup();
    writeFileSync(join(testDir, "dist", "images", "draft.png"), "draft");
    await m.start();
    const result = await fetch(
      `${m.getStatus().productionUrl}/images/draft.png`,
      {
        headers: { host: "preview.localhost" },
      },
    );
    expect(result.status).toBe(404);
  });

  it("keeps an image for good only when its name holds its content's hash", async () => {
    // An image's original is written at /images/<id>.<format>, where pages
    // name it: replaced in the brain, it changes at that URL. The resized
    // variants are named by their bytes' hash and never change.
    const m = setup();
    const imagesDir = join(testDir, "dist", "production", "images");
    mkdirSync(imagesDir);
    writeFileSync(join(imagesDir, "les-sun.png"), "png");
    writeFileSync(join(imagesDir, "0123456789abcdef-480w.webp"), "webp");
    await m.start();
    const url = m.getStatus().productionUrl;
    expect(url).toBeDefined();
    if (!url) return;

    const original = await fetch(`${url}/images/les-sun.png`);
    expect(original.status).toBe(200);
    expect(original.headers.get("cache-control")).toBe("public, max-age=3600");

    const variant = await fetch(`${url}/images/0123456789abcdef-480w.webp`);
    expect(variant.status).toBe(200);
    expect(variant.headers.get("cache-control")).toBe(
      "public, max-age=31536000, immutable",
    );
  });

  it("serves an image as an image, and one that can hold scripts sandboxed", async () => {
    // An image is a brain's own content, so its original may be an SVG: shown
    // in a page it is a picture, opened by its address it is a document.
    const m = setup();
    const imagesDir = join(testDir, "dist", "production", "images");
    mkdirSync(imagesDir);
    writeFileSync(join(imagesDir, "photo.png"), "png");
    writeFileSync(join(imagesDir, "mark.svg"), "<svg/>");
    await m.start();
    const url = m.getStatus().productionUrl;
    if (!url) throw new Error("Listener missing");

    const raster = await fetch(`${url}/images/photo.png`);
    expect(raster.headers.get("content-type")).toBe("image/png");
    expect(raster.headers.get("x-content-type-options")).toBe("nosniff");
    expect(raster.headers.get("content-security-policy")).toBeNull();

    const vector = await fetch(`${url}/images/mark.svg`);
    expect(vector.headers.get("content-type")).toBe("image/svg+xml");
    expect(vector.headers.get("x-content-type-options")).toBe("nosniff");
    expect(vector.headers.get("content-security-policy")).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    );
  });

  it("should stop cleanly", async () => {
    const m = setup();
    await m.start();
    expect(m.getStatus().running).toBe(true);

    await m.stop();
    expect(m.getStatus().running).toBe(false);
  });

  it("should report not running before start", () => {
    const m = setup();
    const status = m.getStatus();
    expect(status.running).toBe(false);
    expect(status.productionUrl).toBeUndefined();
  });

  it("answers a missing image path with a 404 that no edge may keep", async () => {
    // An immutable 404 for /favicon.svg would hide the icon for a year once
    // the site has it; a miss carries no caching.
    const m = setup();
    mkdirSync(join(testDir, "dist", "production"), { recursive: true });
    await m.start();
    const url = m.getStatus().productionUrl;
    expect(url).toBeDefined();
    if (!url) return;
    const res = await fetch(`${url}/missing.png`);
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-cache");
  });

  it("serves the lantern at /favicon.svg when the output has no icon, and the output's own when it has", async () => {
    const m = setup();
    const prodDir = join(testDir, "dist", "production");
    mkdirSync(prodDir, { recursive: true });
    await m.start();
    const url = m.getStatus().productionUrl;
    expect(url).toBeDefined();
    if (!url) return;
    const lantern = await fetch(`${url}/favicon.svg`);
    expect(lantern.status).toBe(200);
    expect(lantern.headers.get("content-type")).toBe(
      "image/svg+xml; charset=utf-8",
    );
    expect(lantern.headers.get("cache-control")).toBe("public, max-age=86400");
    expect(await lantern.text()).toContain('stroke="#d4af37"');

    writeFileSync(join(prodDir, "favicon.svg"), "<svg>own</svg>");
    const own = await fetch(`${url}/favicon.svg`);
    expect(own.status).toBe(200);
    expect(await own.text()).toBe("<svg>own</svg>");
  });

  it("should serve 404 for missing pages", async () => {
    const m = setup();
    await m.start();

    const status = m.getStatus();
    const url = status.productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/nonexistent`);
    expect(res.status).toBe(404);
  });

  it("keeps preview files, images and admitted handlers behind the same session check", async () => {
    let calls = 0;
    const m = setup({
      preview: true,
      authorizePreview: async (request) =>
        request.headers.get("cookie") === "session=active"
          ? null
          : new Response("Sign in", { status: 401 }),
      getRoutes: () => [
        handlerRoute(
          "guest",
          "/ask",
          () => {
            calls++;
            return new Response("guest");
          },
          { preview: true },
        ),
      ],
    });
    writeFileSync(join(testDir, "dist", "images", "pic.webp"), "image");
    await m.start();
    const base = m.getStatus().productionUrl;
    for (const host of [
      "PREVIEW.localhost:8080",
      "brain-preview.example.test",
    ]) {
      for (const path of [
        "/",
        "/index.html",
        "/images/pic.webp",
        "/ask",
        "/missing",
      ]) {
        const denied = await fetch(`${base}${path}`, {
          headers: { host },
          redirect: "manual",
        });
        expect(denied.status).toBe(401);
        expect(denied.headers.get("cache-control")).toContain("no-store");
        expect(await denied.text()).toBe("Sign in");
      }
      const headers = { host, cookie: "session=active" };
      const page = await fetch(`${base}/`, { headers });
      expect(await page.text()).toBe("<h1>Preview</h1>");
      expect(page.headers.get("cache-control")).toContain("no-store");
      const image = await fetch(`${base}/images/pic.webp`, { headers });
      expect(await image.text()).toBe("image");
      expect(image.headers.get("cache-control")).toContain("no-store");
      expect(await (await fetch(`${base}/ask`, { headers })).text()).toBe(
        "guest",
      );
    }
    expect(calls).toBe(2);
    expect(await (await fetch(`${base}/`)).text()).toBe("<h1>Hello</h1>");
  });

  it("keeps drafts closed by default without an auth backend", async () => {
    const m = setup({ preview: true });
    await m.start();
    const denied = await fetch(`${m.getStatus().productionUrl}/`, {
      headers: { host: "preview.localhost" },
    });
    expect(denied.status).toBe(503);
    expect(await denied.text()).not.toContain("<h1>Preview");
  });

  it("serves only explicitly declared preview handlers without granting admission", async () => {
    let calls = 0;
    const m = setup({
      preview: true,
      previewRequiresLogin: false,
      getRoutes: () => [
        handlerRoute(
          "guest",
          "/ask",
          () => {
            calls++;
            return new Response("guest");
          },
          { preview: true },
        ),
        handlerRoute("admin", "/admin", () => {
          calls++;
          return new Response("admin");
        }),
        handlerRoute(
          "private",
          "/private",
          () => {
            calls++;
            return new Response("private");
          },
          { preview: true, admission: "deny" },
        ),
        toolRoute("tools", "/api/tools/run", {
          path: "/run",
          method: "POST",
          tool: "run",
          public: true,
        }),
      ],
    });
    await m.start();
    const base = m.getStatus().productionUrl;
    for (const host of ["preview.localhost", "brain-preview.localhost"]) {
      const headers = { Host: host };
      expect(await (await fetch(`${base}/ask`, { headers })).text()).toBe(
        "guest",
      );
      expect((await fetch(`${base}/admin`, { headers })).status).toBe(404);
      expect((await fetch(`${base}/private`, { headers })).status).toBe(401);
      expect(
        (await fetch(`${base}/api/tools/run`, { method: "POST", headers }))
          .status,
      ).toBe(404);
    }
    expect(calls).toBe(2);
    expect(await (await fetch(`${base}/admin`)).text()).toBe("admin");
  });

  it("does not expose drafts or internal errors when the session check fails", async () => {
    const m = setup({
      preview: true,
      authorizePreview: async () => {
        throw new Error("backend detail");
      },
    });
    await m.start();
    const denied = await fetch(`${m.getStatus().productionUrl}/`, {
      headers: { host: "preview.localhost" },
    });
    expect(denied.status).toBe(503);
    expect(denied.headers.get("cache-control")).toContain("no-store");
    expect(await denied.text()).toBe("Preview login unavailable");
  });

  it("allows a shared preview only when login is explicitly off", async () => {
    const m = setup({ preview: true, previewRequiresLogin: false });
    await m.start();

    const status = m.getStatus();
    expect(status.previewUrl).toBe(status.productionUrl);

    const url = status.productionUrl;
    expect(url).toBeDefined();
    if (!url) return;
    const res = await fetch(url, {
      headers: { Host: "preview.localhost" },
    });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Preview");
  });

  it("serves health endpoints on the production control plane for preview hosts", async () => {
    const m = setup({ preview: true });
    await m.start();

    const url = m.getStatus().productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/health/live`, {
      headers: { Host: "preview.localhost" },
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "alive" });
  });

  it("serves the preview on its host with an active session", async () => {
    const m = setup({ preview: true, authorizePreview: async () => null });
    await m.start();

    const status = m.getStatus();
    const url = status.productionUrl;
    if (!url) return;
    const res = await fetch(url, {
      headers: { Host: "preview.localhost" },
    });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Preview");
  });

  it("serves dependency-free liveness without invoking readiness", async () => {
    let readinessCalls = 0;
    const m = setup({
      getReadinessData: async () => {
        readinessCalls++;
        throw new Error("readiness must not run for liveness");
      },
    });
    await m.start();

    const url = m.getStatus().productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/health/live`);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "alive" });
    expect(readinessCalls).toBe(0);
  });

  it("returns 503 readiness statuses when routing dependencies are unhealthy", async () => {
    const report: RuntimeReadiness = {
      status: "not_ready",
      operationalStatus: "degraded",
      checkedAt: "2026-07-30T12:00:00.000Z",
      checks: [
        {
          name: "entity-database",
          status: "unhealthy",
          message: "entity database offline",
        },
      ],
      resources: testResourceSignals(),
    };
    const m = setup({ getReadinessData: async () => report });
    await m.start();

    const url = m.getStatus().productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/health/ready`);

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      ...report,
      checks: [{ name: "entity-database", status: "unhealthy" }],
    });
  });

  it("keeps routing ready while operational health reports worker degradation", async () => {
    const report: RuntimeReadiness = {
      status: "ready",
      operationalStatus: "degraded",
      checkedAt: "2026-07-30T12:00:00.000Z",
      checks: [
        {
          name: "job-worker",
          status: "degraded",
          message: "No live worker session",
        },
      ],
      resources: testResourceSignals(),
    };
    const m = setup({ getReadinessData: async () => report });
    await m.start();

    const url = m.getStatus().productionUrl;
    if (!url) return;
    const ready = await fetch(`${url}/health/ready`);
    const operate = await fetch(`${url}/health/operate`);

    const publicReport = {
      ...report,
      checks: [{ name: "job-worker", status: "degraded" }],
    };
    expect(ready.status).toBe(200);
    expect(await ready.json()).toEqual(publicReport);
    expect(operate.status).toBe(503);
    expect(await operate.json()).toEqual(publicReport);
  });

  it("returns 200 operational health when every check is healthy", async () => {
    const report: RuntimeReadiness = {
      status: "ready",
      operationalStatus: "operational",
      checkedAt: "2026-07-30T12:00:00.000Z",
      checks: [{ name: "job-worker", status: "healthy" }],
      resources: testResourceSignals(),
    };
    const m = setup({ getReadinessData: async () => report });
    await m.start();

    const url = m.getStatus().productionUrl;
    if (!url) return;
    const operate = await fetch(`${url}/health/operate`);

    expect(operate.status).toBe(200);
    expect(await operate.json()).toEqual(report);
  });

  it("answers 200 with a warning listed", async () => {
    const report: RuntimeReadiness = {
      status: "ready",
      operationalStatus: "operational",
      checkedAt: "2026-07-30T12:00:00.000Z",
      checks: [
        {
          name: "shell:nightly-backup",
          status: "warning",
          message: "Nightly backups have stopped",
        },
      ],
      resources: testResourceSignals(),
    };
    const m = setup({ getReadinessData: async () => report });
    await m.start();

    const operate = await fetch(
      `${m.getStatus().productionUrl}/health/operate`,
    );

    expect(operate.status).toBe(200);
    expect(await operate.json()).toEqual({
      ...report,
      checks: [{ name: "shell:nightly-backup", status: "warning" }],
    });
  });

  it("reports operational metadata failures without changing routing readiness", async () => {
    const m = setup({
      getReadinessData: async () => ({
        status: "ready",
        operationalStatus: "operational",
        checkedAt: "2026-07-30T12:00:00.000Z",
        checks: [],
        resources: testResourceSignals(),
      }),
      getOperationalInfo: async () => {
        throw new Error("entity summary failed");
      },
    });
    await m.start();

    const url = m.getStatus().productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/health/operate`);

    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({
      status: "ready",
      operationalStatus: "degraded",
      checks: [
        {
          name: "app-info",
          status: "unhealthy",
        },
      ],
    });
  });

  it("includes app metadata in operational health", async () => {
    const m = setup({
      getReadinessData: async () => ({
        status: "ready",
        operationalStatus: "operational",
        checkedAt: "2026-07-30T12:00:00.000Z",
        checks: [],
        resources: testResourceSignals(),
      }),
      getOperationalInfo: async () => ({
        version: "0.2.0-test",
        uptime: 10,
        daemons: [
          {
            name: "webserver:webserver",
            pluginId: "webserver",
            status: "running",
            health: { status: "healthy" },
          },
        ],
      }),
    });
    await m.start();

    const url = m.getStatus().productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/health/operate`);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      status: "ready",
      operationalStatus: "operational",
      app: {
        version: "0.2.0-test",
        uptime: 10,
        daemons: [{ name: "webserver:webserver", status: "running" }],
      },
    });
  });

  it("keeps raw error text out of health responses and logs it instead", async () => {
    const secrets = [
      "SQLITE_CORRUPT: database disk image is malformed at /opt/brain-data/brain.db",
      "SELECT * FROM entities WHERE id = 'private-draft'",
      "at Shell.getRuntimeReadiness (/app/shell/core/src/runtime-health.ts:516:9)",
      "upstream 401 from https://preview.example.com/hook",
      "Projection p1 repeatedly mutated note:private-draft",
    ];
    const report: RuntimeReadiness = {
      status: "not_ready",
      operationalStatus: "degraded",
      checkedAt: "2026-07-30T12:00:00.000Z",
      checks: [
        { name: "entity-database", status: "unhealthy", message: secrets[0] },
        {
          name: "projection-waves",
          status: "degraded",
          message: "1 unresolved terminal projection incident(s)",
          details: { incidents: [{ failureReason: secrets[1] }] },
        },
        { name: "daemons", status: "degraded", message: secrets[2] },
        {
          name: "directory-sync:git-connection",
          status: "degraded",
          message: secrets[3],
        },
      ],
      resources: {
        ...testResourceSignals(),
        projection: {
          initialized: true,
          trackedRoots: 1,
          openCircuits: [
            {
              projectionId: "p1",
              reason: secrets[4] ?? "",
              openedAt: 1,
              expiresAt: 2,
            },
          ],
        },
      },
    };
    const logger = createSilentLogger("test");
    const warn = spyOn(logger, "warn");
    const m = setup({
      logger,
      getReadinessData: async () => report,
      getOperationalInfo: async () => {
        throw new Error("app info failed reading /opt/brain-state/brain.db");
      },
    });
    await m.start();

    const url = m.getStatus().productionUrl;
    if (!url) return;
    const ready = await fetch(`${url}/health/ready`);
    const operate = await fetch(`${url}/health/operate`);

    expect(ready.status).toBe(503);
    expect(operate.status).toBe(503);
    const bodies = [await ready.text(), await operate.text()];
    for (const body of bodies) {
      for (const secret of [...secrets, "/opt/brain-state/brain.db"]) {
        expect(body).not.toContain(secret);
      }
    }
    const operateBody: unknown = JSON.parse(bodies[1] ?? "null");
    expect(operateBody).toMatchObject({
      status: "not_ready",
      operationalStatus: "degraded",
      checks: [
        { name: "entity-database", status: "unhealthy" },
        { name: "projection-waves", status: "degraded" },
        { name: "daemons", status: "degraded" },
        { name: "directory-sync:git-connection", status: "degraded" },
        { name: "app-info", status: "unhealthy" },
      ],
      resources: {
        projection: { openCircuits: [{ projectionId: "p1" }] },
      },
    });
    const logged = JSON.stringify(warn.mock.calls);
    for (const secret of [...secrets, "/opt/brain-state/brain.db"]) {
      expect(logged).toContain(JSON.stringify(secret).slice(1, -1));
    }

    // The same problems on the next probe are not logged again.
    const warnings = warn.mock.calls.length;
    await (await fetch(`${url}/health/ready`)).text();
    expect(warn.mock.calls.length).toBe(warnings);
  });

  it("keeps raw error text out when readiness itself fails", async () => {
    const m = setup({
      getReadinessData: async () => {
        throw new Error("ENOENT: no such file, open '/opt/brain-data/x.db'");
      },
    });
    await m.start();

    const url = m.getStatus().productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/health/ready`);

    expect(res.status).toBe(503);
    const body = await res.text();
    expect(body).not.toContain("/opt/brain-data");
    expect(JSON.parse(body)).toMatchObject({
      status: "not_ready",
      checks: [{ name: "runtime-readiness", status: "unhealthy" }],
    });
  });

  describe("health answers by who asks", () => {
    const report: RuntimeReadiness = {
      status: "ready",
      operationalStatus: "operational",
      checkedAt: "2026-07-30T12:00:00.000Z",
      checks: [{ name: "shell:nightly-backup", status: "warning" }],
      resources: testResourceSignals(),
    };
    const app = {
      version: "0.2.0-test",
      uptime: 10,
      daemons: [
        {
          name: "webserver:webserver",
          pluginId: "webserver",
          status: "running",
          health: {
            status: "healthy" as const,
            lastCheck: "2026-07-30T12:00:00.000Z",
          },
        },
      ],
    };
    const visitor = { Host: "brain.example.test" };

    async function start(
      options: Parameters<typeof setup>[0] = {},
    ): Promise<string> {
      const m = setup({
        getReadinessData: async () => report,
        getOperationalInfo: async () => app,
        ...options,
      });
      await m.start();
      return m.getStatus().productionUrl ?? "";
    }

    it("tells a visitor only whether the brain is ready", async () => {
      const url = await start();
      const live = await fetch(`${url}/health/live`, { headers: visitor });
      const ready = await fetch(`${url}/health/ready`, { headers: visitor });

      expect(await live.json()).toEqual({
        status: "alive",
        checkedAt: expect.any(String),
      });
      expect(ready.status).toBe(200);
      expect(await ready.json()).toEqual({ status: "ready" });
    });

    it("tells a visitor of operation what the deploy checks read, no more", async () => {
      const url = await start();
      const operate = await fetch(`${url}/health/operate`, {
        headers: visitor,
      });

      expect(operate.status).toBe(200);
      // verify-user reads the statuses, the check names and the daemons; the
      // stress monitor reads the version.
      expect(await operate.json()).toEqual({
        status: "ready",
        operationalStatus: "operational",
        checks: [{ name: "shell:nightly-backup", status: "warning" }],
        app: {
          version: "0.2.0-test",
          daemons: [
            {
              name: "webserver:webserver",
              status: "running",
              health: { status: "healthy" },
            },
          ],
        },
      });
    });

    it("keeps the status codes a proxy and a monitor go by", async () => {
      const url = await start({
        getReadinessData: async () => ({
          ...report,
          status: "not_ready",
          operationalStatus: "degraded",
        }),
      });
      const statusOf = async (path: string): Promise<number> =>
        (await fetch(`${url}${path}`, { headers: visitor })).status;

      expect(await statusOf("/health/live")).toBe(200);
      expect(await statusOf("/health/ready")).toBe(503);
      expect(await statusOf("/health/operate")).toBe(503);
    });

    it("gives the figures to a request made on the brain's own machine", async () => {
      const url = await start();
      const ready = await fetch(`${url}/health/ready`);
      const operate = await fetch(`${url}/health/operate`);

      expect(await ready.json()).toEqual(report);
      expect(await operate.json()).toEqual({ ...report, app });
    });

    it("takes a proxy on the same machine for the visitor it passes on", async () => {
      const url = await start();
      const answer = await fetch(`${url}/health/ready`, {
        headers: { "X-Forwarded-For": "198.51.100.7" },
      });

      expect(await answer.json()).toEqual({ status: "ready" });
    });

    it("gives the figures to an admin, and to no other account", async () => {
      const url = await start({
        isOperator: async (request) =>
          request.headers.get("cookie") === "session=admin",
      });
      const as = async (session: string): Promise<unknown> =>
        (
          await fetch(`${url}/health/ready`, {
            headers: { ...visitor, Cookie: `session=${session}` },
          })
        ).json();

      expect(await as("admin")).toEqual(report);
      expect(await as("trusted")).toEqual({ status: "ready" });
    });

    it("reads no account for a probe, and answers one it cannot read as a visitor", async () => {
      let reads = 0;
      const url = await start({
        isOperator: async () => {
          reads += 1;
          throw new Error("auth database offline");
        },
      });
      const probe = await fetch(`${url}/health/ready`, { headers: visitor });
      expect(probe.status).toBe(200);
      expect(reads).toBe(0);

      const answer = await fetch(`${url}/health/ready`, {
        headers: { ...visitor, Cookie: "session=x" },
      });
      expect(answer.status).toBe(200);
      expect(await answer.json()).toEqual({ status: "ready" });
      expect(reads).toBe(1);
    });
  });

  it("does not serve an aggregate health endpoint", async () => {
    const m = setup({ preview: true });
    for (const surface of ["production", "preview"]) {
      const staticHealthDir = join(testDir, "dist", surface, "health");
      mkdirSync(staticHealthDir, { recursive: true });
      writeFileSync(join(staticHealthDir, "index.html"), "stale health page");
    }
    await m.start();

    const url = m.getStatus().productionUrl;
    if (!url) return;
    expect((await fetch(`${url}/health`)).status).toBe(404);
    expect(
      (
        await fetch(`${url}/health`, {
          headers: { host: "preview.example.com" },
        })
      ).status,
    ).toBe(404);
  });

  it("uses site-owned presentation only after explicit handler admission", async () => {
    let response: Response = new SitePageResponse("standalone", {
      headers: {
        "Cache-Control": "no-store",
        "Content-Security-Policy": "script-src 'nonce-standalone'",
      },
    });
    const m = setup({
      preview: true,
      previewRequiresLogin: false,
      getRoutes: () => [
        handlerRoute("chat", "/ask", () => response, { preview: true }),
      ],
    });
    for (const surface of ["production", "preview"]) {
      mkdirSync(join(testDir, "dist", surface, "ask"));
      writeFileSync(
        join(testDir, "dist", surface, "ask", "index.html"),
        `${surface} site chrome`,
      );
    }
    await m.start();
    const url = m.getStatus().productionUrl;
    if (!url) throw new Error("Missing server URL");
    const get = (): Promise<Response> =>
      fetch(`${url}/ask`, {
        headers: { host: "preview.example.com" },
        redirect: "manual",
      });
    const result = await get();
    expect(await result.text()).toBe("preview site chrome");
    expect(result.headers.get("Cache-Control")).toBe("no-store");
    // The standalone page's policy names its own scripts; the site's page may
    // hold whatever its owner put there.
    expect(result.headers.get("Content-Security-Policy")).toBeNull();
    response = new Response("Authenticated UI");
    expect(await (await get()).text()).toBe("Authenticated UI");
    response = new SitePageResponse("Denied", { status: 403 });
    expect((await get()).status).toBe(403);
    response = new Response(null, {
      status: 302,
      headers: { Location: "/login" },
    });
    expect((await get()).status).toBe(302);
    response = new SitePageResponse("standalone");
    rmSync(join(testDir, "dist", "preview", "ask"), { recursive: true });
    expect(await (await get()).text()).toBe("standalone");
  });

  it("fills a route's markup into the slot of its built site page", async () => {
    const slotted = (html: string, status = 200): SitePageResponse =>
      new SitePageResponse(`standalone ${html}`, {
        status,
        headers: { "Cache-Control": "no-store" },
        slot: { name: "contact", html },
      });
    let response: Response = slotted("<form>one</form>");
    const m = setup({
      getRoutes: () => [
        handlerRoute("contact", "/contact", () => response),
        handlerRoute("contact", "/contact", () => response, { method: "POST" }),
      ],
    });
    const page = join(testDir, "dist", "production", "contact", "index.html");
    mkdirSync(join(testDir, "dist", "production", "contact"));
    writeFileSync(
      page,
      '<header>site</header><main><div data-site-slot="contact"></div></main>',
    );
    await m.start();
    const url = m.getStatus().productionUrl;
    if (!url) throw new Error("Missing server URL");

    const got = await fetch(`${url}/contact`);
    expect(await got.text()).toBe(
      "<header>site</header><main><form>one</form></main>",
    );
    expect(got.headers.get("Cache-Control")).toBe("no-store");
    expect(got.headers.get("Content-Type")).toBe("text/html; charset=utf-8");

    // A refused send keeps its status and still wears the site.
    response = slotted("<p>denied</p>", 403);
    const denied = await fetch(`${url}/contact`, { method: "POST", body: "x" });
    expect(denied.status).toBe(403);
    expect(await denied.text()).toBe(
      "<header>site</header><main><p>denied</p></main>",
    );

    // Without the slot in the built page, the route's own page stands.
    writeFileSync(page, "<main>no slot here</main>");
    response = slotted("<form>two</form>");
    expect(await (await fetch(`${url}/contact`)).text()).toBe(
      "standalone <form>two</form>",
    );
  });

  it("should serve plugin-contributed web routes when configured", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-studio-test-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });
    writeFileSync(join(prodDir, "index.html"), "<h1>Hello</h1>");

    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => [
        handlerRoute(
          "admin",
          "/studio-config",
          async (): Promise<Response> =>
            new Response("backend:\n  repo: owner/repo\n", {
              headers: { "Content-Type": "text/yaml; charset=utf-8" },
            }),
        ),
      ],
    });

    await manager.start();

    const status = manager.getStatus();
    const url = status.productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/studio-config`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/yaml");
    expect(await res.text()).toContain("owner/repo");
  });

  it("answers HEAD on a GET route as GET does, without the body", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-head-test-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });
    const methods: string[] = [];

    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => [
        handlerRoute(
          "talks",
          "/talks",
          async (request): Promise<Response> => {
            methods.push(request.method);
            return new Response(null, {
              status: 302,
              headers: { Location: "/talks/first" },
            });
          },
          { match: "prefix" },
        ),
      ],
    });

    await manager.start();
    const url = manager.getStatus().productionUrl;
    if (!url) throw new Error("No production URL");
    const head = await fetch(`${url}/talks/tutorial`, {
      method: "HEAD",
      redirect: "manual",
    });
    expect(head.status).toBe(302);
    expect(head.headers.get("location")).toBe("/talks/first");
    expect(methods).toEqual(["GET"]);
  });

  it("serves dynamic routes before generated static pages", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-dynamic-shadow-"));
    const prodDir = join(testDir, "dist", "production");
    const staticRouteDir = join(prodDir, "dynamic");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(staticRouteDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });
    writeFileSync(join(staticRouteDir, "index.html"), "static page");

    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => [
        handlerRoute(
          "dashboard",
          "/dynamic",
          (): Response => new Response("dynamic handler"),
        ),
      ],
    });

    await manager.start();
    const url = manager.getStatus().productionUrl;
    if (!url) return;

    const response = await fetch(`${url}/dynamic`);
    expect(await response.text()).toBe("dynamic handler");
  });

  it("matches contributed prefix routes by segment with exact and longest-prefix precedence", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-prefix-routes-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });

    const route = (
      path: string,
      body: string,
      match: "exact" | "prefix" = "exact",
    ): RegisteredHttpRoute =>
      handlerRoute(
        "studio",
        path,
        async (): Promise<Response> => new Response(body),
        { match },
      );

    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => [
        route("/studio/entities", "entities-shell", "prefix"),
        route("/studio/entities/post", "post-shell", "prefix"),
        route("/studio/entities/post/featured", "featured-exact"),
      ],
    });
    await manager.start();

    const url = manager.getStatus().productionUrl;
    expect(url).toBeDefined();
    if (!url) return;

    expect(await (await fetch(`${url}/studio/entities/note/one`)).text()).toBe(
      "entities-shell",
    );
    expect(await (await fetch(`${url}/studio/entities/post/one`)).text()).toBe(
      "post-shell",
    );
    expect(
      await (await fetch(`${url}/studio/entities/post/featured`)).text(),
    ).toBe("featured-exact");
    expect((await fetch(`${url}/studio/entities-other`)).status).toBe(404);
    expect(
      (await fetch(`${url}/studio/entities/post/one`, { method: "POST" }))
        .status,
    ).toBe(404);
  });

  it("hands HEAD and the WebDAV methods to their prefix route with the handler's response untouched", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-webdav-methods-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });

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

    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] =>
        methods.map((method) =>
          handlerRoute(
            "webdav",
            "/dav",
            async (request): Promise<Response> =>
              new Response(null, {
                status: 207,
                headers: { ETag: '"entity-hash"', "X-Seen": request.method },
              }),
            { method, match: "prefix" },
          ),
        ),
    });
    await manager.start();

    const url = manager.getStatus().productionUrl;
    expect(url).toBeDefined();
    if (!url) return;

    const seen = await Promise.all(
      methods.map(async (method) => {
        const response = await fetch(`${url}/dav/note/one.md`, { method });
        return [
          response.status,
          response.headers.get("X-Seen"),
          response.headers.get("ETag"),
        ];
      }),
    );
    expect(seen).toEqual(
      methods.map((method) => [207, method, '"entity-hash"']),
    );
  });

  it("asks claim routes about a path only when no exact or prefix route has it, before static pages", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-claim-routes-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(join(prodDir, "about"), { recursive: true });
    mkdirSync(imagesDir, { recursive: true });
    writeFileSync(join(prodDir, "about", "index.html"), "static about");
    // What the forms in the brain's content claim right now.
    const forms = new Set(["/brand-test"]);
    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => [
        handlerRoute(
          "quiz",
          "/quiz",
          async (request): Promise<Response> =>
            new Response(`form at ${new URL(request.url).pathname}`),
          { match: "claim", claims: (path) => forms.has(path) },
        ),
        handlerRoute(
          "studio",
          "/studio",
          async (): Promise<Response> => new Response("studio"),
          { match: "prefix" },
        ),
      ],
    });
    await manager.start();
    const url = manager.getStatus().productionUrl;
    expect(url).toBeDefined();
    if (!url) return;
    expect(await (await fetch(`${url}/brand-test`)).text()).toBe(
      "form at /brand-test",
    );
    expect(await (await fetch(`${url}/about`)).text()).toBe("static about");
    // A form added later is claimed from then on.
    forms.add("/about");
    expect(await (await fetch(`${url}/about`)).text()).toBe("form at /about");
    forms.add("/studio/x");
    expect(await (await fetch(`${url}/studio/x`)).text()).toBe("studio");
    expect((await fetch(`${url}/brand-test`, { method: "POST" })).status).toBe(
      404,
    );
  });

  it("should reject non-public web routes with 401", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-nonpublic-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });
    writeFileSync(join(prodDir, "index.html"), "<h1>Hello</h1>");

    let handlerCalled = false;
    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => [
        handlerRoute(
          "admin",
          "/private",
          async (): Promise<Response> => {
            handlerCalled = true;
            return new Response("secret");
          },
          { admission: "deny" },
        ),
      ],
    });

    await manager.start();

    const status = manager.getStatus();
    const url = status.productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/private`);
    expect(res.status).toBe(401);
    expect(handlerCalled).toBe(false);
  });

  it("should not serve images from a sibling directory sharing the prefix", () => {
    const imagesDir = join(tmpdir(), "webserver-test-images");

    expect(isPathContained(join(imagesDir, "photo.png"), imagesDir)).toBe(true);
    expect(isPathContained(imagesDir, imagesDir)).toBe(true);
    // Sibling dir shares the string prefix but is not contained
    expect(isPathContained(`${imagesDir}-secret/leak.png`, imagesDir)).toBe(
      false,
    );
  });

  it("resolves the normalized route snapshot once at startup", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-route-discovery-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });

    let routeReads = 0;
    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => {
        routeReads += 1;
        return [];
      },
    });

    await manager.start();
    const url = manager.getStatus().productionUrl;
    if (!url) return;

    await fetch(`${url}/first`);
    await fetch(`${url}/second`);

    expect(routeReads).toBe(1);
  });

  it("keeps dynamic routes off the preview host", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-preview-routes-"));
    const prodDir = join(testDir, "dist", "production");
    const previewDir = join(testDir, "dist", "preview");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(previewDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });

    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      previewDistDir: previewDir,
      authorizePreview: async (): Promise<null> => null,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => [
        handlerRoute(
          "fixture",
          "/dynamic",
          (): Response => new Response("production route"),
        ),
      ],
    });

    await manager.start();
    const url = manager.getStatus().productionUrl;
    if (!url) return;

    expect((await fetch(`${url}/dynamic`)).status).toBe(200);
    expect(
      (
        await fetch(`${url}/dynamic`, {
          headers: { host: "preview.example.com" },
        })
      ).status,
    ).toBe(404);
  });

  it("does not observe handler routes added after startup", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-late-web-routes-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });
    writeFileSync(join(prodDir, "index.html"), "<h1>Hello</h1>");

    let currentRoutes: RegisteredHttpRoute[] = [];

    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => currentRoutes,
    });

    await manager.start();

    currentRoutes = [
      handlerRoute(
        "a2a",
        "/.well-known/agent-card.json",
        async (): Promise<Response> =>
          Response.json({ name: "Late Agent Card" }),
      ),
    ];

    const status = manager.getStatus();
    const url = status.productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/.well-known/agent-card.json`);
    expect(res.status).toBe(404);
  });

  it("should serve plugin-contributed OPTIONS routes when configured", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-options-test-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });
    writeFileSync(join(prodDir, "index.html"), "<h1>Hello</h1>");

    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => [
        handlerRoute(
          "mcp",
          "/mcp",
          async (): Promise<Response> =>
            new Response(null, {
              status: 204,
              headers: {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
              },
            }),
          { method: "OPTIONS" },
        ),
      ],
    });

    await manager.start();

    const status = manager.getStatus();
    const url = status.productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/mcp`, { method: "OPTIONS" });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-methods")).toContain(
      "OPTIONS",
    );
  });

  it("should serve plugin-contributed API routes on the shared host", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-api-test-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });
    writeFileSync(join(prodDir, "index.html"), "<h1>Hello</h1>");

    const executeTool = (): Promise<unknown> =>
      Promise.resolve({
        success: true,
        data: { success: true, data: { subscribed: true } },
      });

    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => [
        toolRoute("newsletter", "/api/newsletter/subscribe", {
          path: "/subscribe",
          method: "POST",
          tool: "subscribe",
          public: true,
        }),
      ],
      executeTool,
    });

    await manager.start();

    const status = manager.getStatus();
    const url = status.productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/api/newsletter/subscribe`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({ email: "test@example.com" }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      data: { subscribed: true },
    });
  });

  it("admits tool routes using the host's visitor before reading the body or running the tool", async () => {
    testDir = mkdtempSync(join(tmpdir(), "tool-admission-"));
    let dispatch: Parameters<ServeFn>[0]["fetch"] | undefined;
    const visitors: (string | undefined)[] = [];
    const executeTool = mock(async () => ({
      success: true,
      data: { success: true, data: {} },
    }));
    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: testDir,
      sharedImagesDir: testDir,
      productionPort: 0,
      getRoutes: (): RegisteredHttpRoute[] => [
        toolRoute("example", "/api/example/signup", {
          path: "/signup",
          method: "POST",
          tool: "signup",
          public: true,
          admit: async (visitor) => {
            visitors.push(visitor);
            if (!visitor) throw new Error("store unavailable");
            return visitor === "203.0.113.7"
              ? null
              : new Response(null, { status: 429 });
          },
        }),
      ],
      executeTool,
      serve: (options): ReturnType<ServeFn> => {
        dispatch = options.fetch;
        return { port: 0, stop(): void {} };
      },
    });
    await manager.start();
    if (!dispatch) throw new Error("Fetch handler missing");
    const post = (): Request =>
      new Request("http://localhost/api/example/signup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": "203.0.113.7",
        },
        body: JSON.stringify({ visitorAddress: "203.0.113.7" }),
      });
    const refused = post();
    expect(
      (
        await dispatch(refused, {
          requestIP: () => ({ address: "198.51.100.1" }),
        })
      ).status,
    ).toBe(429);
    expect(refused.bodyUsed).toBe(false);
    expect((await dispatch(post())).status).toBe(503);
    expect(executeTool).not.toHaveBeenCalled();
    expect(
      (await dispatch(post(), { requestIP: () => ({ address: "172.18.0.2" }) }))
        .status,
    ).toBe(200);
    expect(executeTool).toHaveBeenCalledTimes(1);
    expect(visitors).toEqual(["198.51.100.1", undefined, "203.0.113.7"]);
  });

  it("fails loudly when a tool route has no tool executor", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-api-no-bus-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });

    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => [
        toolRoute("example", "/api/example/run", {
          path: "/run",
          method: "POST",
          tool: "run",
          public: true,
        }),
      ],
    });

    await manager.start();
    const url = manager.getStatus().productionUrl;
    if (!url) return;

    const response = await fetch(`${url}/api/example/run`, { method: "POST" });
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("HTTP tool route unavailable");
  });

  it("preserves handler prefixes ahead of exact tool routes", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-route-precedence-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });

    const executeTool = mock((): Promise<unknown> =>
      Promise.resolve({
        success: true,
        data: { success: true, data: { source: "tool" } },
      }),
    );
    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => [
        handlerRoute(
          "handler-owner",
          "/api/example",
          (): Response => new Response("handler prefix"),
          { method: "POST", match: "prefix" },
        ),
        toolRoute("example", "/api/example/run", {
          path: "/run",
          method: "POST",
          tool: "run",
          public: true,
        }),
      ],
      executeTool,
    });

    await manager.start();
    const url = manager.getStatus().productionUrl;
    if (!url) return;

    const response = await fetch(`${url}/api/example/run`, { method: "POST" });
    expect(await response.text()).toBe("handler prefix");
    expect(executeTool).not.toHaveBeenCalled();
  });

  it("rejects non-public API routes before tool execution", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-private-api-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });

    const executeTool = mock((): Promise<unknown> =>
      Promise.resolve({
        success: true,
        data: { success: true, data: { invoked: true } },
      }),
    );
    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => [
        toolRoute(
          "private-api",
          "/api/private-api/run",
          {
            path: "/run",
            method: "POST",
            tool: "run",
            public: false,
          },
          "deny",
        ),
      ],
      executeTool,
    });

    await manager.start();
    const url = manager.getStatus().productionUrl;
    if (!url) return;

    const response = await fetch(`${url}/api/private-api/run`, {
      method: "POST",
      headers: { accept: "application/json" },
    });
    expect(response.status).toBe(401);
    expect(await response.text()).toBe("Unauthorized");
    expect(executeTool).not.toHaveBeenCalled();
  });

  it("does not observe tool routes added after startup", async () => {
    testDir = mkdtempSync(join(tmpdir(), "webserver-late-api-routes-"));
    const prodDir = join(testDir, "dist", "production");
    const imagesDir = join(testDir, "dist", "images");
    mkdirSync(prodDir, { recursive: true });
    mkdirSync(imagesDir, { recursive: true });
    writeFileSync(join(prodDir, "index.html"), "<h1>Hello</h1>");

    let currentRoutes: RegisteredHttpRoute[] = [];

    const executeTool = mock((): Promise<unknown> =>
      Promise.resolve({
        success: true,
        data: { success: true, data: { registeredLate: true } },
      }),
    );

    manager = new ServerManager({
      logger: createSilentLogger("test"),
      productionDistDir: prodDir,
      sharedImagesDir: imagesDir,
      productionPort: 0,
      getRoutes: (): readonly RegisteredHttpRoute[] => currentRoutes,
      executeTool,
    });

    await manager.start();

    currentRoutes = [
      toolRoute("newsletter", "/api/newsletter/subscribe", {
        path: "/subscribe",
        method: "POST",
        tool: "subscribe",
        public: true,
      }),
    ];

    const status = manager.getStatus();
    const url = status.productionUrl;
    if (!url) return;
    const res = await fetch(`${url}/api/newsletter/subscribe`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({ email: "late@example.com" }),
    });

    expect(res.status).toBe(404);
    expect(executeTool).not.toHaveBeenCalled();
  });

  it("should not start preview server when preview is not configured", async () => {
    const m = setup();
    await m.start();

    const status = m.getStatus();
    expect(status.previewUrl).toBeUndefined();
  });

  // Regression: web-chat's first-upload "[ signal lost ]" timeout.
  //
  // POST /api/chat opens a streaming response and stays silent while the agent
  // runs synchronously; a slow first-turn upload outran Bun's 10s default idle
  // timeout, so Bun closed the socket and the client saw a network error.
  // Stream writes don't reset Bun's idle timer (verified empirically), so the
  // fix is configuring the idle timeout itself. These tests pin that wiring by
  // capturing the exact options ServerManager passes to Bun.serve.
  describe("Bun.serve idle timeout", () => {
    function captureServeOptions(): {
      options: () => { idleTimeout?: number; hostname?: string } | undefined;
      serve: ServeFn;
    } {
      let captured: { idleTimeout?: number; hostname?: string } | undefined;
      // port and stop are the whole surface ServerManager uses, so the fake
      // server can be exactly that and still be checked.
      const serve: ServeFn = (opts) => {
        captured = opts;
        return { port: 12345, stop: (): void => {} };
      };
      return { options: () => captured, serve };
    }

    function setupWithServe(
      serve: ServeFn,
      idleTimeout?: number,
      hostname?: string,
    ): ServerManager {
      testDir = mkdtempSync(join(tmpdir(), "webserver-idle-"));
      const prodDir = join(testDir, "dist", "production");
      const imagesDir = join(testDir, "dist", "images");
      mkdirSync(prodDir, { recursive: true });
      mkdirSync(imagesDir, { recursive: true });
      writeFileSync(join(prodDir, "index.html"), "<h1>Hello</h1>");

      const m = new ServerManager({
        logger: createSilentLogger("test"),
        productionDistDir: prodDir,
        sharedImagesDir: imagesDir,
        productionPort: 0,
        serve,
        ...(idleTimeout !== undefined ? { idleTimeout } : {}),
        ...(hostname ? { hostname } : {}),
      });
      manager = m;
      return m;
    }

    it("passes the default idle timeout to Bun.serve", async () => {
      const { options, serve } = captureServeOptions();
      await setupWithServe(serve).start();

      // Without this, Bun falls back to its 10s default and closes a slow
      // first-turn /api/chat stream mid-flight.
      expect(options()?.idleTimeout).toBe(WEBSERVER_IDLE_TIMEOUT_SECONDS);
    });

    it("passes an explicit loopback binding to Bun.serve", async () => {
      const { options, serve } = captureServeOptions();
      await setupWithServe(serve, undefined, "127.0.0.1").start();
      expect(options()?.hostname).toBe("127.0.0.1");
    });

    it("lets callers override the idle timeout", async () => {
      const { options, serve } = captureServeOptions();
      await setupWithServe(serve, 42).start();

      expect(options()?.idleTimeout).toBe(42);
    });

    it("defaults to an idle timeout that covers long agent turns", () => {
      // Bun's default is 10s, which is too short for a cold first-turn upload.
      expect(WEBSERVER_IDLE_TIMEOUT_SECONDS).toBeGreaterThanOrEqual(120);
    });
  });

  // Bun 1.4 reports a taken port as "Failed to start server. Is port N in
  // use?", where earlier versions said EADDRINUSE; the operator's hint names
  // the port either way, with Bun's own error as its cause. Boot logs the
  // refusal as an object, and Bun prints an error with the source lines it
  // was thrown from and its cause: from the bundled CLI, kilobytes of
  // minified code around the one line the operator needs.
  describe("a port another process holds", () => {
    it("names the port, says how to choose another, and prints as only that", async () => {
      const holder = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch: () => new Response("held"),
      });
      const port = holder.port;
      if (port === undefined) throw new Error("The holder bound no port");
      testDir = mkdtempSync(join(tmpdir(), "webserver-port-held-"));
      const prodDir = join(testDir, "dist", "production");
      const imagesDir = join(testDir, "dist", "images");
      mkdirSync(prodDir, { recursive: true });
      mkdirSync(imagesDir, { recursive: true });
      manager = new ServerManager({
        logger: createSilentLogger("test"),
        productionDistDir: prodDir,
        sharedImagesDir: imagesDir,
        productionPort: port,
        hostname: "127.0.0.1",
      });

      let refusal: unknown;
      try {
        await manager.start();
      } catch (error) {
        refusal = error;
      } finally {
        await holder.stop(true);
      }

      if (!(refusal instanceof Error)) throw new Error("Start did not refuse");
      const message = `Port ${port} is already in use, perhaps by another brain. Stop it, or set port in brain.yaml to a free port.`;
      expect(refusal.message).toBe(message);
      expect(String(refusal.cause)).toContain(String(port));
      expect(Bun.inspect(refusal)).toBe(message);
    });
  });

  // Bun's graceful stop waits for every request in flight: a held stream or a
  // body that never finishes kept the web role from ever reaching plugin
  // shutdown, the lease release and the database closes.
  describe("a bounded stop", () => {
    function boundedManager(
      route: RegisteredHttpRoute,
      logger = createSilentLogger("test"),
    ): ServerManager {
      testDir = mkdtempSync(join(tmpdir(), "webserver-drain-"));
      return new ServerManager({
        logger,
        hostname: "127.0.0.1",
        productionDistDir: testDir,
        sharedImagesDir: testDir,
        productionPort: 0,
        shutdownDrainMs: 50,
        getRoutes: (): RegisteredHttpRoute[] => [route],
      });
    }

    async function openHeldRequest(
      m: ServerManager,
      head: string,
      entered: Promise<void>,
    ): Promise<{ closed: Promise<void> }> {
      const url = m.getStatus().productionUrl;
      if (!url) throw new Error("Listener missing");
      const socket = connect(Number(new URL(url).port), "127.0.0.1");
      const closed = new Promise<void>((resolve) => {
        socket.once("close", () => resolve());
      });
      socket.on("error", () => undefined);
      await new Promise<void>((resolve) => socket.once("connect", resolve));
      socket.write(head);
      await entered;
      return { closed };
    }

    async function stopWithin(m: ServerManager, ms: number): Promise<number> {
      const started = performance.now();
      const outcome = await Promise.race([
        m.stop().then(() => "stopped" as const),
        Bun.sleep(ms).then(() => "hung" as const),
      ]);
      expect(outcome).toBe("stopped");
      return performance.now() - started;
    }

    it("closes a request whose body never finishes once the drain deadline passes", async () => {
      const entered = Promise.withResolvers<void>();
      const m = boundedManager(
        handlerRoute(
          "test",
          "/upload",
          async (request) => {
            entered.resolve();
            // The forced close aborts the body read.
            return new Response(await request.text().catch(() => ""));
          },
          { method: "POST" },
        ),
      );
      await m.start();
      const { closed } = await openHeldRequest(
        m,
        "POST /upload HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: text/plain\r\nContent-Length: 1000\r\n\r\npartial",
        entered.promise,
      );

      expect(await stopWithin(m, 1000)).toBeLessThan(1000);
      expect(m.getStatus().running).toBe(false);
      expect(
        await Promise.race([
          closed.then(() => "closed"),
          Bun.sleep(1000).then(() => "open"),
        ]),
      ).toBe("closed");
    });

    it("treats a handler failing on the forced close as part of the shutdown, not an error", async () => {
      const entered = Promise.withResolvers<void>();
      const logger = createMockLogger();
      const debug = spyOn(logger, "debug");
      const consoleError = spyOn(console, "error").mockImplementation(
        () => undefined,
      );
      const m = boundedManager(
        handlerRoute(
          "test",
          "/upload",
          async (request) => {
            entered.resolve();
            return new Response(await request.text());
          },
          { method: "POST" },
        ),
        logger,
      );
      try {
        await m.start();
        await openHeldRequest(
          m,
          "POST /upload HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 1000\r\n\r\npartial",
          entered.promise,
        );

        await stopWithin(m, 1000);
        await waitUntil(
          () =>
            debug.mock.calls.some(([message]) =>
              String(message).startsWith(
                "Request ended by the shutdown: POST /upload",
              ),
            ),
          "the forced close to reach the handler",
        );

        expect(consoleError).not.toHaveBeenCalled();
      } finally {
        consoleError.mockRestore();
      }
    });

    it("closes a handler that never answers once the drain deadline passes", async () => {
      const entered = Promise.withResolvers<void>();
      const logger = createMockLogger();
      const m = boundedManager(
        handlerRoute("test", "/held", () => {
          entered.resolve();
          return new Promise<Response>(() => undefined);
        }),
        logger,
      );
      await m.start();
      const { closed } = await openHeldRequest(
        m,
        "GET /held HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n",
        entered.promise,
      );

      expect(await stopWithin(m, 1000)).toBeLessThan(1000);
      expect(
        await Promise.race([
          closed.then(() => "closed"),
          Bun.sleep(1000).then(() => "open"),
        ]),
      ).toBe("closed");
      expect(logger.warn).toHaveBeenCalledWith(
        "Webserver drain passed 50ms with 1 request(s) in flight; closing them",
      );
    });

    it("waits for requests that finish inside the drain deadline", async () => {
      const finished = Promise.withResolvers<void>();
      const fake: { stops: (boolean | undefined)[] } = { stops: [] };
      testDir = mkdtempSync(join(tmpdir(), "webserver-drain-"));
      const m = new ServerManager({
        logger: createSilentLogger("test"),
        productionDistDir: testDir,
        sharedImagesDir: testDir,
        productionPort: 0,
        shutdownDrainMs: 5_000,
        serve: (): RunningServer => ({
          port: 1,
          pendingRequests: 1,
          stop: (force?: boolean): Promise<void> => {
            fake.stops.push(force);
            return force ? Promise.resolve() : finished.promise;
          },
        }),
      });
      await m.start();

      const stopping = m.stop();
      finished.resolve();
      await stopping;

      expect(fake.stops).toEqual([false]);
    });

    it("answers requests that arrive while stopping with 503", async () => {
      let fetchHandler: Parameters<ServeFn>[0]["fetch"] | undefined;
      testDir = mkdtempSync(join(tmpdir(), "webserver-drain-"));
      const m = new ServerManager({
        logger: createSilentLogger("test"),
        productionDistDir: testDir,
        sharedImagesDir: testDir,
        productionPort: 0,
        serve: (options): RunningServer => {
          fetchHandler = options.fetch;
          return { port: 1, stop: (): void => undefined };
        },
      });
      await m.start();
      await m.stop();
      if (!fetchHandler) throw new Error("serve was not called");

      const response = await fetchHandler(new Request("http://localhost/"));

      expect(response.status).toBe(503);
      expect(response.headers.get("Connection")).toBe("close");
    });
  });
});
