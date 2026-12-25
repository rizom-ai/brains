import {
  createMockEntityService as createSharedEntityService,
  createTestEntity,
} from "@brains/entity-service/test";
import { describe, it, expect, mock } from "bun:test";
import { createAgentCallTool, type A2AClientDeps } from "../src/client";
import type {
  ICoreEntityService,
  ToolResponse,
  BaseEntity,
} from "@brains/plugins";
import { requestedUrl } from "@brains/utils/safe-public-fetch";

/** A test's peers are in no DNS; each resolves to a public address. */
const resolvePublicHost = async (): Promise<string[]> => ["93.184.216.34"];

function isError(
  result: ToolResponse,
): result is { success: false; error: string; code?: string } {
  return "success" in result && result.success === false;
}

/**
 * Narrow to the error branch, failing with the actual response when it is not
 * one. Asserting the predicate and then re-testing it in an `if` lets the
 * assertions inside be skipped instead of failing.
 */
function assertIsError(
  result: ToolResponse,
): asserts result is { success: false; error: string; code?: string } {
  if (!isError(result)) {
    throw new Error(
      `Expected an error response, got ${JSON.stringify(result)}`,
    );
  }
}

/**
 * Create a mock fetch that serves an Agent Card and a successful A2A response.
 */
function createMockFetch(): ReturnType<typeof mock> {
  return mock(async (url: string | URL | Request, init?: RequestInit) => {
    const urlStr = requestedUrl(url, init).toString();

    if (urlStr.includes("agent-card.json")) {
      return new Response(
        JSON.stringify({
          name: "Remote Brain",
          url: urlStr.replace("/.well-known/agent-card.json", "/a2a"),
        }),
        { status: 200 },
      );
    }

    // SSE response with final event
    const sseBody = `data: ${JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      result: {
        kind: "task",
        final: true,
        status: {
          state: "completed",
          message: { parts: [{ kind: "text", text: "hello back" }] },
        },
      },
    })}\n\n`;

    return new Response(sseBody, {
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
    });
  });
}

/**
 * Create a mock fetch that serves an Agent Card advertising the given
 * endpoint url and fails the test if the endpoint is ever contacted.
 */
function createCardFetch(cardEndpointUrl: string): ReturnType<typeof mock> {
  return mock(async (url: string | URL | Request, init?: RequestInit) => {
    const urlStr = requestedUrl(url, init).toString();

    if (urlStr.includes("agent-card.json")) {
      return new Response(
        JSON.stringify({ name: "Remote Brain", url: cardEndpointUrl }),
        { status: 200 },
      );
    }

    throw new Error(`Unexpected request to ${urlStr}`);
  });
}

/**
 * Serve reads from a caller-supplied map. Everything else comes from the
 * shared factory, so this cannot fall behind the entity-service interface.
 */
function createEntityServiceFrom(
  entities: Map<string, BaseEntity>,
): ICoreEntityService {
  return createSharedEntityService({
    entityTypes: ["agent"],
    getEntityImpl: async (request) => entities.get(request.id) ?? null,
    listEntitiesImpl: async () => [...entities.values()],
  });
}

/**
 * A brain's agent directory and the contact approvals an admin gave, here
 * agreeing with each other: a peer whose entry says approved is approved.
 */
function directoryOf(entities: Map<string, BaseEntity>): {
  entityService: ICoreEntityService;
  isContactApproved: (domain: string) => Promise<boolean>;
} {
  return {
    entityService: createEntityServiceFrom(entities),
    isContactApproved: async (domain) =>
      entities.get(domain)?.metadata["status"] === "approved",
  };
}

const toolContext = {
  interfaceType: "mcp" as const,
  actor: { kind: "user" as const, userId: "test" },
};

describe("agent_call agent resolution", () => {
  it("should describe saved-agent questions as A2A calls", () => {
    const tool = createAgentCallTool();

    expect(tool.name).toBe("agent_call");
    expect(tool.visibility).toBe("trusted");
    expect(tool.sideEffects).toBe("external");
    expect(tool.description).toContain("exact domain-like target");
    expect(tool.description).toContain("skills/capabilities");
    expect(tool.description).toContain("one-shot call without saving");
  });
  it("should resolve an approved saved agent by domain from the entity service", async () => {
    const entities = new Map();
    entities.set(
      "yeehaa.io",
      createTestEntity<BaseEntity>("agent", {
        id: "yeehaa.io",
        content:
          "---\nname: Yeehaa\nurl: 'https://yeehaa.io/a2a'\nstatus: approved\n---",
        metadata: {
          name: "Yeehaa",
          url: "https://yeehaa.io/a2a",
          status: "approved",
        },
      }),
    );

    const fetchFn = createMockFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      ...directoryOf(entities),
    });

    const result = await tool.handler(
      { agent: "yeehaa.io", message: "hello" },
      toolContext,
    );

    expect(isError(result)).toBe(false);
    expect(fetchFn).toHaveBeenCalled();
  });

  it("calls a saved contact by the name the user calls it", async () => {
    const entities = new Map([
      [
        "yeehaa.example",
        createTestEntity<BaseEntity>("agent", {
          id: "yeehaa.example",
          content:
            "---\nname: Yeehaa\nurl: 'https://yeehaa.example/a2a'\nstatus: approved\n---",
          metadata: {
            name: "Yeehaa",
            url: "https://yeehaa.example/a2a",
            status: "approved",
          },
        }),
      ],
    ]);
    const fetchFn = createMockFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      ...directoryOf(entities),
    });

    const result = await tool.handler(
      { agent: "yeehaa", message: "hello" },
      toolContext,
    );

    expect(isError(result)).toBe(false);
    // The card is asked of the host by name (sent to its checked address).
    expect(
      requestedUrl(
        fetchFn.mock.calls[0]?.[0],
        fetchFn.mock.calls[0]?.[1],
      ).toString(),
    ).toBe("https://yeehaa.example/.well-known/agent-card.json");
  });

  it("asks which contact when two saved agents share the name", async () => {
    const saved = (id: string): BaseEntity =>
      createTestEntity<BaseEntity>("agent", {
        id,
        content: `---\nname: Yeehaa\nurl: 'https://${id}/a2a'\nstatus: approved\n---`,
        metadata: {
          name: "Yeehaa",
          url: `https://${id}/a2a`,
          status: "approved",
        },
      });
    const entities = new Map([
      ["yeehaa.example", saved("yeehaa.example")],
      ["yeehaa.test", saved("yeehaa.test")],
    ]);
    const fetchFn = createMockFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      ...directoryOf(entities),
    });

    const result = await tool.handler(
      { agent: "Yeehaa", message: "hello" },
      toolContext,
    );

    assertIsError(result);
    expect(result.error).toBe(
      'More than one saved agent is called "Yeehaa": yeehaa.example, yeehaa.test. Give its id.',
    );
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("should normalize an HTTPS URL for a saved agent to its hostname and contact over HTTPS", async () => {
    const entities = new Map();
    entities.set(
      "yeehaa.io",
      createTestEntity<BaseEntity>("agent", {
        id: "yeehaa.io",
        content:
          "---\nname: Yeehaa\nurl: 'https://yeehaa.io/a2a'\nstatus: approved\n---",
        metadata: {
          name: "Yeehaa",
          url: "https://yeehaa.io/a2a",
          status: "approved",
        },
      }),
    );

    const fetchFn = createMockFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      ...directoryOf(entities),
    });

    const result = await tool.handler(
      { agent: "https://yeehaa.io/agent", message: "hello" },
      toolContext,
    );

    expect(isError(result)).toBe(false);
    // The card is asked of the host by name (sent to its checked address).
    expect(
      requestedUrl(
        fetchFn.mock.calls[0]?.[0],
        fetchFn.mock.calls[0]?.[1],
      ).toString(),
    ).toBe("https://yeehaa.io/.well-known/agent-card.json");
    // Sent to the address the host was checked at, the name in the Host header.
    expect(String(fetchFn.mock.calls[1]?.[0])).toBe(
      "https://93.184.216.34/a2a",
    );
    expect(new Headers(fetchFn.mock.calls[1]?.[1]?.headers).get("host")).toBe(
      "yeehaa.io",
    );
  });

  it("refuses a peer whose entry says approved when no admin approved it", async () => {
    // The entry is content: anyone who can write the content repo can
    // change its status. The approval is not.
    const entities = new Map();
    entities.set(
      "edited.io",
      createTestEntity<BaseEntity>("agent", {
        id: "edited.io",
        content:
          "---\nname: Edited\nurl: 'https://edited.io/a2a'\nstatus: approved\n---",
        metadata: {
          name: "Edited",
          url: "https://edited.io/a2a",
          status: "approved",
        },
      }),
    );
    const fetchFn = createMockFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      entityService: createEntityServiceFrom(entities),
      isContactApproved: async () => false,
    });

    const result = await tool.handler(
      { agent: "edited.io", message: "hello" },
      toolContext,
    );

    assertIsError(result);
    expect(result.code).toBe("agent_not_approved");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("refuses every saved peer when the brain keeps no approvals", async () => {
    const entities = new Map();
    entities.set(
      "yeehaa.io",
      createTestEntity<BaseEntity>("agent", {
        id: "yeehaa.io",
        content:
          "---\nname: Yeehaa\nurl: 'https://yeehaa.io/a2a'\nstatus: approved\n---",
        metadata: {
          name: "Yeehaa",
          url: "https://yeehaa.io/a2a",
          status: "approved",
        },
      }),
    );
    const fetchFn = createMockFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      entityService: createEntityServiceFrom(entities),
    });

    const result = await tool.handler(
      { agent: "yeehaa.io", message: "hello" },
      toolContext,
    );

    assertIsError(result);
    expect(result.code).toBe("agent_not_approved");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("should refuse discovered agents until approved", async () => {
    const entities = new Map();
    entities.set(
      "old.io",
      createTestEntity<BaseEntity>("agent", {
        id: "old.io",
        content:
          "---\nname: Old\nurl: 'https://old.io'\nstatus: discovered\n---",
        metadata: { name: "Old", status: "discovered" },
      }),
    );

    const fetchFn = createMockFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      ...directoryOf(entities),
    });

    const result = await tool.handler(
      { agent: "old.io", message: "hello" },
      toolContext,
    );

    assertIsError(result);
    expect(result.error).toContain("Approve it first");
    expect(result.code).toBe("agent_not_approved");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("should refuse archived agents before any network contact", async () => {
    const entities = new Map();
    entities.set(
      "archived.io",
      createTestEntity<BaseEntity>("agent", {
        id: "archived.io",
        content:
          "---\nname: Archived\nurl: 'https://archived.io'\nstatus: archived\n---",
        metadata: { name: "Archived", status: "archived" },
      }),
    );

    const fetchFn = createMockFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      ...directoryOf(entities),
    });

    const result = await tool.handler(
      { agent: "archived.io", message: "hello" },
      toolContext,
    );

    assertIsError(result);
    expect(result.error).toContain("archived");
    expect(result.code).toBe("agent_archived");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("should verify and one-shot call an unsaved exact domain", async () => {
    const fetchFn = createMockFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      entityService: createEntityServiceFrom(new Map()),
    });

    const result = await tool.handler(
      { agent: "unknown.io", message: "hello" },
      toolContext,
    );

    expect(isError(result)).toBe(false);
    expect("success" in result && result.success).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    // The card is asked of the host by name (sent to its checked address).
    expect(
      requestedUrl(
        fetchFn.mock.calls[0]?.[0],
        fetchFn.mock.calls[0]?.[1],
      ).toString(),
    ).toBe("https://unknown.io/.well-known/agent-card.json");
    // Sent to the address the host was checked at, the name in the Host header.
    expect(String(fetchFn.mock.calls[1]?.[0])).toBe(
      "https://93.184.216.34/a2a",
    );
    expect(new Headers(fetchFn.mock.calls[1]?.[1]?.headers).get("host")).toBe(
      "unknown.io",
    );
    if (!("success" in result) || result.success !== true) {
      throw new Error("Expected successful tool response");
    }
    expect(result.data).toMatchObject({
      state: "completed",
      response: "hello back",
      agentContactCandidate: {
        source: { kind: "url", url: "unknown.io" },
      },
      agentCall: { mode: "one-shot", agent: "unknown.io" },
    });
  });

  it("should refuse unsaved ambiguous names before network contact", async () => {
    const fetchFn = createMockFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      entityService: createEntityServiceFrom(new Map()),
    });

    const result = await tool.handler(
      { agent: "Brain", message: "hello" },
      toolContext,
    );

    assertIsError(result);
    expect(result.error).toBe(
      "Agent Brain is not an exact domain-like id and is not saved. Connect or clarify the agent first.",
    );
    expect(result.code).toBe("agent_not_saved");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("should normalize an HTTPS URL for an unknown agent to a one-shot hostname call", async () => {
    const fetchFn = createMockFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      entityService: createEntityServiceFrom(new Map()),
    });

    const result = await tool.handler(
      { agent: "https://unknown.io/path?q=1", message: "hello" },
      toolContext,
    );

    expect(isError(result)).toBe(false);
    // The card is asked of the host by name (sent to its checked address).
    expect(
      requestedUrl(
        fetchFn.mock.calls[0]?.[0],
        fetchFn.mock.calls[0]?.[1],
      ).toString(),
    ).toBe("https://unknown.io/.well-known/agent-card.json");
    // Sent to the address the host was checked at, the name in the Host header.
    expect(String(fetchFn.mock.calls[1]?.[0])).toBe(
      "https://93.184.216.34/a2a",
    );
    expect(new Headers(fetchFn.mock.calls[1]?.[1]?.headers).get("host")).toBe(
      "unknown.io",
    );
    if (!("success" in result) || result.success !== true) {
      throw new Error("Expected successful tool response");
    }
    expect(result.data).toMatchObject({
      agentCall: { mode: "one-shot", agent: "unknown.io" },
      agentContactCandidate: {
        source: { kind: "url", url: "https://unknown.io" },
      },
    });
  });

  it("should reject a one-shot card whose url points at a non-HTTPS endpoint", async () => {
    const fetchFn = createCardFetch("http://localhost:8080/a2a");
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      entityService: createEntityServiceFrom(new Map()),
    });

    const result = await tool.handler(
      { agent: "unknown.io", message: "hello" },
      toolContext,
    );

    assertIsError(result);
    expect(result.error).toContain("endpoint URL");
    // Only the card fetch — never the endpoint
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("should reject a one-shot card whose url points at an unrelated host", async () => {
    const fetchFn = createCardFetch("https://attacker.example/a2a");
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      entityService: createEntityServiceFrom(new Map()),
    });

    const result = await tool.handler(
      { agent: "unknown.io", message: "hello" },
      toolContext,
    );

    assertIsError(result);
    expect(result.error).toContain("endpoint URL");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("should reject an approved agent card whose url points at a non-HTTPS endpoint", async () => {
    const entities = new Map();
    entities.set(
      "yeehaa.io",
      createTestEntity<BaseEntity>("agent", {
        id: "yeehaa.io",
        content:
          "---\nname: Yeehaa\nurl: 'https://yeehaa.io/a2a'\nstatus: approved\n---",
        metadata: {
          name: "Yeehaa",
          url: "https://yeehaa.io/a2a",
          status: "approved",
        },
      }),
    );

    const fetchFn = createCardFetch("http://localhost:8080/a2a");
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      ...directoryOf(entities),
    });

    const result = await tool.handler(
      { agent: "yeehaa.io", message: "hello" },
      toolContext,
    );

    assertIsError(result);
    expect(result.error).toContain("endpoint URL");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("should reject an approved agent card whose url points at an unrelated host", async () => {
    const entities = new Map();
    entities.set(
      "yeehaa.io",
      createTestEntity<BaseEntity>("agent", {
        id: "yeehaa.io",
        content:
          "---\nname: Yeehaa\nurl: 'https://yeehaa.io/a2a'\nstatus: approved\n---",
        metadata: {
          name: "Yeehaa",
          url: "https://yeehaa.io/a2a",
          status: "approved",
        },
      }),
    );

    const fetchFn = createCardFetch("https://attacker.example/a2a");
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      ...directoryOf(entities),
    });

    const result = await tool.handler(
      { agent: "yeehaa.io", message: "hello" },
      toolContext,
    );

    assertIsError(result);
    expect(result.error).toContain("endpoint URL");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("should reject non-HTTPS agent URLs before network contact", async () => {
    const fetchFn = createMockFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      entityService: createEntityServiceFrom(new Map()),
    });

    const result = await tool.handler(
      { agent: "http://unknown.io", message: "hello" },
      toolContext,
    );

    assertIsError(result);
    expect(result.error).toBe(
      "Invalid agent URL. Agent URLs must use https://.",
    );
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("agent_call reads saved agents at the caller's access", () => {
  const visibleAt: Record<
    BaseEntity["visibility"],
    ReadonlyArray<BaseEntity["visibility"]>
  > = {
    public: ["public"],
    shared: ["public", "shared"],
    restricted: ["public", "shared", "restricted"],
  };

  function savedAgent(
    id: string,
    status: "approved" | "archived",
    visibility: BaseEntity["visibility"],
  ): BaseEntity {
    return createTestEntity<BaseEntity>("agent", {
      id,
      visibility,
      content: `---\nname: Saved\nurl: 'https://${id}/a2a'\nstatus: ${status}\n---`,
      metadata: { name: "Saved", url: `https://${id}/a2a`, status },
    });
  }

  /** Answers reads the way the entity service does: only what the scope shows. */
  function scopedEntityService(entities: BaseEntity[]): {
    getEntity: NonNullable<A2AClientDeps["entityService"]>["getEntity"];
    scopes: Array<string | undefined>;
  } {
    const scopes: Array<string | undefined> = [];
    return {
      scopes,
      getEntity: async ({
        id,
        visibilityScope,
      }): Promise<BaseEntity | null> => {
        scopes.push(visibilityScope);
        const entity = entities.find((candidate) => candidate.id === id);
        if (!entity) return null;
        return visibleAt[visibilityScope ?? "public"].includes(
          entity.visibility,
        )
          ? entity
          : null;
      },
    };
  }

  function unreachableFetch(): ReturnType<typeof mock> {
    return mock(async () => new Response("not found", { status: 404 }));
  }

  it("does not show a trusted caller the status of an agent saved restricted", async () => {
    const entityService = scopedEntityService([
      savedAgent("hidden.example", "archived", "restricted"),
    ]);
    const fetchFn = unreachableFetch();
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      entityService,
    });

    const admin = await tool.handler(
      { agent: "hidden.example", message: "hello" },
      { ...toolContext, userPermissionLevel: "admin" },
    );
    expect(fetchFn).not.toHaveBeenCalled();
    const trusted = await tool.handler(
      { agent: "hidden.example", message: "hello" },
      { ...toolContext, userPermissionLevel: "trusted" },
    );

    expect(admin).toMatchObject({ success: false, code: "agent_archived" });
    // The trusted caller meets an unsaved domain: verified from scratch.
    expect(fetchFn).toHaveBeenCalled();
    expect(trusted).toMatchObject({
      success: false,
      code: "agent_card_unavailable",
    });
    expect(entityService.scopes).toEqual(["restricted", "shared"]);
  });

  it("calls an agent saved restricted as a saved contact only for an admin", async () => {
    const entityService = scopedEntityService([
      savedAgent("restricted.example", "approved", "restricted"),
    ]);
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: createMockFetch(),
      entityService,
      isContactApproved: async () => true,
    });

    const admin = await tool.handler(
      { agent: "restricted.example", message: "hello" },
      { ...toolContext, userPermissionLevel: "admin" },
    );
    const trusted = await tool.handler(
      { agent: "restricted.example", message: "hello" },
      { ...toolContext, userPermissionLevel: "trusted" },
    );

    expect(admin).toMatchObject({ success: true });
    expect(admin).not.toHaveProperty("data.agentCall");
    expect(trusted).toHaveProperty("data.agentCall", {
      mode: "one-shot",
      agent: "restricted.example",
    });
  });

  it("reads public agents only when the caller's level is unknown", async () => {
    const entityService = scopedEntityService([
      savedAgent("shared.example", "archived", "shared"),
    ]);
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: unreachableFetch(),
      entityService,
    });

    const result = await tool.handler(
      { agent: "shared.example", message: "hello" },
      toolContext,
    );

    expect(result).toMatchObject({
      success: false,
      code: "agent_card_unavailable",
    });
    expect(entityService.scopes).toEqual(["public"]);
  });
});

describe("agent_call Agent Card verification", () => {
  it("times out an Agent Card whose body never finishes", async () => {
    const fetchFn = mock(
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller): void {
              controller.enqueue(new TextEncoder().encode('{"name":'));
            },
          }),
        ),
    );
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      entityService: createEntityServiceFrom(new Map()),
      requestTimeoutMs: 10,
    });

    const result = await tool.handler(
      { agent: "slow.example", message: "hello" },
      toolContext,
    );

    expect(result).toMatchObject({
      success: false,
      code: "agent_card_unavailable",
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("names both hosts when a card points at another host", async () => {
    const fetchFn = createCardFetch("https://attacker.example/a2a");
    const tool = createAgentCallTool({
      resolveHostname: resolvePublicHost,
      fetch: fetchFn,
      entityService: createEntityServiceFrom(new Map()),
    });

    const result = await tool.handler(
      { agent: "unknown.io", message: "hello" },
      toolContext,
    );

    expect(result).toEqual({
      success: false,
      error:
        "Agent Card for unknown.io has an endpoint URL on another host, attacker.example (https://attacker.example/a2a). The endpoint must be https:// on unknown.io.",
    });
  });
});
