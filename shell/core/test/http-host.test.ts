import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { migrateConversations } from "@brains/conversation-service/migrate";
import { migrateEntities } from "@brains/entity-service/migrate";
import { migrateJobQueue } from "@brains/job-queue/migrate";
import type {
  Plugin,
  PluginCapabilities,
  WebRouteDefinition,
} from "@brains/plugins";
import type { AuthPrincipal } from "@brains/contracts";
import type { StaticSiteOutput } from "@brains/plugins/internal/http-host";
import { createMockAuthBackend } from "@brains/plugins/test";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import type { BootMode } from "../src/initialization/shellBootloader";
import type { ShellRuntimeOptions } from "../src/runtime-process-role";
import { Shell, type ShellDependencies } from "../src/shell";
import type { ShellConfigInput } from "../src/config";
import { createTestShellConfig } from "./helpers/test-config";
import { createMockEmbeddingService } from "@brains/entity-service/test";

const dependencies: Partial<ShellDependencies> = {
  logger: createSilentLogger("http-host-test"),
  embeddingService: createMockEmbeddingService(),
};

function freePort(): number {
  const listener = Bun.listen({
    hostname: "127.0.0.1",
    port: 0,
    socket: { data() {} },
  });
  const { port } = listener;
  listener.stop(true);
  return port;
}

/** Whether something accepts connections on the port. */
async function isListening(port: number): Promise<boolean> {
  try {
    await fetch(`http://127.0.0.1:${port}/health/live`, {
      signal: AbortSignal.timeout(1_000),
    });
    return true;
  } catch {
    // A refused connection is the answer, not a failure.
    return false;
  }
}

/** The message a boot fails with; empty when it does not fail. */
async function bootError(shell: Shell): Promise<string> {
  try {
    await shell.initialize();
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function writeFile(path: string, contents: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}

function routePlugin(path: string): Plugin {
  return {
    id: "route-owner",
    packageName: "@test/route-owner",
    type: "service",
    version: "1.0.0",
    register: async (): Promise<PluginCapabilities> => ({
      tools: [],
      resources: [],
    }),
    getWebRoutes: (): WebRouteDefinition[] => [
      {
        path,
        public: true,
        handler: (): Response => new Response("from the route"),
      },
    ],
  };
}

function siteBuilderPlugin(id: string, output: StaticSiteOutput): Plugin {
  return {
    id,
    packageName: `@test/${id}`,
    type: "service",
    version: "1.0.0",
    register: async (): Promise<PluginCapabilities> => ({
      tools: [],
      resources: [],
    }),
    getStaticSiteOutput: (): StaticSiteOutput => output,
  };
}

describe("the shell's HTTP host", () => {
  let testDirectory: { dir: string; cleanup: () => Promise<void> };
  let shell: Shell | undefined;
  let port: number;

  beforeEach(async () => {
    testDirectory = await createTestDirectory();
    port = freePort();
    await Promise.all([
      migrateEntities({ url: `file:${testDirectory.dir}/test.db` }),
      migrateJobQueue({ url: `file:${testDirectory.dir}/test-jobs.db` }),
      migrateConversations({ url: `file:${testDirectory.dir}/test-conv.db` }),
      migrateRuntimeState({
        url: `file:${testDirectory.dir}/test-runtime-state.db`,
      }),
    ]);
  });

  afterEach(async () => {
    await shell?.shutdown();
    shell = undefined;
    await testDirectory.cleanup();
  });

  function dist(name: string): string {
    return join(testDirectory.dir, "dist", name);
  }

  function config(
    http: NonNullable<ShellConfigInput["http"]>,
    overrides: Partial<ShellConfigInput> = {},
  ): ShellConfigInput {
    return createTestShellConfig(testDirectory.dir, {
      http: {
        port,
        productionDistDir: dist("site-production"),
        previewDistDir: dist("site-preview"),
        sharedImagesDir: dist("images"),
        ...http,
      },
      ...overrides,
    });
  }

  it("serves nothing and reports no HTTP surface unless enabled", async () => {
    shell = Shell.createFresh(
      config({ enabled: false }, { plugins: [routePlugin("/hello")] }),
      dependencies,
    );
    await shell.initialize();

    expect(shell.servesHttp()).toBe(false);
    expect(await isListening(port)).toBe(false);
    expect(
      (await shell.getAppInfo()).daemons.map(({ name }) => name),
    ).not.toContain("webserver:webserver");
  });

  it("listens on its configured port and serves the finalized routes", async () => {
    shell = Shell.createFresh(
      config({ enabled: true }, { plugins: [routePlugin("/hello")] }),
      dependencies,
    );
    await shell.initialize();

    expect(shell.servesHttp()).toBe(true);
    const response = await fetch(`http://127.0.0.1:${port}/hello`);
    expect(await response.text()).toBe("from the route");
    expect((await fetch(`http://127.0.0.1:${port}/health/live`)).status).toBe(
      200,
    );
  });

  it("names its visitors behind Cloudflare and Kamal's proxy with nothing set, and warns behind a proxy it was not told about", async () => {
    const seen: Array<string | undefined> = [];
    const visitors: Plugin = {
      ...routePlugin("/who"),
      getWebRoutes: (): WebRouteDefinition[] => [
        {
          path: "/who",
          public: true,
          handler: (_request, transport): Response => {
            seen.push(transport?.visitorAddress);
            return new Response("seen");
          },
        },
      ],
    };
    shell = Shell.createFresh(
      config(
        { enabled: true },
        { plugins: [visitors], siteBaseUrl: "brain.example.test" },
      ),
      dependencies,
    );
    await shell.initialize();
    const visit = (headers: Record<string, string>): Promise<Response> =>
      // This test's own connection stands for the proxy's: both are private.
      fetch(`http://127.0.0.1:${port}/who`, {
        headers: { Host: "brain.example.test", ...headers },
      });
    const reported = async (): Promise<unknown> => {
      const readiness = await shell?.getRuntimeReadiness();
      return {
        operationalStatus: readiness?.operationalStatus,
        status: readiness?.checks.find(
          ({ name }) => name === "shell:visitor-address",
        )?.status,
      };
    };
    const before = await reported();
    expect(before).toMatchObject({ status: undefined });

    await visit({
      "CF-Connecting-IP": "203.0.113.5",
      "X-Forwarded-For": "172.68.10.20",
      "X-Forwarded-Proto": "https",
    });
    expect(seen).toEqual(["203.0.113.5"]);
    expect(await reported()).toEqual(before);

    await visit({ "X-Forwarded-For": "203.0.113.5" });
    expect(seen.at(-1)).toBe("::ffff:127.0.0.1");
    // A warning, so a deploy that looks at the health still goes out.
    expect(await reported()).toEqual({ ...Object(before), status: "warning" });
  });

  it("shows the health figures to an admin's session or MCP token only", async () => {
    shell = Shell.createFresh(config({ enabled: true }), dependencies);
    await shell.initialize();
    const principal = (
      permissionLevel: "admin" | "trusted",
    ): AuthPrincipal => ({
      userId: `usr_${permissionLevel}`,
      personId: `person_${permissionLevel}`,
      displayName: permissionLevel,
      role: permissionLevel,
      status: "active",
      permissionLevel,
      isAnchor: false,
    });
    shell.getAuthRegistry().bindBackend(
      createMockAuthBackend({
        resolveSession: async (request) => {
          const cookie = request.headers.get("cookie");
          return cookie === "admin" || cookie === "trusted"
            ? principal(cookie)
            : undefined;
        },
        resolveBearerGrant: async (request) =>
          request.headers.get("authorization")?.startsWith("Bearer ")
            ? {
                principal: principal("admin"),
                token: {
                  subject: "usr_admin",
                  issuer: "https://brain.example.test",
                  audience: undefined,
                  claims: {},
                  scope:
                    request.headers.get("authorization")?.slice(7).split(" ") ??
                    [],
                },
              }
            : undefined,
      }),
    );

    const shows = async (headers: Record<string, string>): Promise<boolean> => {
      const response = await fetch(`http://127.0.0.1:${port}/health/ready`, {
        headers: { Host: "brain.example.test", ...headers },
      });
      return (await response.text()).includes("resources");
    };
    expect(await shows({})).toBe(false);
    expect(await shows({ Cookie: "admin" })).toBe(true);
    expect(await shows({ Cookie: "trusted" })).toBe(false);
    expect(await shows({ Authorization: "Bearer mcp" })).toBe(true);
    expect(await shows({ Authorization: "Bearer other" })).toBe(false);
  });

  it.each([
    ["127.0.0.1", true],
    ["::1", true],
    ["0.0.0.0", false],
    ["::", false],
    ["127.example.com", false],
  ] as const)(
    "reports whether the HTTP listener is bound only to loopback: %s",
    (hostname, local) => {
      shell = Shell.createFresh(
        config({ enabled: true, hostname }),
        dependencies,
      );
      expect(shell.servesHttpOnLoopbackOnly()).toBe(local);
    },
  );

  it("reports its daemon as the webserver, right after the shell's own", async () => {
    shell = Shell.createFresh(config({ enabled: true }), dependencies);
    await shell.initialize();

    const daemons = (await shell.getAppInfo()).daemons;
    const names = daemons.map(({ name }) => name);
    const host = daemons.find(({ name }) => name === "webserver:webserver");
    expect(host).toMatchObject({
      pluginId: "webserver",
      status: "running",
      health: {
        status: "healthy",
        message: `Production: http://localhost:${port}, Preview: http://localhost:${port}`,
        details: {
          preview: true,
          production: true,
          previewUrl: `http://localhost:${port}`,
          productionUrl: `http://localhost:${port}`,
        },
      },
    });
    const shellDaemons = names.filter((name) => name.startsWith("shell:"));
    expect(names.slice(0, shellDaemons.length + 1)).toEqual([
      ...shellDaemons,
      "webserver:webserver",
    ]);
  });

  it("names the public site and preview URLs in its health when the brain has a domain", async () => {
    shell = Shell.createFresh(
      config({ enabled: true }, { siteBaseUrl: "brain.example.test" }),
      dependencies,
    );
    await shell.initialize();

    const host = (await shell.getAppInfo()).daemons.find(
      ({ name }) => name === "webserver:webserver",
    );
    expect(host?.health?.message).toBe(
      "Production: https://brain.example.test, Preview: https://preview.brain.example.test",
    );
  });

  it("advertises the site and its preview as the webserver", async () => {
    shell = Shell.createFresh(
      config({ enabled: true }, { siteBaseUrl: "brain.example.test" }),
      dependencies,
    );
    await shell.initialize({ mode: "register-only" });

    expect(
      shell.listEndpoints().filter(({ pluginId }) => pluginId === "webserver"),
    ).toEqual([
      {
        pluginId: "webserver",
        label: "Site",
        url: "https://brain.example.test",
        priority: 10,
        visibility: "public",
      },
      {
        pluginId: "webserver",
        label: "Preview",
        url: "https://preview.brain.example.test",
        priority: 20,
        visibility: "admin",
      },
    ]);
    expect(
      shell
        .listInteractions()
        .filter(({ pluginId }) => pluginId === "webserver")
        .map(({ id, href, kind }) => ({ id, href, kind })),
    ).toEqual([
      { id: "site", href: "https://brain.example.test", kind: "human" },
      {
        id: "preview",
        href: "https://preview.brain.example.test",
        kind: "admin",
      },
    ]);
  });

  it("advertises no preview when preview is off, and nothing without a domain", async () => {
    shell = Shell.createFresh(
      config(
        { enabled: true, preview: false },
        { siteBaseUrl: "brain.example.test" },
      ),
      dependencies,
    );
    await shell.initialize({ mode: "register-only" });
    expect(
      shell
        .listEndpoints()
        .filter(({ pluginId }) => pluginId === "webserver")
        .map(({ label }) => label),
    ).toEqual(["Site"]);
    await shell.shutdown();

    shell = Shell.createFresh(config({ enabled: true }), dependencies);
    await shell.initialize({ mode: "register-only" });
    expect(
      shell.listEndpoints().filter(({ pluginId }) => pluginId === "webserver"),
    ).toEqual([]);
  });

  const nonServingBoots: Array<{
    name: string;
    mode?: BootMode;
    runtimeOptions?: ShellRuntimeOptions;
    servesHttp: boolean;
  }> = [
    { name: "register-only", mode: "register-only", servesHttp: true },
    { name: "startup-check", mode: "startup-check", servesHttp: true },
    {
      name: "worker",
      runtimeOptions: { processRole: "worker" },
      servesHttp: false,
    },
  ];
  for (const boot of nonServingBoots) {
    it(`opens no listener and creates no placeholder in a ${boot.name} boot`, async () => {
      shell = Shell.createFresh(
        config({ enabled: true }, { plugins: [routePlugin("/hello")] }),
        dependencies,
        boot.runtimeOptions,
      );
      await shell.initialize(boot.mode ? { mode: boot.mode } : undefined);

      expect(shell.servesHttp()).toBe(boot.servesHttp);
      expect(await isListening(port)).toBe(false);
      expect(existsSync(dist("site-production"))).toBe(false);
      expect(existsSync(dist("site-preview"))).toBe(false);
    });
  }

  it("serves a placeholder page from fresh production and preview directories", async () => {
    shell = Shell.createFresh(config({ enabled: true }), dependencies);
    await shell.initialize();

    expect(existsSync(join(dist("site-production"), "index.html"))).toBe(true);
    expect(existsSync(join(dist("site-preview"), "index.html"))).toBe(true);
    const page = await fetch(`http://127.0.0.1:${port}/index.html`);
    expect(page.status).toBe(200);
  });

  it("creates no preview directory when preview is off", async () => {
    shell = Shell.createFresh(
      config({ enabled: true, preview: false }),
      dependencies,
    );
    await shell.initialize();

    expect(existsSync(dist("site-production"))).toBe(true);
    expect(existsSync(dist("site-preview"))).toBe(false);
  });

  it("checks the current browser session on every preview request and preserves the return path", async () => {
    shell = Shell.createFresh(config({ enabled: true }), dependencies);
    writeFile(join(dist("site-preview"), "draft/index.html"), "Not published");
    await shell.initialize();
    const path = "/draft?part=a%26b&view=print";
    const preview = (cookie: string): Promise<Response> =>
      fetch(`http://127.0.0.1:${port}${path}`, {
        headers: { host: "preview.localhost", cookie },
        redirect: "manual",
      });
    expect((await preview("session=active")).status).toBe(503);
    const unbind = shell.getAuthRegistry().bindBackend(
      createMockAuthBackend({
        authorizePreview: async (request) => {
          if (request.headers.get("cookie") === "session=active") return null;
          const url = new URL(request.url);
          return new Response(`Login for ${url.pathname}${url.search}`, {
            status: 303,
          });
        },
      }),
    );
    const login = await preview("session=expired");
    expect(login.status).toBe(303);
    expect(await login.text()).toBe(`Login for ${path}`);
    expect(await (await preview("session=active")).text()).toBe(
      "Not published",
    );
    unbind();
    expect((await preview("session=active")).status).toBe(503);
  });

  it("serves the site where the site builder writes it", async () => {
    const output: StaticSiteOutput = {
      productionOutputDir: join(testDirectory.dir, "built", "production"),
      previewOutputDir: join(testDirectory.dir, "built", "preview"),
      sharedImagesDir: join(testDirectory.dir, "built", "images"),
    };
    writeFile(join(output.productionOutputDir, "about/index.html"), "prod");
    writeFile(join(output.previewOutputDir, "about/index.html"), "preview");
    writeFile(join(output.productionOutputDir, "images/pic.webp"), "image");
    writeFile(join(output.sharedImagesDir, "pic.webp"), "preview image");
    shell = Shell.createFresh(
      createTestShellConfig(testDirectory.dir, {
        http: { enabled: true, port, previewRequiresLogin: false },
        plugins: [siteBuilderPlugin("site-builder", output)],
      }),
      dependencies,
    );
    await shell.initialize();

    const base = `http://127.0.0.1:${port}`;
    expect(await (await fetch(`${base}/about`)).text()).toBe("prod");
    expect(
      await (
        await fetch(`${base}/about`, { headers: { host: "preview.localhost" } })
      ).text(),
    ).toBe("preview");
    expect(await (await fetch(`${base}/images/pic.webp`)).text()).toBe("image");
  });

  it("refuses a preview image directory exposed under the production site", async () => {
    shell = Shell.createFresh(
      config({
        enabled: true,
        sharedImagesDir: join(dist("site-production"), "images"),
      }),
      dependencies,
    );
    expect(await bootError(shell)).toContain("sharedImagesDir");
    expect(await isListening(port)).toBe(false);
  });

  it("accepts explicit directories that name the builder's own", async () => {
    const output: StaticSiteOutput = {
      productionOutputDir: dist("site-production"),
      previewOutputDir: dist("site-preview"),
      sharedImagesDir: dist("images"),
    };
    shell = Shell.createFresh(
      config(
        { enabled: true },
        {
          plugins: [siteBuilderPlugin("site-builder", output)],
        },
      ),
      dependencies,
    );
    await shell.initialize();

    expect(await isListening(port)).toBe(true);
  });

  it("refuses an explicit directory the site builder does not write, before listening", async () => {
    shell = Shell.createFresh(
      config(
        { enabled: true },
        {
          plugins: [
            siteBuilderPlugin("site-builder", {
              productionOutputDir: join(testDirectory.dir, "elsewhere"),
              previewOutputDir: dist("site-preview"),
              sharedImagesDir: dist("images"),
            }),
          ],
        },
      ),
      dependencies,
    );

    expect(await bootError(shell)).toContain(
      `http.productionDistDir "${dist("site-production")}" is not where "site-builder" writes the production site ("${join(testDirectory.dir, "elsewhere")}")`,
    );
    expect(await isListening(port)).toBe(false);
  });

  it("refuses two plugins that each write the site", async () => {
    const output: StaticSiteOutput = {
      productionOutputDir: dist("site-production"),
      previewOutputDir: dist("site-preview"),
      sharedImagesDir: dist("images"),
    };
    shell = Shell.createFresh(
      config(
        { enabled: true },
        {
          plugins: [
            siteBuilderPlugin("first-builder", output),
            siteBuilderPlugin("second-builder", output),
          ],
        },
      ),
      dependencies,
    );

    expect(await bootError(shell)).toContain(
      'Two plugins write the site the HTTP host serves: "first-builder" and "second-builder"',
    );
  });

  it("releases its port when the shell shuts down", async () => {
    shell = Shell.createFresh(config({ enabled: true }), dependencies);
    await shell.initialize();
    expect(await isListening(port)).toBe(true);

    await shell.shutdown();
    shell = undefined;

    expect(await isListening(port)).toBe(false);
  });

  it("names a port another process holds", async () => {
    const holder = Bun.serve({ port, fetch: () => new Response("held") });
    try {
      shell = Shell.createFresh(config({ enabled: true }), dependencies);
      expect(await bootError(shell)).toContain(
        `Port ${port} is already in use, perhaps by another brain. Stop it, or set port in brain.yaml to a free port.`,
      );
    } finally {
      await holder.stop(true);
    }
  });
});
