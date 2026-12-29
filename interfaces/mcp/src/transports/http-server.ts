import {
  type InterfaceRuntime,
  type ToolVisibility,
  ToolVisibilitySchema,
} from "@brains/sdk/internal/interface-runtime";
import { timingSafeEqual } from "node:crypto";
import {
  createMcpHandler,
  type AuthInfo,
  type McpHttpHandler,
} from "@modelcontextprotocol/server";
import type { ActorRef } from "@brains/contracts";
import type { Logger } from "@brains/utils/logger";
import type { TransportLogger } from "./types";
import { adaptLogger, createConsoleLogger } from "./types";
import { withHeaders } from "@brains/utils/http-response";

export interface VerifiedBearerToken {
  subject: string;
  scope?: string[];
  permissionLevel?: ToolVisibility;
  isAnchor?: boolean;
  actor?: ActorRef;
  displayName?: string;
}

export interface AuthConfig {
  disabled?: boolean;
  token?: string | undefined;
  verifyBearerToken?: (
    request: Request,
  ) => Promise<VerifiedBearerToken | undefined>;
  requiredScopes?: string[];
}

export interface StreamableHTTPServerConfig {
  logger?: Logger | TransportLogger;
  auth?: AuthConfig;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, MCP-Session-Id, MCP-Protocol-Version, Last-Event-ID, Mcp-Method, Mcp-Name",
  "Access-Control-Allow-Private-Network": "true",
  "X-Content-Type-Options": "nosniff",
} as const;

function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const proto = forwardedProto?.split(",")[0]?.trim();
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");

  if (!host) return url.origin;
  return `${proto ?? url.protocol.replace(":", "")}://${host}`;
}

/**
 * Stateless MCP HTTP handler, mounted on the brain's own web server: it
 * opens no port of its own.
 *
 * Authentication is resolved for every request before the SDK handler runs.
 * The handler then builds a fresh permission-scoped MCP server from the live
 * registry, so protocol clients cannot retain stale capabilities across
 * registry or permission changes.
 */
export class StreamableHTTPServer {
  private mcpHandler: McpHttpHandler | null = null;
  private readonly config: StreamableHTTPServerConfig;
  private readonly logger: TransportLogger;
  private readonly authConfig: AuthConfig;

  constructor(config: StreamableHTTPServerConfig = {}) {
    this.config = config;
    this.logger = this.config.logger
      ? adaptLogger(this.config.logger)
      : createConsoleLogger();
    this.authConfig = config.auth ?? {};

    if (
      !this.authConfig.disabled &&
      !this.authConfig.token &&
      !this.authConfig.verifyBearerToken
    ) {
      throw new Error(
        "MCP HTTP transport requires an auth token or bearer token verifier. " +
          "Configure OAuth verification, or for local development set MCP_AUTH_TOKEN or pass auth: { disabled: true }.",
      );
    }
  }

  public static createFresh(
    config?: StreamableHTTPServerConfig,
  ): StreamableHTTPServer {
    return new StreamableHTTPServer(config);
  }

  private withCors(response: Response): Response {
    return withHeaders(response, CORS_HEADERS);
  }

  private createJsonResponse(data: unknown, status = 200): Response {
    return this.withCors(
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  }

  private createTextResponse(body: string, status = 200): Response {
    return this.withCors(
      new Response(body, {
        status,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      }),
    );
  }

  private getAuthErrorResponse(
    message: string,
    status = 401,
    wwwAuthenticate?: string,
  ): Response {
    const response = this.createJsonResponse(
      {
        jsonrpc: "2.0",
        error: {
          code: -32001,
          message,
        },
        id: null,
      },
      status,
    );

    if (!wwwAuthenticate) {
      return response;
    }

    const headers = new Headers(response.headers);
    headers.set("WWW-Authenticate", wwwAuthenticate);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  private getBearerChallenge(
    request: Request,
    params: Record<string, string> = {},
  ): string {
    // Static-token mode rejects OAuth-issued JWTs, so advertising the OAuth
    // resource metadata would direct clients into a flow this server cannot accept.
    const entries = {
      ...(this.authConfig.token
        ? {}
        : {
            resource_metadata: `${requestOrigin(request)}/.well-known/oauth-protected-resource`,
          }),
      ...params,
    };
    const serialized = Object.entries(entries)
      .map(([key, value]) => `${key}="${escapeChallengeValue(value)}"`)
      .join(", ");
    return `Bearer ${serialized}`;
  }

  private async authenticate(
    request: Request,
  ): Promise<Response | AuthInfo | null> {
    const pathname = new URL(request.url).pathname;

    if (
      pathname === "/status" ||
      (pathname === "/mcp" && request.method === "OPTIONS")
    ) {
      return null;
    }

    if (this.authConfig.disabled) {
      return null;
    }

    const authHeader = request.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      this.logger.warn("Authentication failed: Missing Bearer token");
      return this.getAuthErrorResponse(
        "Unauthorized: Bearer token required",
        401,
        this.getBearerChallenge(request, { realm: "mcp" }),
      );
    }

    if (this.authConfig.token) {
      const token = authHeader.substring(7);
      if (!constantTimeEquals(token, this.authConfig.token)) {
        this.logger.warn("Authentication failed: Invalid token");
        return this.getAuthErrorResponse(
          "Unauthorized: Invalid token",
          401,
          this.getBearerChallenge(request, { error: "invalid_token" }),
        );
      }

      this.logger.debug("Authentication successful");
      return {
        token,
        clientId: "static-token-client",
        scopes: this.authConfig.requiredScopes ?? [],
        extra: {
          subject: "static-token-operator",
          permissionLevel: "admin",
          isAnchor: false,
          actor: { kind: "service", serviceId: "mcp-static-token" },
        },
      };
    }

    try {
      const verified = await this.authConfig.verifyBearerToken?.(request);
      if (
        !verified ||
        typeof verified.subject !== "string" ||
        !verified.subject.trim()
      ) {
        this.logger.warn("Authentication failed: Invalid token");
        return this.getAuthErrorResponse(
          "Unauthorized: Invalid token",
          401,
          this.getBearerChallenge(request, { error: "invalid_token" }),
        );
      }

      const requiredScopes = this.authConfig.requiredScopes ?? [];
      const missingScopes = requiredScopes.filter(
        (scope) => !verified.scope?.includes(scope),
      );
      if (missingScopes.length > 0) {
        this.logger.warn(
          `Authentication failed: Missing required scope(s): ${missingScopes.join(", ")}`,
        );
        return this.getAuthErrorResponse(
          "Forbidden: Missing required scope",
          403,
          this.getBearerChallenge(request, {
            error: "insufficient_scope",
            scope: requiredScopes.join(" "),
          }),
        );
      }

      const role = ToolVisibilitySchema.safeParse(verified.permissionLevel);
      if (!role.success) {
        this.logger.warn("Authentication failed: Invalid caller permission");
        return this.getAuthErrorResponse(
          "Forbidden: Invalid caller permission",
          403,
        );
      }

      this.logger.debug("Authentication successful");
      return {
        token: authHeader.substring(7),
        clientId: verified.subject,
        scopes: verified.scope ?? [],
        extra: {
          subject: verified.subject,
          permissionLevel: role.data,
          isAnchor: verified.isAnchor,
          actor: verified.actor,
          displayName: verified.displayName,
        },
      };
    } catch (error) {
      this.logger.warn("Authentication failed: Invalid token", error);
      return this.getAuthErrorResponse(
        "Unauthorized: Invalid token",
        401,
        this.getBearerChallenge(request, { error: "invalid_token" }),
      );
    }
  }

  private async handleMcpRequest(
    request: Request,
    authInfo: AuthInfo | undefined,
  ): Promise<Response> {
    if (!this.mcpHandler) {
      return this.createJsonResponse(
        {
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: "Service Unavailable: MCP server not connected",
          },
          id: null,
        },
        503,
      );
    }

    try {
      return this.withCors(
        await this.mcpHandler.fetch(request, {
          ...(authInfo ? { authInfo } : {}),
        }),
      );
    } catch (error) {
      this.logger.error("MCP handler error:", error);
      return this.createJsonResponse(
        {
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal error" },
          id: null,
        },
        500,
      );
    }
  }

  public async handleRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    this.logger.debug(`${request.method} ${url.pathname}`);

    const authentication = await this.authenticate(request);
    if (authentication instanceof Response) {
      return authentication;
    }
    const authInfo = authentication ?? undefined;

    if (url.pathname === "/status") {
      return this.createJsonResponse({
        status: "ok",
        protocol: "stateless",
      });
    }

    if (url.pathname === "/mcp" && request.method === "OPTIONS") {
      return this.withCors(new Response(null, { status: 204 }));
    }

    if (url.pathname === "/mcp") {
      return this.handleMcpRequest(request, authInfo);
    }

    return this.createTextResponse("Not Found", 404);
  }

  public connectMCPServer(
    mcpTransport: InterfaceRuntime["mcpTransport"],
  ): void {
    this.mcpHandler = createMcpHandler(
      ({ authInfo }) => {
        // Only an explicitly unauthenticated loopback host uses its configured
        // transport level. Never substitute it for missing SDK auth metadata.
        const permissionLevel = this.authConfig.disabled
          ? undefined
          : ToolVisibilitySchema.parse(authInfo?.extra?.["permissionLevel"]);
        return mcpTransport.createMcpServer(permissionLevel);
      },
      {
        // Modern auto mode waits for a result or notification before starting
        // SSE. Silent model calls can outlast a proxy's response deadline;
        // start streaming so the SDK's keepalives also cover that initial wait.
        responseMode: "sse",
        onerror: (error): void => {
          this.logger.error("MCP handler error:", error);
        },
      },
    );
    this.logger.debug("MCP server connected to StreamableHTTP transport");
  }

  public async stop(): Promise<void> {
    await this.mcpHandler?.close();
    this.mcpHandler = null;
  }

  public getApp(): { fetch: (request: Request) => Promise<Response> } {
    return {
      fetch: (request: Request): Promise<Response> =>
        this.handleRequest(request),
    };
  }
}

function escapeChallengeValue(value: string): string {
  return value.replace(/["\\]/g, (match) => `\\${match}`);
}

function constantTimeEquals(a: string, b: string): boolean {
  const aBuffer = Buffer.from(a);
  const bBuffer = Buffer.from(b);
  if (aBuffer.length !== bBuffer.length) {
    return false;
  }
  return timingSafeEqual(aBuffer, bBuffer);
}
