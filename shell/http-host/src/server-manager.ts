import {
  SITE_BUILD_MANIFEST_PATH,
  DEFAULT_FAVICON_PATH,
  DEFAULT_FAVICON_SVG,
} from "@brains/contracts";
import {
  DEFAULT_SHUTDOWN_DRAIN_MS,
  stopServerWithinDrain,
} from "@brains/utils/drain-server";
import { withDescribedErrors } from "@brains/utils/describe-error";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import {
  DEFAULT_TRUSTED_PROXY,
  isOwnMachineRequest,
  trustsForwardedHost,
  visitorAddress,
  type TrustedProxy,
} from "@brains/utils/network";
import { DEFAULT_MAX_BODY_BYTES, withinBodyLimit } from "./request-body-limit";
import type { RouteToolExecutor } from "./route-tool-executor";
import {
  toOperatorRuntimeReadiness,
  toPublicHealthInfo,
  toPublicOperationalStatus,
  toPublicRuntimeReadiness,
  type OperatorHealthInfo,
  type RuntimeReadiness,
} from "@brains/plugins";
import {
  findHandlerRoute,
  type RegisteredHttpRoute,
  type RegisteredToolHttpRoute,
} from "@brains/plugins/internal/http-routes";
import {
  SITE_SLOT_ATTRIBUTE,
  SitePageResponse,
  type WebRouteTransportContext,
} from "@brains/plugins/contracts/web-routes";
import { resolve, join, sep } from "path";
import { Hono, type Context as HonoContext, type Next as HonoNext } from "hono";
import { serveStatic } from "hono/bun";
import { compress } from "@hono/bun-compress";
import { etag } from "hono/etag";
import { createApiRouteHandler } from "./api-server";
import type { ProxyCheck } from "./proxy-check";

/**
 * The listener's port is taken. An operator's mistake rather than a defect, so
 * it prints as its message alone: boot logs it as an object, and Bun would
 * otherwise print the source lines it was thrown from (from the bundled CLI,
 * kilobytes of minified code) and its cause.
 */
class PortInUseError extends Error {
  constructor(port: number, cause: unknown) {
    super(
      `Port ${port} is already in use, perhaps by another brain. Stop it, or set port in brain.yaml to a free port.`,
      { cause },
    );
    this.name = "PortInUseError";
  }

  [Symbol.for("nodejs.util.inspect.custom")](): string {
    return this.message;
  }
}

/** True if filePath resolves inside dir (or is dir itself). */
export function isPathContained(filePath: string, dir: string): boolean {
  return filePath === dir || filePath.startsWith(dir + sep);
}

export interface ServerManagerOptions {
  logger: Logger;
  hostname?: string;
  previewDistDir?: string;
  previewRequiresLogin?: boolean;
  /** Only an explicit null admits a request to a protected preview. */
  authorizePreview?: (request: Request) => Promise<Response | null | undefined>;
  productionDistDir: string;
  sharedImagesDir: string;
  productionPort: number;
  /**
   * What is in front of the brain, so which header names the visitor.
   * Defaults to {@link DEFAULT_TRUSTED_PROXY}.
   */
  proxy?: TrustedProxy;
  /** Told of every request, to report a proxy that names no visitor. */
  proxyCheck?: Pick<ProxyCheck, "see">;
  /** Returns app metadata for operational diagnostics. */
  getOperationalInfo?: () => Promise<OperatorHealthInfo>;
  /** Whether a request carries an admin's session or access token. */
  isOperator?: (request: Request) => Promise<boolean>;
  /** Returns dependency and resource state for readiness checks. */
  getReadinessData?: () => Promise<RuntimeReadiness>;
  /** Resolve finalized routes when the server starts. Invoked exactly once. */
  getRoutes?: () => readonly RegisteredHttpRoute[];
  /** Runs a plugin API route's tool on its owning plugin. */
  executeTool?: RouteToolExecutor;
  /**
   * Bun.serve idle timeout in seconds. Defaults to {@link WEBSERVER_IDLE_TIMEOUT_SECONDS}.
   */
  idleTimeout?: number;
  /**
   * How long stop() lets requests in flight finish before it closes them.
   * Defaults to {@link DEFAULT_SHUTDOWN_DRAIN_MS}.
   */
  shutdownDrainMs?: number;
  /** Override for `Bun.serve`, for tests. Defaults to `Bun.serve`. */
  serve?: ServeFn;
  /**
   * Seconds a CDN edge may keep a production site page
   * (`CDN-Cache-Control`); browsers then keep it a minute. Absent: no edge
   * directive. Only the site's own files carry it, never a route's response.
   */
  edgeCacheSeconds?: number;
}

const CACHE_IMMUTABLE = "public, max-age=31536000, immutable";
const CACHE_PRODUCTION = "public, max-age=3600";
/** Browsers recheck an edge-cached page within a minute of a purge. */
const CACHE_PRODUCTION_BEHIND_EDGE = "public, max-age=60";

/**
 * A file named by its bytes' hash, as the image optimizer names its resized
 * variants: it never changes, so it may be kept for good. Every other file
 * sits at a URL that keeps its name when its bytes change (an image's
 * original at /images/<id>.<format>, a site's logo or font), so an edge or a
 * browser may keep it only as long as a page.
 */
const CONTENT_ADDRESSED = /\/[0-9a-f]{16}-\d+w\.webp$/;
/** Image files a browser only ever paints. */
const RASTER_IMAGE = /\.(png|jpe?g|webp|gif|avif)$/i;
/**
 * For an image file that is not one of those, an SVG above all: opened by its
 * address it is a document on this origin, so it is sandboxed and its scripts
 * never run with the reader's session. Shown in a page's <img> it is unaffected.
 */
const IMAGE_DOCUMENT_SANDBOX =
  "default-src 'none'; style-src 'unsafe-inline'; sandbox";

function withoutForwardedHost(request: Request): Request {
  const headers = new Headers(request.headers);
  headers.delete("x-forwarded-host");
  return new Request(request, { headers });
}

function resolveConfiguredRoutes(
  options: ServerManagerOptions,
): readonly RegisteredHttpRoute[] {
  return options.getRoutes?.() ?? [];
}

/**
 * Idle timeout (seconds) for the shared Bun server.
 *
 * Streaming routes like the web-chat `POST /api/chat` keep a single response
 * open while the agent runs synchronously (cold model init + tool loop + an
 * uploaded file's full content in the prompt). No bytes flow during that wait,
 * and Bun's default idle timeout is only 10s — which closes the socket on a
 * slow first turn and surfaces to the client as a generic network error.
 * Stream writes do NOT reset Bun's idle timer, so a keepalive heartbeat cannot
 * help; the timeout itself must cover the worst-case turn. 255s is Bun's max.
 */
export const WEBSERVER_IDLE_TIMEOUT_SECONDS = 255;

interface AppOptions {
  distDir: string;
  compress: boolean;
  /** Cache-Control for any response not named by its content's hash */
  defaultCache: string;
  /** CDN-Cache-Control sent beside `defaultCache`, if any */
  edgeCache?: string;
  /**
   * File extensions that must revalidate on every request (no-cache).
   * For assets at stable URLs whose content changes on rebuild (main.css,
   * boot.js) — a max-age lets the CDN edge serve pages against stale
   * styles/scripts for the full window.
   */
  revalidateExtensions?: RegExp;
  healthEndpoint: boolean;
}

/**
 * Manages in-process static file servers for production and preview sites.
 *
 * Runs Hono servers via Bun.serve() directly — no child process.
 * Serves static files with clean URLs, cache headers, image fast-path, and 404s.
 */
/**
 * What this manager needs of a running server: the port it bound and a way to
 * stop it. Bun's Server type is far wider, and asking for all of it meant a
 * test could not stand one in without asserting it was one.
 */
export interface RunningServer {
  readonly port: number | undefined;
  /** Requests in flight, when the server counts them. */
  readonly pendingRequests?: number | undefined;
  stop(closeActiveConnections?: boolean): Promise<void> | void;
}

/** The options this manager passes, and the server it expects back. */
export type ServeFn = (options: {
  hostname?: string;
  port: number;
  idleTimeout: number;
  maxRequestBodySize: number;
  fetch: (
    req: Request,
    server?: {
      requestIP(request: Request): { address: string } | null;
    },
  ) => Promise<Response> | Response;
}) => RunningServer;

export class ServerManager {
  private logger: Logger;
  private options: ServerManagerOptions;
  private routes: readonly RegisteredHttpRoute[] = Object.freeze([]);
  private productionServer: RunningServer | null = null;
  private stopping = false;
  private readonly transport = new WeakMap<Request, WebRouteTransportContext>();
  /** Each health endpoint's last logged problems, so a probe logs a change. */
  private readonly loggedHealthProblems = new Map<string, string>();

  /**
   * The route's site page at its path with the slot filled, keeping the
   * route's status and headers; undefined where the page or its slot is
   * missing, so the route's own page stands.
   */
  private async fillSitePage(
    distDir: string,
    requestPath: string,
    response: SitePageResponse,
  ): Promise<Response | undefined> {
    const slot = response.slot;
    if (!slot) return undefined;
    const path = resolve(distDir, `.${requestPath}`, "index.html");
    if (!isPathContained(path, resolve(distDir))) return undefined;
    const page = Bun.file(path);
    if (!(await page.exists())) return undefined;
    const marker = `<div ${SITE_SLOT_ATTRIBUTE}="${slot.name}"></div>`;
    const html = await page.text();
    if (!html.includes(marker)) return undefined;
    const headers = new Headers(response.headers);
    headers.delete("Content-Length");
    headers.delete("Content-Encoding");
    headers.delete("ETag");
    headers.set("Content-Type", "text/html; charset=utf-8");
    return new Response(
      html.replace(marker, () => slot.html),
      {
        status: response.status,
        headers,
      },
    );
  }

  private isPreviewHost(host: string | null): boolean {
    if (!host) {
      return false;
    }

    const normalizedHost = host.replace(/:\d+$/, "").toLowerCase();
    return /^(?:preview\..+|.+-preview\..+)$/.test(normalizedHost);
  }

  constructor(options: ServerManagerOptions) {
    this.logger = options.logger;
    this.options = {
      ...options,
      productionDistDir: resolve(process.cwd(), options.productionDistDir),
      sharedImagesDir: resolve(process.cwd(), options.sharedImagesDir),
      ...(options.previewDistDir && {
        previewDistDir: resolve(process.cwd(), options.previewDistDir),
      }),
    };
  }

  async start(): Promise<void> {
    if (this.productionServer) {
      this.logger.warn("Webserver already running");
      return;
    }

    this.stopping = false;
    this.routes = Object.freeze([...resolveConfiguredRoutes(this.options)]);

    const productionApp = this.createApp({
      distDir: this.options.productionDistDir,
      compress: true,
      ...(this.options.edgeCacheSeconds
        ? {
            defaultCache: CACHE_PRODUCTION_BEHIND_EDGE,
            edgeCache: `max-age=${this.options.edgeCacheSeconds}`,
          }
        : { defaultCache: CACHE_PRODUCTION }),
      revalidateExtensions: /\.(js|css)$/,
      healthEndpoint: true,
    });
    const previewApp = this.options.previewDistDir
      ? this.createApp({
          distDir: this.options.previewDistDir,
          compress: false,
          defaultCache: "no-cache",
          healthEndpoint: false,
        })
      : undefined;
    const serve = this.options.serve ?? Bun.serve;
    try {
      this.productionServer = serve({
        ...(this.options.hostname ? { hostname: this.options.hostname } : {}),
        port: this.options.productionPort,
        idleTimeout: this.options.idleTimeout ?? WEBSERVER_IDLE_TIMEOUT_SECONDS,
        // The most any route takes; each is then held to its own limit.
        maxRequestBodySize: Math.max(
          DEFAULT_MAX_BODY_BYTES,
          ...this.routes.map((route) =>
            route.kind === "handler" ? (route.maxBodyBytes ?? 0) : 0,
          ),
        ),
        fetch: async (received, server) => {
          // A keep-alive connection can still carry a request after stop()
          // began; it is refused rather than added to the drain.
          if (this.stopping) {
            return new Response("Shutting down", {
              status: 503,
              headers: { Connection: "close", "Retry-After": "5" },
            });
          }
          // Capture Bun's socket peer before routing. Headers are not peer
          // identity; behind the configured proxy one of them names the visitor.
          const remoteAddress = server?.requestIP(received)?.address;
          const proxy = this.options.proxy ?? DEFAULT_TRUSTED_PROXY;
          const visitor = visitorAddress(
            remoteAddress,
            received.headers,
            proxy,
          );
          this.options.proxyCheck?.see(
            remoteAddress,
            visitor,
            received.headers,
          );
          // Routes read the header as the brain's own host; any other peer's
          // copy is the client's to forge.
          const req =
            received.headers.has("x-forwarded-host") &&
            !trustsForwardedHost(remoteAddress, proxy)
              ? withoutForwardedHost(received)
              : received;
          this.transport.set(
            req,
            Object.freeze({
              ...(remoteAddress ? { remoteAddress } : {}),
              ...(visitor ? { visitorAddress: visitor } : {}),
            }),
          );
          const requestPath = new URL(req.url).pathname;
          if (requestPath === "/health" || requestPath.startsWith("/health/")) {
            return productionApp.fetch(req);
          }

          const preview =
            previewApp && this.isPreviewHost(req.headers.get("host"));
          if (preview && this.options.previewRequiresLogin !== false) {
            return this.servePrivatePreview(req, previewApp);
          }
          return (
            (await this.serveImageFastPath(req)) ??
            (preview ? previewApp : productionApp).fetch(req)
          );
        },
      });
    } catch (error) {
      const msg = String(error);
      // Bun 1.4 says "Failed to start server. Is port N in use?"; earlier
      // versions named EADDRINUSE.
      if (
        msg.includes("EADDRINUSE") ||
        msg.includes("address already in use") ||
        /Is port \d+ in use\?/.test(msg)
      ) {
        throw new PortInUseError(this.options.productionPort, error);
      }
      throw error;
    }

    this.logger.info(
      `Production server listening on http://localhost:${this.productionServer.port}`,
    );
  }

  /**
   * Stop admitting requests, let those in flight finish within the drain
   * deadline, then close whatever is still open.
   */
  async stop(): Promise<void> {
    const server = this.productionServer;
    if (server) {
      this.stopping = true;
      try {
        await stopServerWithinDrain(server, {
          drainMs: this.options.shutdownDrainMs ?? DEFAULT_SHUTDOWN_DRAIN_MS,
          logger: this.logger,
          label: "Webserver",
        });
      } finally {
        this.productionServer = null;
      }
    }
    this.logger.debug("Webserver stopped");
  }

  getStatus(): {
    running: boolean;
    productionUrl: string | undefined;
    previewUrl: string | undefined;
  } {
    return {
      running: this.productionServer !== null,
      productionUrl: this.productionServer
        ? `http://localhost:${this.productionServer.port}`
        : undefined,
      previewUrl:
        this.productionServer && this.options.previewDistDir
          ? `http://localhost:${this.productionServer.port}`
          : undefined,
    };
  }

  // ─── App factory ────────────────────────────────────────────────────────

  private createApp(opts: AppOptions): Hono {
    const app = new Hono();
    app.onError((error, c) => {
      // A request the drain deadline closed fails its body read or stream;
      // that is the shutdown working, not a fault of the route.
      if (this.stopping) {
        this.logger.debug(
          `Request ended by the shutdown: ${c.req.method} ${c.req.path}: ${getErrorMessage(error)}`,
        );
        return c.text("Shutting down", 503);
      }
      // Hono's own handling otherwise.
      if ("getResponse" in error) {
        const response = error.getResponse();
        return c.newResponse(response.body, response);
      }
      console.error(withDescribedErrors(error));
      return c.text("Internal Server Error", 500);
    });

    if (opts.healthEndpoint) {
      app.all("/health", (c) => c.notFound());
      app.get("/health/live", (c) =>
        c.json(
          {
            status: "alive",
            checkedAt: new Date().toISOString(),
          },
          200,
        ),
      );
      app.get("/health/ready", async (c) => {
        const readiness = await this.getReadinessData();
        this.logHealthProblems("/health/ready", readiness);
        return c.json(
          (await this.showsOperatorHealth(c.req.raw))
            ? toOperatorRuntimeReadiness(readiness)
            : toPublicRuntimeReadiness(readiness),
          readiness.status === "ready" ? 200 : 503,
        );
      });
      app.get("/health/operate", async (c) => {
        let readiness = await this.getReadinessData();
        let info: OperatorHealthInfo | undefined;
        if (this.options.getOperationalInfo) {
          try {
            info = await this.options.getOperationalInfo();
          } catch (error) {
            readiness = {
              ...readiness,
              operationalStatus: "degraded",
              checks: [
                ...readiness.checks,
                {
                  name: "app-info",
                  status: "unhealthy",
                  message: getErrorMessage(error),
                },
              ],
            };
          }
        }
        this.logHealthProblems("/health/operate", readiness);
        return c.json(
          (await this.showsOperatorHealth(c.req.raw))
            ? {
                ...toOperatorRuntimeReadiness(readiness),
                ...(info && { app: info }),
              }
            : {
                ...toPublicOperationalStatus(readiness),
                ...(info && { app: toPublicHealthInfo(info) }),
              },
          readiness.operationalStatus === "operational" ? 200 : 503,
        );
      });
    }

    app.use("/*", async (c, next) => {
      const dynamicResponse = await this.handleDynamicRoute(c, opts);
      if (dynamicResponse) {
        return dynamicResponse;
      }

      return next();
    });

    if (opts.compress) {
      app.use("/*", compress());
    }
    app.use("/*", etag());

    app.use("/*", async (c, next) => {
      await next();
      // A miss is never kept: an immutable 404 for an icon or an image would
      // hide the file for a year once it exists. A handler that set its own
      // caching keeps it.
      if (c.res.status >= 400) {
        c.header("Cache-Control", "no-cache");
      } else if (c.res.headers.has("Cache-Control")) {
        return;
      } else if (opts.revalidateExtensions?.test(c.req.path)) {
        c.header("Cache-Control", "no-cache");
      } else if (CONTENT_ADDRESSED.test(c.req.path)) {
        c.header("Cache-Control", CACHE_IMMUTABLE);
      } else {
        c.header("Cache-Control", opts.defaultCache);
        if (opts.edgeCache) c.header("CDN-Cache-Control", opts.edgeCache);
      }
    });

    // The site build commits its internal manifest into the generation the
    // active pointer resolves to. Block that file explicitly without rejecting
    // legitimate public dot paths such as `/.well-known/agent-card.json` or a
    // site-package verification asset.
    app.use("/*", async (c, next) => {
      if (c.req.path === SITE_BUILD_MANIFEST_PATH) return c.notFound();
      return next();
    });

    app.use("/*", this.createCleanUrlMiddleware(opts.distDir));
    app.use("/*", serveStatic({ root: opts.distDir }));
    // Every brain is a light: an output without an icon of its own gets the
    // lantern, at a day's caching since the output may bring one later.
    app.get(DEFAULT_FAVICON_PATH, (c) =>
      c.body(DEFAULT_FAVICON_SVG, 200, {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=86400",
      }),
    );

    app.notFound(async (c) => {
      const notFoundFile = Bun.file(join(opts.distDir, "404.html"));
      if (await notFoundFile.exists()) {
        return c.html(await notFoundFile.text(), 404);
      }
      return c.text("Not Found", 404);
    });

    return app;
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /**
   * Whether a health answer carries the queue, memory and process figures: to
   * a request made on this machine, as the predeploy backup reads the queue
   * from inside the container, and to an admin. Accounts are read only for a
   * request that brings a credential, and a failure there answers as to
   * anyone, so a probe never depends on them.
   */
  private async showsOperatorHealth(request: Request): Promise<boolean> {
    const peer = this.transport.get(request)?.remoteAddress;
    if (isOwnMachineRequest(peer, request.headers)) return true;
    if (!request.headers.has("cookie") && !request.headers.has("authorization"))
      return false;
    try {
      return (await this.options.isOperator?.(request)) ?? false;
    } catch (error) {
      this.logger.warn("Could not read who asks for the brain's health", {
        error: getErrorMessage(error),
      });
      return false;
    }
  }

  /**
   * The health answers carry statuses and figures only; the messages,
   * details and circuit reasons they leave out go to the log. Logged when an endpoint's problems change, not on every probe.
   */
  private logHealthProblems(
    endpoint: string,
    readiness: RuntimeReadiness,
  ): void {
    const checks = readiness.checks.filter(
      (check) => check.status !== "healthy",
    );
    const openCircuits = readiness.resources.projection.openCircuits;
    const signature = JSON.stringify([
      checks.map(({ name, status, message }) => [name, status, message]),
      openCircuits.map(({ projectionId, reason }) => [projectionId, reason]),
    ]);
    const previous = this.loggedHealthProblems.get(endpoint);
    if (signature === previous) return;
    this.loggedHealthProblems.set(endpoint, signature);
    if (checks.length > 0 || openCircuits.length > 0) {
      this.logger.warn(`${endpoint} reports problems`, {
        status: readiness.status,
        operationalStatus: readiness.operationalStatus,
        checks,
        openCircuits,
      });
    } else if (previous !== undefined) {
      this.logger.info(`${endpoint} reports no problems`);
    }
  }

  private async getReadinessData(): Promise<RuntimeReadiness> {
    if (!this.options.getReadinessData) {
      return {
        status: "ready",
        operationalStatus: "degraded",
        checkedAt: new Date().toISOString(),
        checks: [],
        resources: this.getUnavailableResourceSignals(),
      };
    }

    try {
      return await this.options.getReadinessData();
    } catch (error) {
      return {
        status: "not_ready",
        operationalStatus: "degraded",
        checkedAt: new Date().toISOString(),
        checks: [
          {
            name: "runtime-readiness",
            status: "unhealthy",
            message: getErrorMessage(error),
          },
        ],
        resources: this.getUnavailableResourceSignals(),
      };
    }
  }

  private getUnavailableResourceSignals(): RuntimeReadiness["resources"] {
    const memory = process.memoryUsage();
    return {
      memory: {
        rssBytes: memory.rss,
        heapUsedBytes: memory.heapUsed,
        heapTotalBytes: memory.heapTotal,
      },
      fileDescriptors: null,
      processes: { total: null, zombies: null },
      queue: null,
      projection: {
        initialized: false,
        trackedRoots: 0,
        openCircuits: [],
      },
      worker: {
        total: 0,
        active: 0,
        stale: 0,
        latestHeartbeatAgeMs: null,
      },
    };
  }

  private async handleDynamicRoute(
    c: HonoContext,
    opts: AppOptions,
  ): Promise<Response | null> {
    const requestMethod = c.req.method.toUpperCase();
    const requestPath = c.req.path;

    const handlerRoute = findHandlerRoute(
      this.routes,
      requestMethod,
      requestPath,
    );
    // HEAD on a path only a GET route serves is answered as GET is, without
    // the body: a link checker sees what a browser would.
    if (!handlerRoute && requestMethod === "HEAD") {
      const getRoute = findHandlerRoute(this.routes, "GET", requestPath);
      if (getRoute && (opts.healthEndpoint || getRoute.preview === true)) {
        if (getRoute.sharedHostAdmission === "deny")
          return c.text("Unauthorized", 401);
        const transport = this.transport.get(c.req.raw);
        const answered = await getRoute.handler(
          new Request(c.req.raw, { method: "GET" }),
          transport,
        );
        return new Response(null, {
          status: answered.status,
          headers: answered.headers,
        });
      }
    }
    if (handlerRoute) {
      if (!opts.healthEndpoint && handlerRoute.preview !== true) return null;
      if (handlerRoute.sharedHostAdmission === "deny") {
        return c.text("Unauthorized", 401);
      }
      const transport = this.transport.get(c.req.raw);
      const response = await withinBodyLimit(
        c.req.raw,
        handlerRoute.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES,
        (request) => handlerRoute.handler(request, transport),
      );
      if (response instanceof SitePageResponse && response.slot) {
        return (
          (await this.fillSitePage(opts.distDir, requestPath, response)) ??
          response
        );
      }
      if (
        requestMethod === "GET" &&
        response instanceof SitePageResponse &&
        response.status === 200
      ) {
        const path = resolve(opts.distDir, `.${requestPath}`, "index.html");
        if (isPathContained(path, resolve(opts.distDir))) {
          const page = Bun.file(path);
          if (await page.exists()) {
            const headers = new Headers(response.headers);
            // The policy names the standalone page's own scripts. The site's
            // page holds whatever its owner put there: embeds, analytics.
            headers.delete("Content-Security-Policy");
            headers.delete("Content-Length");
            headers.delete("Content-Encoding");
            headers.delete("ETag");
            headers.set("Content-Type", "text/html; charset=utf-8");
            return new Response(page, { headers });
          }
        }
      }
      return response;
    }

    // Preview opt-in applies only to handler routes, never the tool API surface.
    if (!opts.healthEndpoint) return null;

    const toolRoute = this.routes.find(
      (route): route is RegisteredToolHttpRoute =>
        route.kind === "tool" &&
        route.fullPath === requestPath &&
        route.method === requestMethod,
    );
    if (toolRoute) {
      if (toolRoute.sharedHostAdmission === "deny") {
        return c.text("Unauthorized", 401);
      }
      if (!this.options.executeTool) {
        return c.text("HTTP tool route unavailable", 500);
      }
      return createApiRouteHandler(
        {
          pluginId: toolRoute.ownerPluginId,
          fullPath: toolRoute.fullPath,
          definition: toolRoute.definition,
        },
        this.options.executeTool,
        this.transport.get(c.req.raw),
      )(c);
    }

    return null;
  }

  private async servePrivatePreview(
    req: Request,
    app: Hono,
  ): Promise<Response> {
    // Check before even the shared image fast path or the preview's 404 page.
    let result: Response | null | undefined;
    try {
      result = await this.options.authorizePreview?.(req);
    } catch (error) {
      this.logger.warn("Preview session check failed", {
        error: getErrorMessage(error),
      });
    }
    if (result === null) {
      result = (await this.serveImageFastPath(req)) ?? (await app.fetch(req));
    }
    result ??= new Response("Preview login unavailable", { status: 503 });
    // A handler or image may otherwise opt into a public, immutable cache.
    const response = new Response(result.body, result);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.delete("CDN-Cache-Control");
    return response;
  }

  private async serveImageFastPath(req: Request): Promise<Response | null> {
    let url: URL;
    try {
      url = new URL(req.url);
    } catch {
      return null;
    }
    if (!url.pathname.startsWith("/images/")) return null;

    // The preview cache can contain drafts and obsolete files. Production
    // follows the same active generation as its pages, never that cache.
    const imagesDir =
      this.options.previewDistDir && this.isPreviewHost(req.headers.get("host"))
        ? this.options.sharedImagesDir
        : join(this.options.productionDistDir, "images");
    const fileName = url.pathname.slice("/images/".length);
    const filePath = resolve(imagesDir, fileName);
    if (!isPathContained(filePath, imagesDir)) return null;

    const file = Bun.file(filePath);
    if (!(await file.exists())) return null;

    return new Response(file, {
      headers: {
        "Cache-Control": CONTENT_ADDRESSED.test(url.pathname)
          ? CACHE_IMMUTABLE
          : CACHE_PRODUCTION,
        "X-Content-Type-Options": "nosniff",
        ...(!RASTER_IMAGE.test(url.pathname) && {
          "Content-Security-Policy": IMAGE_DOCUMENT_SANDBOX,
        }),
      },
    });
  }

  private createCleanUrlMiddleware(
    distDir: string,
  ): (c: HonoContext, next: HonoNext) => Promise<void | Response> {
    return async (c: HonoContext, next: HonoNext): Promise<void | Response> => {
      const path = c.req.path;
      if (path.includes(".") || path === "/") {
        await next();
        return;
      }

      const indexPath = resolve(distDir, `.${path}`, "index.html");
      if (!isPathContained(indexPath, distDir)) {
        await next();
        return;
      }

      const indexFile = Bun.file(indexPath);
      if (await indexFile.exists()) {
        return c.html(await indexFile.text());
      }
      const htmlPath = resolve(distDir, `.${path}.html`);
      if (isPathContained(htmlPath, distDir)) {
        const htmlFile = Bun.file(htmlPath);
        if (await htmlFile.exists()) {
          return c.html(await htmlFile.text());
        }
      }

      await next();
    };
  }
}
