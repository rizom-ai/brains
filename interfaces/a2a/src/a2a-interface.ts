import {
  asksForEntitySharing,
  entitySharingRequestOf,
  listSharedEntities,
  readSharedEntity,
  resolveEntry,
  searchEntries,
  type StatementSigner,
} from "./entity-sharing";
import {
  A2A_CONTACT_APPROVALS_NAMESPACE,
  A2A_EXTENDED_CARD_METHOD,
  a2aContactApprovalSchema,
} from "@brains/contracts";
import {
  interfaceRuntime,
  withAnswers,
  withDaemon,
  withTools,
  withWebRoutes,
  type FirstPartySlotContext,
  type InterfaceRuntime,
  isLoopbackIssuer,
  issuerFromRequest,
  listSharedCardSkills,
  permissionToVisibilityScope,
  readAsPeerBrain,
  type WebRouteDefinition,
} from "@brains/sdk/internal/interface-runtime";
import {
  defineInterface,
  type UserPermissionLevel,
} from "@brains/sdk/interfaces";
import type { PluginPackageDefinition } from "@brains/sdk";
import {
  JwksResolver,
  SignatureReplayGuard,
  signRequest,
  signStatement,
  verifyRequest,
} from "@brains/http-signatures";
import type { AgentCard } from "@a2a-js/sdk";
import { Hono } from "hono";
import { a2aConfigSchema, type A2AConfig } from "./config";
import { agentCardBaseUrl, buildAgentCard } from "./agent-card";
import { buildAgentDirectory } from "./agent-directory";
import { TaskManager } from "./task-manager";
import { A2ATurnSupervisor } from "./turn-supervisor";
import {
  handleJsonRpc,
  handleStreamMessage,
  jsonRpcError,
  jsonRpcResult,
  jsonrpcRequestSchema,
  streamParamsSchema,
} from "./jsonrpc-handler";
import {
  createAgentCallTool,
  type A2AClientDeps,
  type A2ARequestSigner,
  type FetchFn,
} from "./client";
import { registerA2ACallMessageHandlers } from "./message-handlers";
import {
  RuntimePublicAskAllowance,
  type PublicAskAllowance,
} from "./public-asks";
import {
  RuntimeSearchAllowance,
  type SearchAllowance,
} from "./search-allowance";
import { A2A_MAX_REQUEST_BYTES, readRequestText } from "./request-body";
import packageJson from "../package.json";
import { withHeaders } from "@brains/utils/http-response";
import type { ResolveHostname } from "@brains/utils/safe-public-fetch";

const A2A_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Signature, Signature-Input, Content-Digest, Date",
  "X-Content-Type-Options": "nosniff",
} as const;

/**
 * Runtime collaborators the interface needs that are not configuration.
 *
 * Config is schema-validated operator input; a fetch implementation is not.
 * Threading it here means a test can hand the outbound client a fake and read
 * the requests off it, instead of reassigning globalThis.fetch and restoring
 * it afterwards. Production leaves it unset and the client uses the global.
 */
export interface A2AInterfaceDeps {
  fetch?: FetchFn | undefined;
  /**
   * How a peer's host name becomes addresses before its keys are fetched, in
   * place of DNS: a test's hosts are in no DNS.
   */
  resolveHostname?: ResolveHostname | undefined;
  /**
   * Whether an admin approved contacting a peer, in place of the brain's
   * auth runtime: a test's own answer.
   */
  isContactApproved?: ((domain: string) => Promise<boolean>) | undefined;
  /** Milliseconds since the epoch; the clock searches are counted by. */
  now?: (() => number) | undefined;
}

/** What a running A2A interface keeps between calls. */
interface A2AState {
  /** Whether the brain is ready, so the Agent Card reflects it. */
  cardReady: boolean;
  /** Whether the brain's HTTP host serves the card and JSON-RPC routes. */
  readonly servesHttp: boolean;
  readonly taskManager: TaskManager;
  readonly turnSupervisor: A2ATurnSupervisor;
  /** Resolves a peer's keys to verify its HTTP signature. */
  readonly jwksResolver: JwksResolver;
  /** The peer signatures already answered, so none is answered twice. */
  readonly replayGuard: SignatureReplayGuard;
  /** How the outbound client and the a2a contracts reach peers. */
  readonly clientDeps: A2AClientDeps;
  /** The public callers' daily allowance, kept in this brain's runtime state. */
  readonly publicAsks: PublicAskAllowance;
  /** How often each caller may search this brain's entries. */
  readonly searches: SearchAllowance;
}

type A2ASlotContext = FirstPartySlotContext<A2AConfig, A2AState>;

const withCors = (response: Response): Response =>
  withHeaders(response, A2A_CORS_HEADERS);

/** Signs outbound A2A requests when the brain has an HTTPS issuer. */
function createRequestSigner(
  runtime: InterfaceRuntime,
): A2ARequestSigner | undefined {
  const authService = runtime.auth();
  if (!authService) return undefined;

  const issuer = authService.getIssuer();
  // Remote peers cannot resolve loopback JWKS, and signature key IDs require HTTPS.
  if (isLoopbackIssuer(issuer) || new URL(issuer).protocol !== "https:") {
    return undefined;
  }

  return async (request): Promise<void> => {
    const signingKey = await authService.getA2ASigningKey();
    await signRequest(request, signingKey.privateJwk, signingKey.keyId);
  };
}

/** This brain's signature over a statement, when it has a key peers can resolve. */
function createStatementSigner(
  runtime: InterfaceRuntime,
): StatementSigner | undefined {
  const authService = runtime.auth();
  if (!authService) return undefined;
  const issuer = authService.getIssuer();
  if (isLoopbackIssuer(issuer) || new URL(issuer).protocol !== "https:") {
    return undefined;
  }
  return async (statement) => {
    const signingKey = await authService.getA2ASigningKey();
    return {
      keyId: signingKey.keyId,
      signature: signStatement(statement, signingKey.privateJwk),
    };
  };
}

function createClientDeps(
  runtime: InterfaceRuntime,
  config: A2AConfig,
  deps: A2AInterfaceDeps,
): A2AClientDeps {
  const requestSigner = createRequestSigner(runtime);
  return {
    ...(requestSigner ? { requestSigner } : {}),
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
    ...(deps.resolveHostname ? { resolveHostname: deps.resolveHostname } : {}),
    requestTimeoutMs: config.requestTimeoutMs,
    streamIdleTimeoutMs: config.streamIdleTimeoutMs,
    maxNetworkAttempts: config.maxNetworkAttempts,
    entityService: runtime.entityReads,
    isContactApproved:
      deps.isContactApproved ??
      ((domain): Promise<boolean> =>
        runtime.classRuntimeState
          .scoped({
            namespace: A2A_CONTACT_APPROVALS_NAMESPACE,
            schema: a2aContactApprovalSchema,
          })
          .has(domain.trim().toLowerCase())),
  };
}

/**
 * Build the Agent Card from the brain's current identity, tools and skills.
 *
 * Built per request: identity and skills can land after startup (a seeded
 * anchor profile, a generated character, derived skills), and the card
 * must not keep serving the defaults it saw at ready.
 */
async function agentCardOf(
  runtime: InterfaceRuntime,
  config: A2AConfig,
  state: A2AState,
): Promise<AgentCard | undefined> {
  if (!state.cardReady) return undefined;

  return buildAgentCard({
    character: runtime.identity.get(),
    profile: runtime.identity.getProfile(),
    version: packageJson.version,
    ...(runtime.domain ? { domain: runtime.domain } : {}),
    ...(config.organization ? { organization: config.organization } : {}),
    profileKind: runtime.profileKinds.getResolved(),
    tools: runtime.tools.listForPermissionLevel("public"),
    skills: await runtime.publicSkills.list(),
    authEnabled: false,
  });
}

/**
 * The card for a caller: a peer this brain trusts sees its shared skills
 * beside the public ones. Anyone else, and anyone at all when the shared
 * skills cannot be read, gets exactly the public card, so nobody learns
 * that more exists.
 */
async function extendedCardOf(
  runtime: InterfaceRuntime,
  config: A2AConfig,
  state: A2AState,
  callerLevel: UserPermissionLevel,
): Promise<AgentCard | undefined> {
  const card = await agentCardOf(runtime, config, state);
  if (!card || permissionToVisibilityScope(callerLevel) === "public") {
    return card;
  }
  let shared;
  try {
    shared = await listSharedCardSkills(runtime.entityReads);
  } catch (error) {
    // A peer gets the public card rather than a partial fuller one; the
    // failure is ours to see in the log, not the peer's.
    runtime.logger.warn("Shared skills unreadable for the extended card", {
      error,
    });
    return card;
  }
  const listed = new Set(card.skills.map(({ id }) => id));
  return {
    ...card,
    skills: [...card.skills, ...shared.filter(({ id }) => !listed.has(id))],
  };
}

/**
 * The origin a signed request must have been signed for: one of this brain's
 * own, never one a request names. Its own are the domain its Agent Card
 * gives peers and its auth issuer, the origin it serves and signs as; a brain
 * without a domain (local development) is at its issuer or the card's local
 * origin. The request's Host only picks among them; any other Host gets the
 * first, which a request signed for another brain does not verify against.
 */
function signatureAudience(
  runtime: InterfaceRuntime,
  request: Request,
): string {
  const issuer = runtime.auth()?.getIssuer();
  const issuerOrigin = issuer ? [new URL(issuer).origin] : [];
  const own = runtime.domain
    ? [agentCardBaseUrl(runtime.domain), ...issuerOrigin]
    : [...issuerOrigin, agentCardBaseUrl()];
  let requested: string | undefined;
  try {
    requested = issuerFromRequest(request);
  } catch {
    requested = undefined;
  }
  return (
    own.find((origin) => origin === requested) ?? own[0] ?? agentCardBaseUrl()
  );
}

/**
 * Resolve caller permission from a verified HTTP signature when present.
 * Unsigned requests remain public.
 */
async function resolveCaller(
  runtime: InterfaceRuntime,
  state: A2AState,
  request: Request,
  body: string,
): Promise<{
  permissionLevel: UserPermissionLevel;
  isAnchor: boolean;
  callerDomain: string | null;
}> {
  const internalUrl = new URL(request.url);
  const externalUrl = new URL(
    `${internalUrl.pathname}${internalUrl.search}`,
    signatureAudience(runtime, request),
  );
  // The signature covers the target and its Host; both are this brain's own
  // origin, so a request signed for another brain never verifies here.
  const headers = new Headers(request.headers);
  headers.set("host", externalUrl.host);
  const verified = await verifyRequest(
    {
      method: request.method,
      url: externalUrl.toString(),
      headers,
      body,
    },
    state.jwksResolver,
    { replayGuard: state.replayGuard },
  );

  if (verified) {
    const grant = await runtime.auth()?.getA2APeerTrust(verified.domain);
    const permissionLevel =
      grant?.keyFingerprint === verified.keyFingerprint
        ? grant.grantedLevel
        : "public";

    return {
      permissionLevel,
      isAnchor: runtime.permissions.isAnchor("a2a", verified.domain),
      callerDomain: verified.domain,
    };
  }

  return { permissionLevel: "public", isAnchor: false, callerDomain: null };
}

/** The Agent Card, agent directory and JSON-RPC endpoint, as one Hono app. */
function createApp(
  runtime: InterfaceRuntime,
  config: A2AConfig,
  state: A2AState,
): Hono {
  const app = new Hono();
  const agentService = runtime.agent;

  app.get("/.well-known/agent-card.json", async (c) => {
    const agentCard = await agentCardOf(runtime, config, state);
    if (!agentCard) {
      return withCors(c.json({ error: "Agent Card not ready" }, 503));
    }
    return withCors(c.json(agentCard));
  });

  app.get("/.well-known/agent-directory.json", async (c) => {
    // Built per request: the directory must reflect approvals and
    // archivals live.
    const directory = await buildAgentDirectory(runtime.entityReads);
    return withCors(c.json(directory));
  });

  app.get("/a2a", (c) => {
    return withCors(
      c.json(
        {
          error: "Use POST with JSON-RPC 2.0 requests.",
          agentCard: "/.well-known/agent-card.json",
        },
        405,
      ),
    );
  });

  app.options("/a2a", () => withCors(new Response(null, { status: 204 })));

  app.post("/a2a", async (c) => {
    // Read before the caller is known, so within a limit: anyone can post.
    const read = await readRequestText(c.req.raw, A2A_MAX_REQUEST_BYTES);
    if (read.status === "too-large") {
      return withCors(
        c.json(jsonRpcError(null, -32600, "Request body is too large"), 413),
      );
    }
    if (read.status === "unreadable") {
      return withCors(
        c.json(
          jsonRpcError(null, -32700, "Request body could not be read"),
          400,
        ),
      );
    }
    const bodyText = read.text;
    let caller: {
      permissionLevel: UserPermissionLevel;
      isAnchor: boolean;
      callerDomain: string | null;
    };
    try {
      caller = await resolveCaller(runtime, state, c.req.raw, bodyText);
    } catch {
      return withCors(c.json({ error: "Invalid HTTP signature" }, 401));
    }

    let body: unknown;
    try {
      body = JSON.parse(bodyText);
    } catch {
      return withCors(c.json(jsonRpcError(null, -32700, "Parse error")));
    }

    const parsed = jsonrpcRequestSchema.safeParse(body);
    if (!parsed.success) {
      return withCors(c.json(jsonRpcError(null, -32600, "Invalid request")));
    }

    if (parsed.data.method === A2A_EXTENDED_CARD_METHOD) {
      const card = await extendedCardOf(
        runtime,
        config,
        state,
        caller.permissionLevel,
      );
      return withCors(
        c.json(
          card
            ? jsonRpcResult(parsed.data.id, card)
            : jsonRpcError(parsed.data.id, -32603, "Agent Card not ready"),
        ),
      );
    }

    // An entity-sharing request is answered here, before any model sees
    // it. Every miss is the same 404, so a peer learns nothing from one.
    if (asksForEntitySharing(c.req.raw.headers)) {
      const asked =
        parsed.data.method === "message/send"
          ? entitySharingRequestOf(parsed.data.params)
          : undefined;
      if (asked?.op === "search") {
        // Searched by any caller within its limits, which this brain sets.
        const admission = await state.searches.admit(caller.callerDomain);
        if (!admission.ok) {
          return withCors(
            c.json(
              { error: "busy", retryAfterSeconds: admission.retryAfterSeconds },
              429,
              { "Retry-After": String(admission.retryAfterSeconds) },
            ),
          );
        }
      }
      // Asked by another brain, so read as one: nothing a third shared.
      const shared = await readAsPeerBrain(async () =>
        asked?.op === "search"
          ? searchEntries(
              runtime.entityReads,
              caller.permissionLevel,
              asked,
              (entry) => runtime.pageUrlOf(entry),
            )
          : asked?.op === "list"
            ? listSharedEntities(runtime.entityReads, caller.permissionLevel)
            : asked?.op === "resolve"
              ? // Where a public entry is: for any caller, signed or not; a
                // shared one's signed text for a trusted caller that asks.
                resolveEntry(
                  runtime.entityReads,
                  asked,
                  (entry) => runtime.pageUrlOf(entry),
                  {
                    callerPermissionLevel: caller.permissionLevel,
                    sign: createStatementSigner(runtime),
                  },
                )
              : readSharedEntity(
                  runtime.entityReads,
                  caller.permissionLevel,
                  asked,
                  createStatementSigner(runtime),
                ),
      );
      if (!shared) {
        return withCors(c.json({ error: "Not found" }, 404));
      }
      return withCors(
        c.json(
          jsonRpcResult(parsed.data.id, {
            kind: "message",
            messageId: crypto.randomUUID(),
            role: "agent",
            parts: [{ kind: "data", data: shared }],
          }),
        ),
      );
    }

    if (parsed.data.method === "message/stream") {
      const streamParams = streamParamsSchema.safeParse(
        parsed.data.params ?? {},
      );

      if (!streamParams.success) {
        return withCors(
          c.json(
            jsonRpcError(
              parsed.data.id,
              -32602,
              `Invalid params: ${streamParams.error.message}`,
            ),
          ),
        );
      }

      const streamResult = await handleStreamMessage(
        parsed.data.id,
        streamParams.data.message,
        {
          taskManager: state.taskManager,
          turnSupervisor: state.turnSupervisor,
          agentService,
          callerPermissionLevel: caller.permissionLevel,
          callerIsAnchor: caller.isAnchor,
          callerDomain: caller.callerDomain,
          publicAsks: state.publicAsks,
          logger: runtime.logger,
        },
      );

      if ("error" in streamResult) {
        return withCors(c.json(streamResult));
      }

      return withCors(
        new Response(streamResult.stream, {
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
          },
        }),
      );
    }

    const response = await handleJsonRpc(parsed.data, {
      taskManager: state.taskManager,
      turnSupervisor: state.turnSupervisor,
      agentService,
      callerPermissionLevel: caller.permissionLevel,
      callerIsAnchor: caller.isAnchor,
      callerDomain: caller.callerDomain,
      publicAsks: state.publicAsks,
      logger: runtime.logger,
    });

    return withCors(c.json(response));
  });

  return app;
}

export type A2AInterfaceDefinition = PluginPackageDefinition<
  typeof a2aConfigSchema,
  "interface"
>;

/**
 * A2A: the Agent-to-Agent protocol for inter-brain communication. It serves
 * an Agent Card for discovery and accepts tasks via JSON-RPC 2.0 on the
 * shared webserver, routes them through the agent, calls other brains with
 * agent_call, and answers the a2a contracts other packages ask it. The
 * collaborators default to the real ones; a test hands its own.
 */
export function createA2AInterface(
  deps: A2AInterfaceDeps = {},
): A2AInterfaceDefinition {
  const a2a = defineInterface({
    id: "a2a",
    config: a2aConfigSchema,
    setup: (context): A2AState => {
      const { config } = context;
      const runtime = interfaceRuntime(context);
      const { servesHttp } = runtime;
      const clientDeps = createClientDeps(runtime, config, deps);
      const publicAsks = new RuntimePublicAskAllowance(
        config.publicAsks,
        runtime.classRuntimeState,
        deps.now ? { now: deps.now } : {},
      );
      const state: A2AState = {
        cardReady: false,
        servesHttp,
        taskManager: new TaskManager(),
        turnSupervisor: new A2ATurnSupervisor(),
        // A signed request names where its key is, and anyone can send one:
        // the resolver fetches a key set from public addresses only. Its
        // transport is the fetch the outbound client uses, so one injected
        // fake covers both.
        jwksResolver: new JwksResolver({
          fetch: deps.fetch,
          resolveHostname: deps.resolveHostname,
        }),
        // In memory: a restart forgets, but a signature older than the
        // freshness window is refused anyway.
        replayGuard: new SignatureReplayGuard(),
        clientDeps,
        publicAsks,
        searches: new RuntimeSearchAllowance(
          config.searchesPerCallerPerHour,
          runtime.classRuntimeState,
          publicAsks,
          deps.now ? { now: deps.now } : {},
        ),
      };

      if (servesHttp) {
        runtime.endpoint({ label: "A2A", url: "/a2a", priority: 25 });
        runtime.interaction({
          id: "a2a",
          label: "A2A",
          // The door a person can open: /a2a answers only agents (POST).
          description:
            "This brain's agent card: how other agents discover and talk to it.",
          href: "/.well-known/agent-card.json",
          kind: "agent",
          priority: 25,
        });
        runtime.logger.info("A2A interface registered", {
          domain: runtime.domain,
        });
      } else {
        runtime.logger.info("A2A interface registered in tool-only mode", {
          domain: runtime.domain,
        });
      }

      runtime.ready(() => {
        state.cardReady = true;
      });
      return state;
    },
  });

  /**
   * The a2a contracts other packages ask it, in the worker too: a job that
   * asks a peer (a seminar's turn, a shared copy's refresh) runs there, and
   * this is all of the interface the worker runs.
   */
  const withOutbound = withAnswers(a2a, (context) => {
    const runtime = interfaceRuntime(context);
    registerA2ACallMessageHandlers(
      runtime,
      createClientDeps(runtime, context.config, deps),
      {
        networkAskTimeoutMs: context.config.networkAskTimeoutMs,
        turnTimeoutMs: context.config.turnTimeoutMs,
      },
    );
  });

  /** The card, directory and JSON-RPC routes, on the shared webserver only. */
  const withRoutes = withWebRoutes(withOutbound, (context: A2ASlotContext) => {
    const { config, state } = context;
    if (!state.servesHttp) {
      return [];
    }
    const runtime = interfaceRuntime(context);
    const app = createApp(runtime, config, state);
    const handleSharedRoute = (request: Request): Promise<Response> =>
      Promise.resolve(app.fetch(request));
    const route = (
      path: string,
      method: NonNullable<WebRouteDefinition["method"]>,
    ): WebRouteDefinition => ({
      path,
      method,
      public: true,
      handler: handleSharedRoute,
    });

    return [
      route("/.well-known/agent-card.json", "GET"),
      route("/.well-known/agent-directory.json", "GET"),
      route("/a2a", "GET"),
      { ...route("/a2a", "POST"), maxBodyBytes: A2A_MAX_REQUEST_BYTES },
      route("/a2a", "OPTIONS"),
    ];
  });

  /** a2a:a2a, which closes the turns in flight when the brain stops. */
  const withLifecycle = withDaemon(withRoutes, (context: A2ASlotContext) => {
    const { state } = context;
    const { logger } = interfaceRuntime(context);
    return {
      id: "a2a",
      start: async (): Promise<void> => {
        if (state.servesHttp) {
          logger.info("A2A mounted on shared webserver host");
        } else {
          logger.info("A2A running without webserver routes");
        }
      },
      stop: async (): Promise<void> => {
        await state.turnSupervisor.close();
        logger.info("A2A server stopped");
      },
    };
  });

  /**
   * agent_call, which calls another brain. Its client is built for each
   * call, as the class built it each time it listed its tools, so a request
   * signer follows the auth backend the brain has then.
   */
  return withTools(withLifecycle, (context: A2ASlotContext) => {
    const { config } = context;
    const runtime = interfaceRuntime(context);
    // Keep the approval gate for the lifetime of the tool, but always use
    // the current signer and directory when an approved message is sent.
    return [createAgentCallTool(() => createClientDeps(runtime, config, deps))];
  });
}
