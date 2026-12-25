import { PLUGIN_CHANNELS } from "@brains/contracts";
import { createMockMCPService } from "@brains/mcp-service/test";
import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import { McpServer } from "@modelcontextprotocol/server";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createMcpPlugin } from "./mcp-plugin";
import type { Plugin, WebRouteDefinition } from "@brains/plugins";
import {
  FatalPluginConfigurationError,
  PermissionService,
} from "@brains/plugins";
import {
  createMockAuthBackend,
  createPluginHarness,
} from "@brains/plugins/test";
import {
  MCPService,
  type IMCPService,
  type MCPProtocolMode,
  type ToolVisibility,
} from "@brains/mcp-service";
import { createSilentLogger } from "@brains/test-utils";

function routesOf(plugin: Plugin): WebRouteDefinition[] {
  return "getWebRoutes" in plugin && typeof plugin.getWebRoutes === "function"
    ? plugin.getWebRoutes()
    : [];
}

describe("MCPInterface", () => {
  let harness: ReturnType<typeof createPluginHarness>;

  function installMockHttpTransport(): {
    permissionLevels: string[];
    protocolModes: string[];
  } {
    const mcpServer = new McpServer({ name: "test-server", version: "1.0.0" });
    const permissionLevels: string[] = [];
    const protocolModes: string[] = [];
    const calls = {
      permissionLevels,
      protocolModes,
    };
    const mockTransport: IMCPService = {
      ...createMockMCPService(),
      getMcpServer: (): McpServer => mcpServer,
      createMcpServer: (): McpServer =>
        new McpServer({ name: "test-server", version: "1.0.0" }),
      setPermissionLevel: (level): void => {
        calls.permissionLevels.push(level);
      },
      setProtocolMode: (mode): void => {
        calls.protocolModes.push(mode);
      },
    };

    harness.getMockShell().getMCPService = (): IMCPService => mockTransport;
    return calls;
  }

  function serveHttp(): void {
    harness.getMockShell().serveHttp();
  }

  function serveWithOAuth(): void {
    serveHttp();
    harness
      .getMockShell()
      .getAuthRegistry()
      .bindBackend(createMockAuthBackend());
  }

  beforeEach(() => {
    harness = createPluginHarness({
      logger: createSilentLogger("mcp-test"),
    });
  });

  afterEach(async () => {
    await harness.getMockShell().getDaemonRegistry().stopPlugin("mcp");
  });

  describe("initialization", () => {
    it("should create instance with default config", () => {
      const plugin = createMcpPlugin();
      expect(plugin.id).toBe("mcp");
      expect(plugin.packageName).toBe("@brains/mcp");
    });

    it("should create instance with stdio transport", () => {
      const plugin = createMcpPlugin({ transport: "stdio" });
      expect(plugin.id).toBe("mcp");
    });

    it("should create instance with http transport", () => {
      const plugin = createMcpPlugin({
        transport: "http",
      });
      expect(plugin.id).toBe("mcp");
    });
  });

  describe("protocol-only registration", () => {
    it.each(["http", "stdio"] as const)(
      "registers the same protocol without hosting %s",
      async (transport) => {
        const calls = installMockHttpTransport();
        const hosted = createMcpPlugin({ transport });
        const protocol = hosted.createProtocolPlugin();
        const capabilities = await harness.installPlugin(protocol);

        expect(capabilities.tools.map((tool) => tool.name)).toEqual([
          "chat",
          "confirm",
        ]);
        expect(protocol.id).toBe("mcp");
        expect(routesOf(protocol)).toEqual([]);
        expect(harness.getMockShell().getDaemonRegistry().getAll()).toEqual([]);
        expect(harness.getMockShell().listEndpoints()).toEqual([]);
        expect(harness.getMockShell().listInteractions()).toEqual([]);
        expect(calls.protocolModes).toEqual(["basic"]);
        expect(calls.permissionLevels).toEqual([]);
        // Protocol-only registration does not change the original host config.
        const hostHarness = createPluginHarness({
          logger: createSilentLogger("mcp-test"),
        });
        hostHarness.getMockShell().serveHttp();
        hostHarness
          .getMockShell()
          .getAuthRegistry()
          .bindBackend(createMockAuthBackend());
        await hostHarness.installPlugin(hosted);
        expect(routesOf(hosted)).toHaveLength(transport === "http" ? 5 : 0);
      },
    );

    it("preserves protocol mode without carrying HTTP authentication or routes", async () => {
      const calls = installMockHttpTransport();
      const protocol = createMcpPlugin({
        transport: "http",
        mode: "debug",
        authToken: "host-only-secret",
      }).createProtocolPlugin();
      await harness.installPlugin(protocol);
      expect(calls.protocolModes).toEqual(["debug"]);
      expect(routesOf(protocol)).toEqual([]);
      expect(harness.getMockShell().getDaemonRegistry().getAll()).toEqual([]);
    });
  });

  describe("shared web routes", () => {
    it("should expose shared-host routes for HTTP transport", async () => {
      serveWithOAuth();
      const plugin = createMcpPlugin({ transport: "http" });
      await harness.installPlugin(plugin);

      const routes = routesOf(plugin);
      expect(routes).toHaveLength(5);
      expect(routes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: "/status", method: "GET" }),
          expect.objectContaining({ path: "/mcp", method: "GET" }),
          expect.objectContaining({ path: "/mcp", method: "POST" }),
          expect.objectContaining({ path: "/mcp", method: "DELETE" }),
          expect.objectContaining({ path: "/mcp", method: "OPTIONS" }),
        ]),
      );
    });

    it("should expose no shared-host routes for stdio transport", async () => {
      const plugin = createMcpPlugin({ transport: "stdio" });
      await harness.installPlugin(plugin);
      expect(routesOf(plugin)).toEqual([]);
    });

    it("should proxy shared-host status route to the MCP HTTP transport", async () => {
      installMockHttpTransport();
      serveHttp();

      const plugin = createMcpPlugin({
        transport: "http",
        authToken: "test-token",
      });
      await harness.installPlugin(plugin);
      await harness.getMockShell().getDaemonRegistry().startPlugin("mcp");

      const route = routesOf(plugin).find(
        (candidate) => candidate.path === "/status",
      );

      expect(route).toBeDefined();
      if (!route) {
        throw new Error("Expected MCP status route");
      }

      const response = await route.handler(new Request("http://brain/status"));
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toEqual({ status: "ok", protocol: "stateless" });
    });
  });

  describe("registration", () => {
    it("should register with stdio transport and admin permissions", async () => {
      const plugin = createMcpPlugin({ transport: "stdio" });

      const capabilities = await harness.installPlugin(plugin);

      expect(plugin.id).toBe("mcp");
      expect(capabilities).toBeDefined();
      expect(capabilities.tools.map((tool) => tool.name)).toEqual([
        "chat",
        "confirm",
      ]);
      // Resources are provided by system plugin, not MCP interface
      expect(capabilities.resources).toHaveLength(0);
    });

    it("should register with http transport and admin permissions", async () => {
      serveWithOAuth();
      const plugin = createMcpPlugin({ transport: "http" });

      const capabilities = await harness.installPlugin(plugin);

      expect(plugin.id).toBe("mcp");
      expect(capabilities).toBeDefined();
      expect(capabilities.tools.map((tool) => tool.name)).toEqual([
        "chat",
        "confirm",
      ]);
      expect(capabilities.resources).toHaveLength(0);
    });
  });

  describe("lifecycle", () => {
    // Routes for each transport are covered under "shared web routes"; these
    // cover the endpoint the transport advertises, which stdio has none of.
    it("advertises no MCP endpoint on stdio transport", async () => {
      const plugin = createMcpPlugin({ transport: "stdio" });

      await harness.installPlugin(plugin);

      expect(
        harness
          .getMockShell()
          .listInteractions()
          .map((interaction) => interaction.id),
      ).not.toContain("mcp");
    });

    it("advertises the /mcp endpoint on http transport", async () => {
      serveWithOAuth();
      const plugin = createMcpPlugin({ transport: "http" });

      await harness.installPlugin(plugin);

      expect(
        harness
          .getMockShell()
          .listInteractions()
          .map((interaction) => interaction.id),
      ).toContain("mcp");
    });
  });

  describe("daemon management", () => {
    it("should create daemon for lifecycle management", async () => {
      const plugin = createMcpPlugin({ transport: "stdio" });

      await harness.installPlugin(plugin);

      // Verify the plugin has daemon support through its type
      expect(plugin.type).toBe("interface");
    });

    it("should pass the configured protocol mode to the MCP transport", async () => {
      const calls = installMockHttpTransport();
      serveHttp();
      const plugin = createMcpPlugin({
        transport: "http",
        authToken: "test-token",
        mode: "debug",
      });

      await harness.installPlugin(plugin);
      await harness.getMockShell().getDaemonRegistry().startPlugin("mcp");

      expect(calls.protocolModes).toEqual(["debug"]);
      expect(calls.permissionLevels).toEqual(["admin"]);
    });

    async function connectOAuthClient(
      mode: MCPProtocolMode,
      era: "legacy" | "modern",
      caller: { level: ToolVisibility },
    ): Promise<Client> {
      serveHttp();
      const shell = harness.getMockShell();
      const service = MCPService.createFresh(
        shell.getMessageBus(),
        createSilentLogger(),
      );
      shell.getMCPService = (): MCPService => service;
      harness.setAgentService({
        ...shell.getAgentService(),
        chat: async (_message, _conversation, context) => ({
          text: context?.userPermissionLevel ?? "missing",
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        }),
      });
      shell.getAuthRegistry().bindBackend(
        createMockAuthBackend({
          resolveBearerGrant: async () => ({
            token: {
              subject: "operator",
              issuer: "https://brain.example",
              audience: undefined,
              scope: ["mcp"],
              claims: {},
            },
            principal: {
              userId: "operator",
              personId: "person",
              displayName: "Operator",
              role: caller.level,
              status: "active",
              permissionLevel: caller.level,
              isAnchor: false,
            },
          }),
        }),
      );
      const plugin = createMcpPlugin({ transport: "http", mode });
      const { tools } = await harness.installPlugin(plugin);
      for (const tool of tools) service.registerTool(plugin.id, tool);
      service.registerTool("system", {
        name: "system_list",
        description: "List",
        visibility: "public",
        inputSchema: {},
        handler: async () => ({ success: true, data: [] }),
      });
      shell
        .getMessageBus()
        .subscribe(PLUGIN_CHANNELS.toolExecute("system"), async () => ({
          success: true,
          data: { success: true, data: [] },
        }));
      service.registerResource("system", {
        name: "types",
        uri: "entity://types",
        handler: async () => ({
          contents: [{ uri: "entity://types", text: "note" }],
        }),
      });
      service.registerResourceTemplate("system", {
        name: "detail",
        uriTemplate: "entity://note/{id}",
        handler: async ({ id }) => ({
          contents: [{ uri: `entity://note/${id}`, text: "detail" }],
        }),
      });
      service.registerPrompt("system", {
        name: "show",
        visibility: "public",
        args: {},
        handler: async () => ({ messages: [] }),
      });
      await shell.getDaemonRegistry().startPlugin("mcp");
      const route = routesOf(plugin).find(
        ({ method, path }) => method === "POST" && path === "/mcp",
      );
      if (!route) throw new Error("Missing MCP route");
      const client = new Client(
        { name: "oauth-test", version: "1" },
        {
          versionNegotiation: {
            mode: era === "modern" ? { pin: "2026-07-28" } : "legacy",
          },
        },
      );
      await client.connect(
        new StreamableHTTPClientTransport(
          new URL("https://brain.example/mcp"),
          {
            requestInit: { headers: { Authorization: "Bearer test" } },
            fetch: async (url, init): Promise<Response> =>
              route.handler(new Request(url, init)),
          },
        ),
      );
      return client;
    }

    it.each([
      ["basic", "legacy"],
      ["basic", "modern"],
      ["debug", "legacy"],
      ["debug", "modern"],
    ] as const)(
      "enforces %s access per OAuth request over %s HTTP, including after a downgrade",
      async (mode, era) => {
        const caller: { level: ToolVisibility } = { level: "admin" };
        const client = await connectOAuthClient(mode, era, caller);
        try {
          const refresh = { cacheMode: "refresh" } as const;
          const names = async (): Promise<string[]> =>
            (await client.listTools({}, refresh)).tools
              .map(({ name }) => name)
              .sort();
          const raw = { name: "system_list", arguments: {} };
          const uris = ["entity://types", "entity://note/1"];
          const prompt = { name: "show", arguments: {} };
          for (const level of ["admin", "trusted", "public"] as const) {
            caller.level = level;
            const chat = await client.callTool({
              name: "chat",
              arguments: { message: "What is my role?" },
            });
            expect(chat.structuredContent).toMatchObject({
              success: true,
              data: { text: level },
            });
            if (mode === "debug" && level === "admin") {
              expect(await names()).toEqual(["chat", "confirm", "system_list"]);
              expect((await client.callTool(raw)).structuredContent).toEqual({
                success: true,
                data: [],
              });
              expect(
                (await client.listResources()).resources.map((r) => r.uri),
              ).toEqual(["entity://types"]);
              expect(
                (await client.listResourceTemplates()).resourceTemplates.map(
                  (t) => t.uriTemplate,
                ),
              ).toEqual(["entity://note/{id}"]);
              expect(
                (await client.listPrompts()).prompts.map((p) => p.name),
              ).toEqual(["show"]);
              for (const uri of uris) {
                expect(
                  (await client.readResource({ uri }, refresh)).contents,
                ).toHaveLength(1);
              }
              expect((await client.getPrompt(prompt)).messages).toEqual([]);
              continue;
            }
            // Use known names before refreshing the private discovery cache.
            await expect(client.callTool(raw)).rejects.toThrow(
              "Tool system_list not found",
            );
            for (const uri of uris) {
              await expect(
                client.readResource({ uri }, refresh),
              ).rejects.toThrow("Method not found");
            }
            await expect(client.getPrompt(prompt)).rejects.toThrow(
              "Method not found",
            );
            expect(await names()).toEqual(["chat", "confirm"]);
            // Send the discovery requests even when the SDK would return empty lists locally.
            for (const method of [
              "resources/list",
              "resources/templates/list",
              "prompts/list",
            ] as const) {
              await expect(
                client.request({ method, params: {} }),
              ).rejects.toThrow("Method not found");
            }
          }
        } finally {
          await client.close();
        }
      },
    );

    it("refuses HTTP without authentication before exposing shared-host routes", async () => {
      installMockHttpTransport();
      serveHttp();
      const plugin = createMcpPlugin({ transport: "http" });
      const result = await harness
        .installPlugin(plugin)
        .then(() =>
          harness.getMockShell().getDaemonRegistry().startPlugin("mcp"),
        )
        .catch((error: unknown) => error);
      expect(result).toBeInstanceOf(FatalPluginConfigurationError);
      expect(result).toHaveProperty(
        "message",
        expect.stringContaining("auth-service"),
      );
      expect(result).toHaveProperty(
        "message",
        expect.stringContaining("http.hostname"),
      );
      expect(routesOf(plugin)).toEqual([]);
    });

    it("takes a tool call of up to 4 MB, past the host's default", async () => {
      installMockHttpTransport();
      serveHttp();
      harness.getMockShell().servesHttpOnLoopbackOnly = (): boolean => true;
      const plugin = createMcpPlugin({ transport: "http" });
      await harness.installPlugin(plugin);
      expect(
        routesOf(plugin).flatMap(({ path, method, maxBodyBytes }) =>
          maxBodyBytes ? [[method, path, maxBodyBytes]] : [],
        ),
      ).toEqual([["POST", "/mcp", 4 * 1024 * 1024]]);
    });

    it("accepts only direct loopback calls on an explicitly loopback-only listener", async () => {
      installMockHttpTransport();
      serveHttp();
      harness.getMockShell().servesHttpOnLoopbackOnly = (): boolean => true;
      const plugin = createMcpPlugin({ transport: "http" });
      await harness.installPlugin(plugin);
      await harness.getMockShell().getDaemonRegistry().startPlugin("mcp");
      const status = routesOf(plugin).find((route) => route.path === "/status");
      if (!status) throw new Error("Missing status route");
      const local = new Request("http://127.0.0.1:8080/status");
      const peer = { remoteAddress: "127.0.0.1" };
      expect((await status.handler(local, peer)).status).toBe(200);
      expect((await status.handler(local)).status).toBe(403);
      expect(
        (await status.handler(local, { remoteAddress: "192.0.2.1" })).status,
      ).toBe(403);
      expect(
        (
          await status.handler(
            new Request("https://brain.example/status"),
            peer,
          )
        ).status,
      ).toBe(403);
      for (const headers of [
        new Headers({ origin: "https://brain.example" }),
        new Headers({ "x-forwarded-for": "192.0.2.1" }),
        new Headers({ forwarded: "for=192.0.2.1" }),
      ]) {
        expect(
          (await status.handler(new Request(local.url, { headers }), peer))
            .status,
        ).toBe(403);
      }
    });

    it.each(["trusted", "public"] as const)(
      "refuses debug startup for a %s stdio identity",
      async (level) => {
        const calls = installMockHttpTransport();
        harness.setPermissionService(
          new PermissionService({
            rules: [{ pattern: "mcp:stdio", level }],
          }),
        );
        await harness.installPlugin(
          createMcpPlugin({ transport: "stdio", mode: "debug" }),
        );
        await expect(
          harness.getMockShell().getDaemonRegistry().startPlugin("mcp"),
        ).rejects.toThrow("MCP debug mode requires admin permissions");
        expect(calls.protocolModes).toEqual([]);
      },
    );

    it("should reject debug mode for unauthenticated HTTP transport", async () => {
      installMockHttpTransport();
      serveHttp();
      harness.getMockShell().servesHttpOnLoopbackOnly = (): boolean => true;
      const plugin = createMcpPlugin({
        transport: "http",
        mode: "debug",
      });

      await harness.installPlugin(plugin);

      const startPromise = Promise.resolve(
        harness.getMockShell().getDaemonRegistry().startPlugin("mcp"),
      );

      await startPromise.then(
        () => {
          throw new Error("Expected MCP debug startup to fail");
        },
        (error: unknown) => {
          expect(error).toBeInstanceOf(Error);
          if (!(error instanceof Error)) {
            throw error;
          }
          expect(error.message).toContain(
            "MCP debug mode requires authenticated HTTP transport",
          );
        },
      );
    });

    describe("static bearer token", () => {
      function createProductionHarness(): ReturnType<
        typeof createPluginHarness
      > {
        harness = createPluginHarness({
          logger: createSilentLogger("mcp-test"),
          production: true,
        });
        serveHttp();
        return harness;
      }

      it("is refused by a production brain with a boot-fatal error", async () => {
        const productionHarness = createProductionHarness();
        const plugin = createMcpPlugin({
          transport: "http",
          authToken: "static-token",
        });

        const refusal = await productionHarness.installPlugin(plugin).then(
          () => undefined,
          (error: unknown) => error,
        );

        expect(refusal).toBeInstanceOf(FatalPluginConfigurationError);
        expect(refusal).toHaveProperty(
          "message",
          "MCP static bearer token (plugins.mcp.authToken / MCP_AUTH_TOKEN) is for local development only; a production brain refuses it. Remove it and connect MCP clients through OAuth with passkeys.",
        );
      });

      it("leaves a production brain with OAuth verification booting", async () => {
        const productionHarness = createProductionHarness();
        productionHarness
          .getMockShell()
          .getAuthRegistry()
          .bindBackend(createMockAuthBackend());
        const plugin = createMcpPlugin({ transport: "http" });

        const capabilities = await productionHarness.installPlugin(plugin);

        expect(capabilities.tools.map((tool) => tool.name)).toEqual([
          "chat",
          "confirm",
        ]);
      });

      it("keeps working outside production", async () => {
        serveHttp();
        const plugin = createMcpPlugin({
          transport: "http",
          authToken: "static-token",
        });

        const capabilities = await harness.installPlugin(plugin);

        expect(capabilities.tools.map((tool) => tool.name)).toEqual([
          "chat",
          "confirm",
        ]);
      });
    });

    it("should require the brain to serve HTTP for http transport", async () => {
      const plugin = createMcpPlugin({
        transport: "http",
        authToken: "test-token",
      });

      return expect(harness.installPlugin(plugin)).rejects.toThrow(
        "MCP HTTP transport requires the brain to serve HTTP (http.enabled)",
      );
    });
  });
});
