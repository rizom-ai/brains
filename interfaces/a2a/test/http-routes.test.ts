import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import type { FetchFn } from "../src/client";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthService, authServicePlugin } from "@brains/auth-service";
import type { AgentResponse } from "@brains/plugins";
import { keyFingerprint, signRequest } from "@brains/http-signatures";
import { createPluginHarness } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { PermissionService } from "@brains/templates";
import type { Plugin } from "@brains/plugins";
import { createA2APlugin, resolvePublicHost, routeOf } from "./a2a-plugin";
import { A2A_MAX_REQUEST_BYTES } from "../src/request-body";

describe("A2A HTTP routes", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  const tempDirs: string[] = [];

  function serveHttp(): void {
    harness.getMockShell().serveHttp();
  }

  beforeEach(() => {
    harness = createPluginHarness({
      logger: createSilentLogger("a2a-test"),
    });
  });

  afterEach(async () => {
    await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
    await harness.getMockShell().getDaemonRegistry().stopPlugin("auth-service");
    await harness.reset();
    await Promise.all(
      tempDirs
        .splice(0)
        .map((dir) => rm(dir, { recursive: true, force: true })),
    );
  });

  async function tempStorageDir(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), "brains-a2a-auth-"));
    tempDirs.push(dir);
    return dir;
  }

  async function signedA2ARequest(
    body: unknown,
    signer: AuthService,
    options: {
      bodyOverride?: string;
      signingUrl?: string;
      requestUrl?: string;
      headers?: Record<string, string>;
    } = {},
  ): Promise<Request> {
    const bodyText = JSON.stringify(body);
    const headers = new Headers({
      "Content-Type": "application/json",
      ...options.headers,
    });
    const signingKey = await signer.getA2ASigningKey();
    const signingUrl = options.signingUrl ?? "http://brain/a2a";
    await signRequest(
      {
        method: "POST",
        url: signingUrl,
        headers,
        body: bodyText,
      },
      signingKey.privateJwk,
      signingKey.keyId,
    );

    return new Request(options.requestUrl ?? signingUrl, {
      method: "POST",
      headers,
      body: options.bodyOverride ?? bodyText,
    });
  }

  function a2aPostRoute(plugin: Plugin): ReturnType<typeof routeOf> {
    return routeOf(plugin, "POST", "/a2a");
  }

  it("rejects legacy bearer-token trust config", () => {
    const legacyConfig = {
      trustedTokens: { token: "remote.example" },
    };

    expect(() =>
      // @ts-expect-error a removed key, refused as brain.yaml may still carry it
      createA2APlugin(legacyConfig),
    ).toThrow(/trustedTokens legacy config is no longer supported/);
  });

  it("takes a request of up to 2 MB, past the host's default", async () => {
    serveHttp();
    const plugin = createA2APlugin({});
    await harness.installPlugin(plugin);

    expect(routeOf(plugin, "POST", "/a2a").maxBodyBytes).toBe(
      A2A_MAX_REQUEST_BYTES,
    );
  });

  it("returns a helpful 405 for GET /a2a", async () => {
    serveHttp();
    const plugin = createA2APlugin({});
    await harness.installPlugin(plugin);

    const route = (plugin.getWebRoutes?.() ?? []).find(
      (candidate) => candidate.path === "/a2a" && candidate.method === "GET",
    );

    expect(route).toBeDefined();
    if (!route) {
      throw new Error("Expected A2A GET route");
    }

    const response = await route.handler(new Request("http://brain/a2a"));

    expect(response.status).toBe(405);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(response.headers.get("Access-Control-Allow-Methods")).toBe(
      "GET, POST, OPTIONS",
    );
    expect(response.headers.get("Access-Control-Allow-Headers")).toBe(
      "Content-Type, Signature, Signature-Input, Content-Digest, Date",
    );
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const body = await response.json();
    expect(body).toEqual({
      error: "Use POST with JSON-RPC 2.0 requests.",
      agentCard: "/.well-known/agent-card.json",
    });
  });

  it("answers a request whose body is cut off with 400, logging no error", async () => {
    serveHttp();
    const plugin = createA2APlugin({});
    await harness.installPlugin(plugin);
    const consoleError = spyOn(console, "error").mockImplementation(
      () => undefined,
    );
    try {
      // What a stopping host's forced close leaves a body read with.
      const body = new ReadableStream<Uint8Array>({
        pull: (controller): void => {
          controller.error(
            new DOMException("The connection was closed.", "AbortError"),
          );
        },
      });

      const response = await a2aPostRoute(plugin).handler(
        new Request("http://brain/a2a", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        }),
      );

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        jsonrpc: "2.0",
        error: { code: -32700, message: "Request body could not be read" },
        id: null,
      });
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it("registers without HTTP in tool-only mode", async () => {
    const plugin = createA2APlugin({});

    const capabilities = await harness.installPlugin(plugin);

    expect(capabilities.tools.map((tool) => tool.name)).toContain("agent_call");
    expect(plugin.getWebRoutes?.() ?? []).toEqual([]);
  });

  it("aborts active turns when the A2A daemon stops", async () => {
    serveHttp();
    let receivedSignal: AbortSignal | undefined;
    let markStarted: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const response: AgentResponse = {
      text: "unused",
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    };
    const agentService = {
      chat: async (
        _message: string,
        _conversationId: string,
        _context?: unknown,
        signal?: AbortSignal,
      ): Promise<AgentResponse> => {
        receivedSignal = signal;
        markStarted?.();
        return new Promise<AgentResponse>(() => {});
      },
      confirmPendingAction: async (): Promise<AgentResponse> => response,
      invalidateAgent: (): void => {},
    };
    harness.getMockShell().setAgentService(agentService);

    const plugin = createA2APlugin({});
    await harness.installPlugin(plugin);
    const daemons = harness.getMockShell().getDaemonRegistry();
    await daemons.startPlugin("a2a");

    const route = a2aPostRoute(plugin);
    const httpResponse = await route.handler(
      new Request("http://brain/a2a", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "message/send",
          params: {
            message: {
              kind: "message",
              messageId: "shutdown-test",
              role: "user",
              parts: [{ kind: "text", text: "Hello" }],
            },
          },
        }),
      }),
    );
    expect(httpResponse.status).toBe(200);
    await started;

    await daemons.stopPlugin("a2a");
    expect(receivedSignal?.aborted).toBe(true);
  });

  it("exposes shared-host routes for agent card and a2a", async () => {
    serveHttp();
    const plugin = createA2APlugin({});
    await harness.installPlugin(plugin);

    const routes = plugin.getWebRoutes?.() ?? [];
    expect(routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "/.well-known/agent-card.json",
          method: "GET",
        }),
        expect.objectContaining({ path: "/a2a", method: "GET" }),
        expect.objectContaining({ path: "/a2a", method: "POST" }),
        expect.objectContaining({ path: "/a2a", method: "OPTIONS" }),
      ]),
    );
  });

  it("signs agent_call requests when auth service is active", async () => {
    await harness.installPlugin(
      authServicePlugin({
        storageDir: await tempStorageDir(),
        issuer: "https://local.example",
      }),
    );
    const capturedHeaders: Record<string, string>[] = [];
    const fetchFn: FetchFn = async (input, init) => {
      const url = String(input);
      if (url.includes(".well-known/agent-card.json")) {
        return new Response(
          JSON.stringify({
            name: "Remote",
            url: "https://remote.example.com/a2a",
          }),
        );
      }

      const headers: Record<string, string> = {};
      if (init?.headers instanceof Headers) {
        init.headers.forEach((value, key) => {
          headers[key] = value;
        });
      } else if (init?.headers) {
        Object.assign(headers, init.headers);
      }
      capturedHeaders.push(headers);

      return new Response(
        `data: ${JSON.stringify({
          result: {
            status: {
              state: "completed",
              message: { parts: [{ kind: "text", text: "ok" }] },
            },
            final: true,
          },
        })}\n\n`,
        { headers: { "Content-Type": "text/event-stream" } },
      );
    };

    const plugin = createA2APlugin(
      {},
      { fetch: fetchFn, resolveHostname: resolvePublicHost },
    );
    const capabilities = await harness.installPlugin(plugin);
    const tool = capabilities.tools.find(
      (candidate) => candidate.name === "agent_call",
    );
    if (!tool) throw new Error("Expected agent_call tool");

    const result = await tool.handler(
      { agent: "remote.example.com", message: "hello" },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test" },
      },
    );

    expect(result).toHaveProperty("success", true);
    expect(capturedHeaders).toHaveLength(1);
    expect(capturedHeaders[0]?.["authorization"]).toBeUndefined();
    expect(capturedHeaders[0]?.["signature-input"]).toContain(
      'keyid="https://local.example/.well-known/jwks.json#',
    );
    expect(capturedHeaders[0]?.["signature"]).toStartWith("sig1=:");
    expect(capturedHeaders[0]?.["content-digest"]).toStartWith("sha-256=:");
  });

  it("leaves outbound requests unsigned when the auth issuer is local", async () => {
    await harness.installPlugin(
      authServicePlugin({
        storageDir: await tempStorageDir(),
        issuer: "http://localhost:8080",
      }),
    );
    const capturedHeaders: Record<string, string>[] = [];
    const fetchFn: FetchFn = async (input, init) => {
      const url = String(input);
      if (url.includes(".well-known/agent-card.json")) {
        return Response.json({
          name: "Remote",
          url: "https://remote.example.com/a2a",
        });
      }

      const headers = Object.fromEntries(new Headers(init?.headers));
      capturedHeaders.push(headers);
      if (headers["signature"]) {
        return new Response("Invalid HTTP signature", { status: 401 });
      }

      return new Response(
        `data: ${JSON.stringify({
          result: {
            status: {
              state: "completed",
              message: { parts: [{ kind: "text", text: "ok" }] },
            },
            final: true,
          },
        })}\n\n`,
        { headers: { "Content-Type": "text/event-stream" } },
      );
    };

    const plugin = createA2APlugin(
      {},
      { fetch: fetchFn, resolveHostname: resolvePublicHost },
    );
    const capabilities = await harness.installPlugin(plugin);
    const tool = capabilities.tools.find(
      (candidate) => candidate.name === "agent_call",
    );
    if (!tool) throw new Error("Expected agent_call tool");

    const result = await tool.handler(
      { agent: "remote.example.com", message: "hello" },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test" },
      },
    );

    expect(result).toHaveProperty("success", true);
    expect(capturedHeaders).toHaveLength(1);
    expect(capturedHeaders[0]?.["signature"]).toBeUndefined();
    expect(capturedHeaders[0]?.["signature-input"]).toBeUndefined();
  });

  it("verifies reverse-proxied signed requests against the external URL", async () => {
    serveHttp();
    await harness.installPlugin(
      authServicePlugin({
        storageDir: await tempStorageDir(),
        issuer: "https://local.example",
      }),
    );

    let capturedLevel = "";
    let capturedIsAnchor: boolean | undefined;
    harness.setPermissionService(
      new PermissionService({ anchors: ["a2a:remote.example"] }),
    );
    harness.setAgentService({
      chat: async (_message, _conversationId, context) => {
        capturedLevel = context?.userPermissionLevel ?? "public";
        capturedIsAnchor = context?.isAnchor;
        return {
          text: "ok",
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        };
      },
      confirmPendingAction: async () => ({
        text: "ok",
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      }),
      invalidateAgent: () => {},
    });

    const remoteAuth = new AuthService({
      storageDir: await tempStorageDir(),
      issuer: "https://remote.example",
    });
    const remoteJwks = await remoteAuth.getJwks();
    const remotePublicKey = remoteJwks.keys.find((key) => key.alg === "EdDSA");
    if (!remotePublicKey) {
      throw new Error("Expected remote A2A public key");
    }
    const localAuth = harness.getMockShell().getAuthRegistry().get();
    if (!(localAuth instanceof AuthService)) {
      throw new Error("Expected active auth service");
    }
    await localAuth.grantA2APeerTrust({
      domain: "remote.example",
      keyFingerprint: keyFingerprint(remotePublicKey),
      grantedLevel: "trusted",
    });

    const plugin = createA2APlugin(
      {},
      {
        fetch: async (): Promise<Response> => Response.json(remoteJwks),
        resolveHostname: resolvePublicHost,
      },
    );
    await harness.installPlugin(plugin);
    const response = await a2aPostRoute(plugin).handler(
      await signedA2ARequest(
        {
          jsonrpc: "2.0",
          id: 1,
          method: "message/send",
          params: {
            message: {
              kind: "message",
              messageId: "msg-1",
              role: "user",
              parts: [{ kind: "text", text: "hello" }],
            },
          },
        },
        remoteAuth,
        {
          signingUrl: "https://local.example/a2a",
          requestUrl: "http://localhost:8080/a2a",
          headers: {
            host: "local.example",
            "x-forwarded-proto": "https",
          },
        },
      ),
    );

    expect(response.status).toBe(200);
    expect(capturedLevel).toBe("trusted");
    expect(capturedIsAnchor).toBe(true);
  });

  it("rejects signed inbound requests with a bad digest", async () => {
    serveHttp();
    const remoteAuth = new AuthService({
      storageDir: await tempStorageDir(),
      issuer: "https://remote.example",
    });
    const remoteJwks = await remoteAuth.getJwks();
    const plugin = createA2APlugin(
      {},
      {
        fetch: async (): Promise<Response> => Response.json(remoteJwks),
        resolveHostname: resolvePublicHost,
      },
    );
    await harness.installPlugin(plugin);

    const response = await a2aPostRoute(plugin).handler(
      await signedA2ARequest(
        { jsonrpc: "2.0", id: 1, method: "message/send", params: {} },
        remoteAuth,
        {
          bodyOverride: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "message/send",
            params: { tampered: true },
          }),
        },
      ),
    );

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body).toEqual({ error: "Invalid HTTP signature" });
  });

  it("refuses a signature whose key is at a non-public address, without fetching it", async () => {
    serveHttp();
    const remoteAuth = new AuthService({
      storageDir: await tempStorageDir(),
      issuer: "https://10.0.0.5",
    });
    const remoteJwks = await remoteAuth.getJwks();
    let fetched = 0;
    const plugin = createA2APlugin(
      {},
      {
        fetch: async (): Promise<Response> => {
          fetched++;
          return Response.json(remoteJwks);
        },
        resolveHostname: resolvePublicHost,
      },
    );
    await harness.installPlugin(plugin);

    const response = await a2aPostRoute(plugin).handler(
      await signedA2ARequest(
        { jsonrpc: "2.0", id: 1, method: "message/send", params: {} },
        remoteAuth,
      ),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Invalid HTTP signature" });
    expect(fetched).toBe(0);
  });

  it("answers 413 to a body over the request limit, before reading the caller", async () => {
    serveHttp();
    let chats = 0;
    harness.setAgentService({
      chat: async () => {
        chats += 1;
        return {
          text: "ok",
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        };
      },
      confirmPendingAction: async () => ({
        text: "ok",
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      }),
      invalidateAgent: () => {},
    });
    const plugin = createA2APlugin({});
    await harness.installPlugin(plugin);

    const response = await a2aPostRoute(plugin).handler(
      new Request("http://brain/a2a", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "message/send",
          params: {
            message: {
              kind: "message",
              role: "user",
              parts: [
                { kind: "text", text: "x".repeat(A2A_MAX_REQUEST_BYTES) },
              ],
            },
          },
        }),
      }),
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({
      error: { message: "Request body is too large" },
    });
    expect(chats).toBe(0);
  });

  it("adds cors headers to the agent card route", async () => {
    serveHttp();
    const plugin = createA2APlugin({});
    await harness.installPlugin(plugin);

    const route = (plugin.getWebRoutes?.() ?? []).find(
      (candidate) =>
        candidate.path === "/.well-known/agent-card.json" &&
        candidate.method === "GET",
    );

    expect(route).toBeDefined();
    if (!route) {
      throw new Error("Expected A2A agent card route");
    }

    const response = await route.handler(
      new Request("http://brain/.well-known/agent-card.json"),
    );

    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});
