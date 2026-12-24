import { contactApprovalStore } from "../src/lib/contact-approvals";
import {
  agentDiscoveryPlugins,
  agentToolsPlugins,
  installAll,
} from "./agent-discovery-plugins";
import { afterEach, describe, it, expect } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
  SYSTEM_CHANNELS,
  toolResponseSchema,
} from "@brains/plugins";
import {
  createPluginHarness,
  confirmationArgs,
  expectConfirmation,
  expectSuccess,
  type PluginTestHarness,
} from "@brains/plugins/test";
import {
  ATPROTO_BRAIN_CARD_CONFLICT,
  ATPROTO_BRAIN_CARD_DISCOVERED,
  ATPROTO_BRAIN_CARD_REFRESHED,
  ATPROTO_BRAIN_CARD_UNAVAILABLE,
  ATPROTO_BRAIN_DISCOVERED,
} from "@brains/atproto-contracts";
import { AuthService, authServicePlugin } from "@brains/auth-service";
import { keyFingerprint } from "@brains/http-signatures";
import type {
  DashboardWidgetRegistration,
  IRuntimeStateNamespace,
  Plugin,
  ToolResponse,
} from "@brains/plugins";
import { PLUGIN_CHANNELS, a2aPeerTrustChangedChannel } from "@brains/contracts";
import type { FetchLike } from "@brains/utils/fetch-like";
import {
  CARD_REFRESH_STATE_NAMESPACE,
  cardRefreshStateSchema,
  type CardRefreshState,
} from "../src/lib/atproto-card-events";
import {
  agentEntitySchema,
  type AgentEntity,
  type AgentStatus,
} from "../src/schemas/agent";
import { createAgentContent } from "../src/lib/agent-content";
import { createTestAgent } from "./fixtures/agent";
import { z } from "@brains/utils/zod";
import { requestedUrl } from "@brains/utils/safe-public-fetch";

/**
 * Call an agent tool the way MCP does: a tool execute message on the bus to
 * the agent plugin, each call on its own, and its reply's data.
 */
async function overTheToolBus(
  harness: PluginTestHarness<Plugin>,
  toolName: string,
  args: unknown,
): Promise<ToolResponse> {
  const response = await harness
    .getMockShell()
    .getMessageBus()
    .send({
      type: PLUGIN_CHANNELS.toolExecute("agent"),
      payload: {
        toolName,
        args,
        interfaceType: "mcp",
        actor: { kind: "service", serviceId: "mcp-test" },
        userPermissionLevel: "admin",
      },
      sender: "mcp",
    });
  if ("noop" in response || !response.success)
    throw new Error(
      `The tool bus refused ${toolName}: ${JSON.stringify(response)}`,
    );
  return toolResponseSchema.parse(response.data);
}

/** The refresh loop's record for one agent, kept outside the entity. */
function refreshState(
  runtimeState: IRuntimeStateNamespace,
  agentId: string,
): Promise<CardRefreshState | null> {
  return runtimeState
    .scoped({
      namespace: CARD_REFRESH_STATE_NAMESPACE,
      schema: cardRefreshStateSchema,
    })
    .get(agentId);
}

/** A refresh record an earlier pass of the loop left for one agent. */
async function recordRefreshState(
  runtimeState: IRuntimeStateNamespace,
  agentId: string,
  state: CardRefreshState,
): Promise<void> {
  await runtimeState
    .scoped({
      namespace: CARD_REFRESH_STATE_NAMESPACE,
      schema: cardRefreshStateSchema,
    })
    .set(agentId, state);
}

/** An agent's file as a release that stored its card refresh state wrote it. */
function agentFileWithCardState(): string {
  return createAgentContent({
    name: "Peer Owner",
    kind: "person",
    brainName: "Peer Brain",
    url: "https://peer.example.com",
    repoDid: testBrainCardPayload.repoDid,
    cardUri: testBrainCardPayload.uri,
    status: "discovered",
    discoveredAt: "2026-03-31T00:00:00.000Z",
    about: "A peer brain.",
    skills: [],
    notes: "Local trust note.",
  }).replace(
    "\nstatus:",
    [
      "",
      "cardCid: bafy-old-card",
      "cardLastError: timeout",
      "cardFailureCount: 2",
      "cardUnavailableAt: '2026-06-01T00:00:00.000Z'",
      "cardStaleAfter: '2026-07-01T00:00:00.000Z'",
      "status:",
    ].join("\n"),
  );
}

const STORED_CARD_FIELDS = [
  "cardCid",
  "cardLastError",
  "cardFailureCount",
  "cardUnavailableAt",
  "cardStaleAfter",
];

function makeAgentEntity(status: AgentStatus): AgentEntity {
  return createTestAgent({
    id: "yeehaa.io",
    name: "Yeehaa",
    brainName: "Yeehaa",
    url: "https://yeehaa.io/a2a",
    status,
    about: "A saved agent.",
  });
}

function createAgentCard(domain: string): Record<string, unknown> {
  return {
    name: "Remote Brain",
    description: "A verified peer brain.",
    url: `https://${domain}/a2a`,
    skills: [
      {
        id: "research",
        name: "Research",
        description: "Research topics for collaborators.",
        tags: ["research"],
      },
    ],
  };
}

/**
 * The Agent Network widget view, as far as this test walks it. Parsing means a
 * widget that stops emitting its tabs fails here rather than several optional
 * chains later against undefined.
 */
const networkViewSchema = z.looseObject({
  view: z.looseObject({
    blocks: z.array(
      z.looseObject({
        type: z.string(),
        tabs: z
          .array(
            z.looseObject({
              id: z.string(),
              blocks: z.array(
                z.looseObject({
                  type: z.string(),
                  filter: z
                    .looseObject({
                      options: z.array(z.looseObject({ value: z.string() })),
                    })
                    .optional(),
                  items: z
                    .array(
                      z.looseObject({
                        filterValues: z.array(z.string()).optional(),
                      }),
                    )
                    .optional(),
                }),
              ),
            }),
          )
          .optional(),
      }),
    ),
  }),
});

const tempDirs: string[] = [];

async function tempStorageDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "brains-agent-discovery-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

function createMockAgentCardFetch(
  cards: Record<string, Record<string, unknown>>,
): { fetch: FetchLike; calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    fetch: async (url, init): Promise<Response> => {
      const urlString = requestedUrl(url, init).toString();
      calls.push(urlString);
      const hostname = new URL(urlString).hostname;
      const card = cards[hostname];
      if (!card) return new Response("not found", { status: 404 });
      return new Response(JSON.stringify(card), { status: 200 });
    },
  };
}

function resolvePublicHostname(): Promise<string[]> {
  return Promise.resolve(["93.184.216.34"]);
}

function createMockPdsFetch(input: {
  repoDid: string;
  cid: string;
  record: typeof testBrainCardPayload.record;
}): { fetch: FetchLike; calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    fetch: async (url, init): Promise<Response> => {
      const urlString = requestedUrl(url, init).toString();
      calls.push(urlString);
      if (urlString === `https://plc.directory/${input.repoDid}`) {
        return Response.json({
          service: [
            {
              id: "#atproto_pds",
              type: "AtprotoPersonalDataServer",
              serviceEndpoint: "https://pds.example.com",
            },
          ],
        });
      }
      if (urlString.startsWith("https://pds.example.com/xrpc/")) {
        return Response.json({
          uri: `at://${input.repoDid}/ai.rizom.brain.card/self`,
          cid: input.cid,
          value: input.record,
        });
      }
      return new Response("not found", { status: 404 });
    },
  };
}

function createMockJwksFetch(jwksByDomain: Record<string, unknown>): {
  fetch: FetchLike;
  calls: string[];
} {
  const calls: string[] = [];
  return {
    calls,
    fetch: async (url, init): Promise<Response> => {
      const urlString = requestedUrl(url, init).toString();
      calls.push(urlString);
      const hostname = new URL(urlString).hostname;
      const jwks = jwksByDomain[hostname];
      if (!jwks) return new Response("not found", { status: 404 });
      return Response.json(jwks);
    },
  };
}

const testBrainCardPayload = {
  repoDid: "did:plc:peer",
  uri: "at://did:plc:peer/ai.rizom.brain.card/self",
  cid: "bafy-peer-card",
  record: {
    $type: "ai.rizom.brain.card" as const,
    siteUrl: "https://peer.example.com",
    brain: {
      did: "did:web:peer.example.com",
      name: "Peer Brain",
      role: "assistant",
      purpose: "A peer brain discovered through ATProto.",
      values: ["collaboration"],
    },
    anchor: {
      did: "did:plc:anchor",
      name: "Peer Owner",
      category: "person",
      kind: "professional",
    },
    model: "ranger",
    version: "0.2.0-test",
    skills: [
      {
        id: "research",
        name: "Research",
        description: "Research topics for collaborators.",
        tags: ["research"],
      },
    ],
    createdAt: "2026-06-02T12:00:00.000Z",
    updatedAt: "2026-06-02T12:30:00.000Z",
  },
};

describe("AgentDiscoveryPlugin", () => {
  it("should not auto-create agents from a2a call completion events", async () => {
    const harness = createPluginHarness<Plugin>({});

    await installAll(harness, agentDiscoveryPlugins());

    await harness.sendMessage(
      "a2a:call:completed",
      { domain: "yeehaa.io" },
      "a2a",
    );

    const agent = await harness.getEntityService().getEntity({
      entityType: "agent",
      id: "yeehaa.io",
    });
    expect(agent).toBeNull();

    await harness.reset();
  });

  // Brains no longer copy what other brains publish: the pieces a brain kept
  // before are deleted, with their files, when it starts.
  it("deletes the network pieces a brain kept before", async () => {
    const harness = createPluginHarness<Plugin>({});
    await harness.getEntityService().createEntity({
      entity: {
        id: "plc-peer--post--a",
        entityType: "network-piece",
        content: "Another brain's post",
        metadata: {},
      },
    });

    await installAll(harness, agentDiscoveryPlugins());

    expect(
      await harness.getEntityService().listEntities({
        entityType: "network-piece",
        options: { filter: { visibilityScope: "restricted" } },
      }),
    ).toEqual([]);

    await harness.reset();
  });

  it("does not register system_create URL interception for agent contacts", async () => {
    const harness = createPluginHarness<Plugin>({});

    await installAll(harness, agentDiscoveryPlugins());

    expect(
      harness.getEntityRegistry().getCreateInterceptor("agent"),
    ).toBeUndefined();

    await harness.reset();
  });

  it("registers known-agent card refresh as a daily recurring check", async () => {
    const harness = createPluginHarness<Plugin>({});
    const shell = harness.getMockShell();
    let registered: { id: string; cadence: string } | undefined;
    shell.getRecurringChecks = (): ReturnType<
      typeof shell.getRecurringChecks
    > => ({
      register: (check): (() => void) => {
        registered = check;
        return () => {};
      },
    });

    await installAll(harness, agentDiscoveryPlugins());

    expect(registered).toMatchObject({
      id: "agent-card-refresh",
      cadence: "daily",
    });
    await harness.reset();
  });

  it("refreshes known agent cards from the recurring check", async () => {
    const harness = createPluginHarness<Plugin>({});
    const shell = harness.getMockShell();
    let run:
      ((context: { signal: AbortSignal }) => Promise<unknown>) | undefined;
    shell.getRecurringChecks = (): ReturnType<
      typeof shell.getRecurringChecks
    > => ({
      register: (check): (() => void) => {
        if (check.id === "agent-card-refresh") run = check.run;
        return () => {};
      },
    });
    const updatedRecord = {
      ...testBrainCardPayload.record,
      brain: {
        ...testBrainCardPayload.record.brain,
        name: "Updated Peer Brain",
        purpose: "Updated remote purpose.",
      },
      anchor: {
        ...testBrainCardPayload.record.anchor,
        name: "Updated Peer Owner",
      },
      updatedAt: "2026-07-22T10:00:00.000Z",
    };
    const fetchMock = createMockPdsFetch({
      repoDid: testBrainCardPayload.repoDid,
      cid: "bafy-updated-card",
      record: updatedRecord,
    });

    await installAll(
      harness,
      agentDiscoveryPlugins({
        fetch: fetchMock.fetch,
        resolveHostname: resolvePublicHostname,
      }),
    );
    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "peer.example.com",
        name: "Old cached owner",
        brainName: "Old cached brain",
        url: "https://peer.example.com/a2a",
        status: "approved",
        notes: "Local trust note.",
      }),
    });
    const staleAgent = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(staleAgent).not.toBeNull();
    if (!staleAgent) throw new Error("Expected stale agent fixture");
    await harness.getEntityService().updateEntity({
      entity: {
        ...staleAgent,
        metadata: {
          name: "Old cached owner",
          url: "https://peer.example.com/a2a",
          status: "approved",
          discoveredAt: "2026-03-31T00:00:00.000Z",
          slug: "peer-example-com",
          repoDid: testBrainCardPayload.repoDid,
          cardUri: testBrainCardPayload.uri,
        },
      },
    });
    await recordRefreshState(shell.getRuntimeState(), "peer.example.com", {
      cid: "bafy-old-card",
    });

    await run?.({ signal: new AbortController().signal });

    const agent = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(agent?.metadata.status).toBe("approved");
    expect(agent?.metadata.name).toBe("Updated Peer Owner");
    expect(
      (await refreshState(shell.getRuntimeState(), "peer.example.com"))?.cid,
    ).toBe("bafy-updated-card");
    expect(agent?.content).toContain("Updated remote purpose.");
    expect(agent?.content).toContain("Local trust note.");
    // Exactly the card's DID document and its record, through the fetch
    // the package was given: nothing else is asked of the network.
    expect(fetchMock.calls).toEqual([
      `https://plc.directory/${testBrainCardPayload.repoDid}`,
      expect.stringMatching(/^https:\/\/pds\.example\.com\/xrpc\//),
    ]);
    await harness.reset();
  });

  it("keeps unchanged cards from churning entity writes", async () => {
    const harness = createPluginHarness<Plugin>({});
    const shell = harness.getMockShell();
    let run:
      ((context: { signal: AbortSignal }) => Promise<unknown>) | undefined;
    shell.getRecurringChecks = (): ReturnType<
      typeof shell.getRecurringChecks
    > => ({
      register: (check): (() => void) => {
        if (check.id === "agent-card-refresh") run = check.run;
        return () => {};
      },
    });
    const fetchMock = createMockPdsFetch({
      repoDid: testBrainCardPayload.repoDid,
      cid: "bafy-peer-card",
      record: testBrainCardPayload.record,
    });
    const original = createTestAgent({
      id: "peer.example.com",
      name: "Peer Owner",
      brainName: "Peer Brain",
      url: "https://peer.example.com",
      status: "approved",
    });
    original.metadata = {
      ...original.metadata,
      repoDid: testBrainCardPayload.repoDid,
      cardUri: testBrainCardPayload.uri,
    };
    original.updated = "2026-03-31T00:00:00.000Z";

    await installAll(
      harness,
      agentDiscoveryPlugins({
        fetch: fetchMock.fetch,
        resolveHostname: resolvePublicHostname,
      }),
    );
    await harness.getEntityService().createEntity({ entity: original });
    await recordRefreshState(shell.getRuntimeState(), "peer.example.com", {
      cid: "bafy-peer-card",
    });

    await run?.({ signal: new AbortController().signal });

    const agent = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(agent?.updated).toBe("2026-03-31T00:00:00.000Z");
    expect(
      await refreshState(shell.getRuntimeState(), "peer.example.com"),
    ).toEqual({
      cid: "bafy-peer-card",
    });
    await harness.reset();
  });

  it("records refresh errors without dropping the last good snapshot", async () => {
    const harness = createPluginHarness<Plugin>({});
    const shell = harness.getMockShell();
    let run:
      ((context: { signal: AbortSignal }) => Promise<unknown>) | undefined;
    shell.getRecurringChecks = (): ReturnType<
      typeof shell.getRecurringChecks
    > => ({
      register: (check): (() => void) => {
        if (check.id === "agent-card-refresh") run = check.run;
        return () => {};
      },
    });
    const calls: string[] = [];
    const fetchMock: FetchLike = async (url, init) => {
      calls.push(requestedUrl(url, init).toString());
      return new Response("unavailable", { status: 503 });
    };
    const original = createTestAgent({
      id: "peer.example.com",
      name: "Peer Owner",
      brainName: "Peer Brain",
      url: "https://peer.example.com/a2a",
      status: "approved",
      notes: "Local trust note.",
    });
    original.metadata = {
      ...original.metadata,
      repoDid: testBrainCardPayload.repoDid,
      cardUri: testBrainCardPayload.uri,
    };

    await installAll(
      harness,
      agentDiscoveryPlugins({
        fetch: fetchMock,
        resolveHostname: resolvePublicHostname,
      }),
    );
    await harness.getEntityService().createEntity({ entity: original });
    await recordRefreshState(shell.getRuntimeState(), "peer.example.com", {
      cid: "bafy-last-good-card",
    });

    await run?.({ signal: new AbortController().signal });

    const agent = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    // A failed check changes the refresh record, not the agent.
    expect(agent?.updated).toBe(original.updated);
    const failed = await refreshState(
      shell.getRuntimeState(),
      "peer.example.com",
    );
    expect(failed?.cid).toBe("bafy-last-good-card");
    expect(failed?.lastError).toContain("PLC lookup failed");
    expect(failed?.failureCount).toBe(1);
    expect(failed?.unavailableAt).toBeUndefined();
    expect(agent?.content).toContain("Local trust note.");
    expect(calls).toEqual([
      `https://plc.directory/${testBrainCardPayload.repoDid}`,
    ]);

    await run?.({ signal: new AbortController().signal });
    await run?.({ signal: new AbortController().signal });
    const repeatedlyUnavailable = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(repeatedlyUnavailable?.metadata.status).toBe("approved");
    const unavailable = await refreshState(
      shell.getRuntimeState(),
      "peer.example.com",
    );
    expect(unavailable?.failureCount).toBe(3);
    expect(unavailable?.unavailableAt).toBeDefined();
    await harness.reset();
  });

  it("rejects a private PDS endpoint during known-card refresh", async () => {
    const harness = createPluginHarness<Plugin>({});
    const shell = harness.getMockShell();
    let run:
      ((context: { signal: AbortSignal }) => Promise<unknown>) | undefined;
    shell.getRecurringChecks = (): ReturnType<
      typeof shell.getRecurringChecks
    > => ({
      register: (check): (() => void) => {
        if (check.id === "agent-card-refresh") run = check.run;
        return () => {};
      },
    });
    const calls: string[] = [];
    const hostileFetch: FetchLike = async (url, init) => {
      const value = requestedUrl(url, init).toString();
      calls.push(value);
      if (value.startsWith("https://plc.directory/")) {
        return Response.json({
          service: [
            {
              id: "#atproto_pds",
              serviceEndpoint: "https://127.0.0.1:3000",
            },
          ],
        });
      }
      return Response.json({ message: "should not fetch" });
    };
    const original = createTestAgent({
      id: "peer.example.com",
      url: "https://peer.example.com",
      status: "approved",
    });
    original.metadata = {
      ...original.metadata,
      repoDid: testBrainCardPayload.repoDid,
      cardUri: testBrainCardPayload.uri,
    };

    // The safe fetch resolves each hostname before calling the injected fetch,
    // so stub the resolver too: without it this reaches the real DNS resolver
    // for plc.directory. The private PDS endpoint is an IP literal and is
    // rejected without resolution, which is what this test asserts.
    await installAll(
      harness,
      agentDiscoveryPlugins({
        fetch: hostileFetch,
        resolveHostname: resolvePublicHostname,
      }),
    );
    await harness.getEntityService().createEntity({ entity: original });
    await run?.({ signal: new AbortController().signal });

    expect(calls).toEqual([
      `https://plc.directory/${testBrainCardPayload.repoDid}`,
    ]);
    expect(
      (await refreshState(shell.getRuntimeState(), "peer.example.com"))
        ?.lastError,
    ).toContain("non-public");
    await harness.reset();
  });

  it("clears unavailable state when the same card snapshot reappears", async () => {
    const harness = createPluginHarness<Plugin>({});
    const shell = harness.getMockShell();
    let run:
      ((context: { signal: AbortSignal }) => Promise<unknown>) | undefined;
    shell.getRecurringChecks = (): ReturnType<
      typeof shell.getRecurringChecks
    > => ({
      register: (check): (() => void) => {
        if (check.id === "agent-card-refresh") run = check.run;
        return () => {};
      },
    });
    const available = createMockPdsFetch({
      repoDid: testBrainCardPayload.repoDid,
      cid: testBrainCardPayload.cid,
      record: testBrainCardPayload.record,
    });
    let failing = true;
    const fetchMock: FetchLike = (url, init) =>
      failing
        ? Promise.resolve(new Response("unavailable", { status: 503 }))
        : available.fetch(url, init);
    const original = createTestAgent({
      id: "peer.example.com",
      name: "Peer Owner",
      brainName: "Peer Brain",
      url: "https://peer.example.com",
      status: "approved",
    });
    original.metadata = {
      ...original.metadata,
      repoDid: testBrainCardPayload.repoDid,
      cardUri: testBrainCardPayload.uri,
    };

    await installAll(
      harness,
      agentDiscoveryPlugins({
        fetch: fetchMock,
        resolveHostname: resolvePublicHostname,
      }),
    );
    await harness.getEntityService().createEntity({ entity: original });
    await recordRefreshState(shell.getRuntimeState(), "peer.example.com", {
      cid: testBrainCardPayload.cid,
    });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await run?.({ signal: new AbortController().signal });
    }
    failing = false;
    await run?.({ signal: new AbortController().signal });

    const recovered = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(recovered?.metadata.status).toBe("approved");
    expect(
      await refreshState(shell.getRuntimeState(), "peer.example.com"),
    ).toEqual({
      cid: testBrainCardPayload.cid,
    });
    await harness.reset();
  });

  it("registers the directory scan as a daily recurring check", async () => {
    const harness = createPluginHarness<Plugin>({});
    const shell = harness.getMockShell();
    let registered: { id: string; cadence: string } | undefined;
    shell.getRecurringChecks = (): ReturnType<
      typeof shell.getRecurringChecks
    > => ({
      register: (check): (() => void) => {
        registered = check;
        return () => {};
      },
    });

    await installAll(harness, agentToolsPlugins());

    expect(registered).toMatchObject({
      id: "directory-scan",
      cadence: "daily",
    });
    await harness.reset();
  });

  it("registers agent_connect as the canonical confirmation-gated A2A verification tool", async () => {
    const harness = createPluginHarness<Plugin>({});
    const fetchMock = createMockAgentCardFetch({
      "connect-followup.example": createAgentCard("connect-followup.example"),
    });

    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins({ fetch: fetchMock.fetch }));

    const tool = harness
      .getCapabilities()
      .tools.find((candidate) => candidate.name === "agent_connect");
    expect(tool?.visibility).toBe("trusted");
    expect(tool?.sideEffects).toBe("external");
    expect(tool?.description).toContain("/.well-known/agent-card.json");
    expect(tool?.description).toContain(
      "preserve the full URL including its path",
    );
    expect(tool?.description).toContain(
      "ask what to connect before calling any tool",
    );
    expect(tool?.description).toContain(
      "Call this tool without confirmed on the initial request",
    );
    expect(tool?.description).toContain(
      "Never use this tool for a request to approve or archive an existing saved contact",
    );
    expect(tool?.description).toContain("agent_set_standing");
    expect(tool?.description).not.toContain("system_update");
    expect(tool?.description).not.toContain("prior conversation turn");

    const confirmation = await harness.executeTool("agent_connect", {
      source: { kind: "url", url: "connect-followup.example" },
    });

    expectConfirmation(confirmation);
    expect(confirmation.toolName).toBe("agent_connect");
    expect(confirmation.summary).toBe(
      "Verify and connect agent connect-followup.example?",
    );
    const args = confirmationArgs(confirmation);
    expect(args).toMatchObject({
      source: { kind: "url", url: "connect-followup.example" },
      confirmed: true,
    });
    expect(typeof args["confirmationToken"]).toBe("string");

    const result = await harness.executeTool("agent_connect", args);

    expectSuccess(result);
    expect(result.data).toMatchObject({
      status: "approved",
      entityId: "connect-followup.example",
      connected: true,
      created: true,
      a2aEndpoint: "https://connect-followup.example/a2a",
      skills: [
        {
          name: "Research",
          description: "Research topics for collaborators.",
          tags: ["research"],
        },
      ],
    });
    expect(fetchMock.calls).toEqual([
      "https://connect-followup.example/.well-known/agent-card.json",
    ]);

    const saved = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "connect-followup.example",
      },
      agentEntitySchema,
    );
    expect(saved?.metadata.status).toBe("approved");
    expect(saved?.metadata.url).toBe("https://connect-followup.example/a2a");
    expect(saved?.content).toContain("Research");

    await harness.reset();
  });

  it("confirms agent_connect when both calls come over the tool bus, as MCP sends them", async () => {
    const harness = createPluginHarness<Plugin>({});
    const fetchMock = createMockAgentCardFetch({
      "connect-mcp.example": createAgentCard("connect-mcp.example"),
    });

    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins({ fetch: fetchMock.fetch }));

    const confirmation = await overTheToolBus(harness, "agent_connect", {
      source: { kind: "url", url: "connect-mcp.example" },
    });
    expectConfirmation(confirmation);

    const result = await overTheToolBus(
      harness,
      "agent_connect",
      confirmationArgs(confirmation),
    );

    expectSuccess(result);
    expect(result.data).toMatchObject({
      status: "approved",
      entityId: "connect-mcp.example",
      connected: true,
    });
    await harness.reset();
  });

  it("registers agent_set_standing as the explicit inbound trust tool", async () => {
    const harness = createPluginHarness<Plugin>({});

    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins());

    const tool = harness
      .getCapabilities()
      .tools.find((candidate) => candidate.name === "agent_set_standing");
    expect(tool?.visibility).toBe("admin");
    expect(tool?.sideEffects).toBe("external");
    expect(tool?.description).toContain("inbound A2A trust");
    expect(tool?.description).toContain("does not add or remove");

    await harness.reset();
  });

  it("agent_set_standing pins a peer key for inbound trusted access", async () => {
    const harness = createPluginHarness<Plugin>({});
    const authPlugin = authServicePlugin({
      storageDir: await tempStorageDir(),
      issuer: "https://local.example",
    });
    const remoteAuth = new AuthService({
      storageDir: await tempStorageDir(),
      issuer: "https://trust.example",
    });
    const remoteJwks = await remoteAuth.getJwks();
    const remoteA2AKey = remoteJwks.keys.find((key) => key.alg === "EdDSA");
    if (!remoteA2AKey) throw new Error("Expected remote A2A public key");
    const fetchMock = createMockJwksFetch({ "trust.example": remoteJwks });

    await harness.installPlugin(authPlugin);
    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins({ fetch: fetchMock.fetch }));
    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "trust.example",
        name: "Trusted Peer",
        url: "https://trust.example/a2a",
        status: "approved",
      }),
    });

    const confirmation = await harness.executeTool("agent_set_standing", {
      agent: "trust.example",
      level: "trusted",
    });
    expectConfirmation(confirmation);
    expect(confirmation.toolName).toBe("agent_set_standing");
    expect(confirmation.summary).toBe(
      "Grant inbound trusted A2A access to trust.example?",
    );
    expect(confirmation.preview).toContain(keyFingerprint(remoteA2AKey));

    const activeAuth = harness.getMockShell().getAuthRegistry().get();
    if (!(activeAuth instanceof AuthService))
      throw new Error("Expected active auth service");
    const owner = await activeAuth.createUser({
      displayName: "Owner",
      role: "admin",
    });
    const trustChanges: unknown[] = [];
    harness
      .getMockShell()
      .getMessageBus()
      .subscribe(a2aPeerTrustChangedChannel.name, async (message) => {
        trustChanges.push(message.payload);
        return { success: true };
      });
    const result = await harness.executeTool(
      "agent_set_standing",
      confirmationArgs(confirmation),
      { actor: { kind: "user", userId: owner.userId } },
    );

    expectSuccess(result);
    expect(result.data).toMatchObject({
      agent: "trust.example",
      level: "trusted",
      keyFingerprint: keyFingerprint(remoteA2AKey),
    });
    expect(await activeAuth.getA2APeerTrust("trust.example")).toMatchObject({
      domain: "trust.example",
      grantedLevel: "trusted",
      keyFingerprint: keyFingerprint(remoteA2AKey),
    });
    expect(trustChanges).toEqual([
      { domain: "trust.example", level: "trusted" },
    ]);
    expect(fetchMock.calls).toEqual([
      "https://trust.example/.well-known/jwks.json",
    ]);
    expect(await activeAuth.listAuditEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorUserId: owner.userId,
          action: "auth.a2a_peer_trust.granted",
          targetId: "trust.example",
        }),
      ]),
    );

    await authPlugin.shutdown?.();
    await harness.reset();
  });

  it("agent_set_standing fetches no peer key from a host on a private address", async () => {
    const harness = createPluginHarness<Plugin>({});
    const authPlugin = authServicePlugin({
      storageDir: await tempStorageDir(),
      issuer: "https://local.example",
    });
    const fetchMock = createMockJwksFetch({ "inside.example": { keys: [] } });
    await harness.installPlugin(authPlugin);
    await installAll(harness, agentDiscoveryPlugins());
    await installAll(
      harness,
      agentToolsPlugins({
        fetch: fetchMock.fetch,
        resolveHostname: async () => ["169.254.169.254"],
      }),
    );
    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "inside.example",
        name: "Inside",
        url: "https://inside.example/a2a",
        status: "approved",
      }),
    });

    const result = await harness.executeTool("agent_set_standing", {
      agent: "inside.example",
      level: "trusted",
    });

    expect(result).toMatchObject({ success: false, code: "jwks_unavailable" });
    expect(fetchMock.calls).toEqual([]);

    await authPlugin.shutdown?.();
    await harness.reset();
  });

  async function standingBrain(status: "discovered" | "approved"): Promise<{
    harness: ReturnType<typeof createPluginHarness<Plugin>>;
    auth: AuthService;
    /** Whether runtime state holds an approval for the peer. */
    approved: () => Promise<boolean>;
    /** Approve the peer as an admin's tool call would have. */
    approve: () => Promise<void>;
    statusOf: () => Promise<unknown>;
    close: () => Promise<void>;
  }> {
    const harness = createPluginHarness<Plugin>({});
    const authPlugin = authServicePlugin({
      storageDir: await tempStorageDir(),
      issuer: "https://local.example",
    });
    await harness.installPlugin(authPlugin);
    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins());
    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "peer.example",
        name: "Peer",
        url: "https://peer.example/a2a",
        status,
      }),
    });
    const auth = harness.getMockShell().getAuthRegistry().get();
    if (!(auth instanceof AuthService))
      throw new Error("Expected active auth service");
    const approvals = contactApprovalStore(
      harness.getMockShell().getRuntimeState(),
    );
    return {
      harness,
      auth,
      approved: () => approvals.has("peer.example"),
      approve: () =>
        approvals.set("peer.example", {
          approvedAt: "2026-11-26T00:00:00.000Z",
        }),
      statusOf: async () =>
        (
          await harness.getEntityService().getEntity({
            entityType: "agent",
            id: "peer.example",
            visibilityScope: "restricted",
          })
        )?.metadata["status"],
      close: async (): Promise<void> => {
        await authPlugin.shutdown?.();
        await harness.reset();
      },
    };
  }

  it("agent_set_standing approves contacting a peer, in runtime state and on its entry", async () => {
    const brain = await standingBrain("discovered");

    const confirmation = await brain.harness.executeTool("agent_set_standing", {
      agent: "peer.example",
      contact: "approved",
    });
    expectConfirmation(confirmation);
    expect(confirmation.summary).toBe("Approve contacting peer.example?");
    // Asking is not approving.
    expect(await brain.approved()).toBe(false);

    const result = await brain.harness.executeTool(
      "agent_set_standing",
      confirmationArgs(confirmation),
    );

    expectSuccess(result);
    expect(result.data).toMatchObject({
      agent: "peer.example",
      contact: "approved",
    });
    expect(await brain.approved()).toBe(true);
    expect(await brain.statusOf()).toBe("approved");
    await brain.close();
  });

  it("agent_set_standing archives a peer: the approval is revoked and its entry says so", async () => {
    const brain = await standingBrain("approved");
    await brain.approve();

    const confirmation = await brain.harness.executeTool("agent_set_standing", {
      agent: "peer.example",
      contact: "archived",
    });
    expectConfirmation(confirmation);
    expect(confirmation.summary).toBe(
      "Archive peer.example and stop contacting it?",
    );
    const result = await brain.harness.executeTool(
      "agent_set_standing",
      confirmationArgs(confirmation),
    );

    expectSuccess(result);
    expect(await brain.approved()).toBe(false);
    expect(await brain.statusOf()).toBe("archived");
    await brain.close();
  });

  it("agent_set_standing archiving a trusted peer revokes its inbound trust, and restoring it does not give it back", async () => {
    const brain = await standingBrain("approved");
    await brain.approve();
    await brain.auth.grantA2APeerTrust({
      domain: "peer.example",
      keyFingerprint: "fingerprint-1",
      grantedLevel: "trusted",
    });
    const owner = await brain.auth.createUser({
      displayName: "Owner",
      role: "admin",
    });
    const trustChanges: unknown[] = [];
    brain.harness
      .getMockShell()
      .getMessageBus()
      .subscribe(a2aPeerTrustChangedChannel.name, async (message) => {
        trustChanges.push(message.payload);
        return { success: true };
      });

    const confirmation = await brain.harness.executeTool("agent_set_standing", {
      agent: "peer.example",
      contact: "archived",
    });
    expectConfirmation(confirmation);
    expect(confirmation.preview).toContain(
      "Its trusted inbound access is revoked, and restoring it later does not give that back.",
    );
    expect(confirmation.preview).not.toContain("inbound trust is not changed");
    // Asking is not revoking.
    expect(await brain.auth.getA2APeerTrust("peer.example")).toBeDefined();

    const result = await brain.harness.executeTool(
      "agent_set_standing",
      confirmationArgs(confirmation),
      { actor: { kind: "user", userId: owner.userId } },
    );

    expectSuccess(result);
    expect(result.data).toEqual({
      agent: "peer.example",
      contact: "archived",
      trustRevoked: true,
    });
    expect(await brain.approved()).toBe(false);
    expect(await brain.auth.getA2APeerTrust("peer.example")).toBeUndefined();
    expect(trustChanges).toEqual([{ domain: "peer.example", level: "public" }]);
    expect(await brain.auth.listAuditEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorUserId: owner.userId,
          action: "auth.a2a_peer_trust.revoked",
          targetId: "peer.example",
        }),
      ]),
    );

    const restore = await brain.harness.executeTool("agent_set_standing", {
      agent: "peer.example",
      contact: "approved",
    });
    expectConfirmation(restore);
    expectSuccess(
      await brain.harness.executeTool(
        "agent_set_standing",
        confirmationArgs(restore),
      ),
    );
    expect(await brain.approved()).toBe(true);
    expect(await brain.auth.getA2APeerTrust("peer.example")).toBeUndefined();
    expect(trustChanges).toHaveLength(1);
    await brain.close();
  });

  it("agent_set_standing archiving an untrusted peer changes no trust and says nothing about it", async () => {
    const brain = await standingBrain("approved");
    await brain.approve();
    const trustChanges: unknown[] = [];
    brain.harness
      .getMockShell()
      .getMessageBus()
      .subscribe(a2aPeerTrustChangedChannel.name, async (message) => {
        trustChanges.push(message.payload);
        return { success: true };
      });

    const confirmation = await brain.harness.executeTool("agent_set_standing", {
      agent: "peer.example",
      contact: "archived",
    });
    expectConfirmation(confirmation);
    expect(confirmation.preview).toBe(
      "This brain will stop contacting peer.example, and its entry will be archived.",
    );
    const result = await brain.harness.executeTool(
      "agent_set_standing",
      confirmationArgs(confirmation),
    );

    expectSuccess(result);
    expect(result.data).toEqual({ agent: "peer.example", contact: "archived" });
    expect(trustChanges).toEqual([]);
    await brain.close();
  });

  it("agent_set_standing approving leaves inbound trust alone, and revoking trust leaves the contact approved", async () => {
    const brain = await standingBrain("discovered");
    await brain.auth.grantA2APeerTrust({
      domain: "peer.example",
      keyFingerprint: "fingerprint-1",
      grantedLevel: "trusted",
    });

    const approval = await brain.harness.executeTool("agent_set_standing", {
      agent: "peer.example",
      contact: "approved",
    });
    expectConfirmation(approval);
    await brain.harness.executeTool(
      "agent_set_standing",
      confirmationArgs(approval),
    );
    expect(await brain.auth.getA2APeerTrust("peer.example")).toMatchObject({
      grantedLevel: "trusted",
    });

    const revocation = await brain.harness.executeTool("agent_set_standing", {
      agent: "peer.example",
      level: "public",
    });
    expectConfirmation(revocation);
    await brain.harness.executeTool(
      "agent_set_standing",
      confirmationArgs(revocation),
    );
    expect(await brain.approved()).toBe(true);
    await brain.close();
  });

  it("agent_set_standing approves a peer on a brain with no auth service", async () => {
    // A headless brain has the agent directory and no auth runtime.
    const harness = createPluginHarness<Plugin>({});
    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins());
    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "peer.example",
        name: "Peer",
        url: "https://peer.example/a2a",
        status: "discovered",
      }),
    });

    const confirmation = await harness.executeTool("agent_set_standing", {
      agent: "peer.example",
      contact: "approved",
    });
    expectConfirmation(confirmation);
    expectSuccess(
      await harness.executeTool(
        "agent_set_standing",
        confirmationArgs(confirmation),
      ),
    );

    expect(
      await contactApprovalStore(harness.getMockShell().getRuntimeState()).has(
        "peer.example",
      ),
    ).toBe(true);
    await harness.reset();
  });

  it("agent_set_standing refuses a request that sets neither contact nor trust", async () => {
    const brain = await standingBrain("discovered");

    const result = await brain.harness.executeTool("agent_set_standing", {
      agent: "peer.example",
    });

    expect(result).toMatchObject({ success: false });
    await brain.close();
  });

  it("agent_set_standing revokes inbound trusted access", async () => {
    const harness = createPluginHarness<Plugin>({});
    const authPlugin = authServicePlugin({
      storageDir: await tempStorageDir(),
      issuer: "https://local.example",
    });

    await harness.installPlugin(authPlugin);
    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins());
    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "trust.example",
        name: "Trusted Peer",
        url: "https://trust.example/a2a",
        status: "approved",
      }),
    });
    const activeAuth = harness.getMockShell().getAuthRegistry().get();
    if (!(activeAuth instanceof AuthService))
      throw new Error("Expected active auth service");
    await activeAuth.grantA2APeerTrust({
      domain: "trust.example",
      keyFingerprint: "fingerprint-1",
      grantedLevel: "trusted",
    });

    const confirmation = await harness.executeTool("agent_set_standing", {
      agent: "trust.example",
      level: "public",
    });
    expectConfirmation(confirmation);
    expect(confirmation.summary).toBe(
      "Revoke inbound trusted A2A access from trust.example?",
    );

    const result = await harness.executeTool(
      "agent_set_standing",
      confirmationArgs(confirmation),
    );

    expectSuccess(result);
    expect(result.data).toMatchObject({
      agent: "trust.example",
      level: "public",
    });
    expect(await activeAuth.getA2APeerTrust("trust.example")).toBeUndefined();

    await authPlugin.shutdown?.();
    await harness.reset();
  });

  it("confirms agent_set_standing when both calls come over the tool bus, as MCP sends them", async () => {
    const harness = createPluginHarness<Plugin>({});
    const authPlugin = authServicePlugin({
      storageDir: await tempStorageDir(),
      issuer: "https://local.example",
    });

    await harness.installPlugin(authPlugin);
    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins());
    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "trust-mcp.example",
        name: "Trusted Peer",
        url: "https://trust-mcp.example/a2a",
        status: "approved",
      }),
    });
    const activeAuth = harness.getMockShell().getAuthRegistry().get();
    if (!(activeAuth instanceof AuthService))
      throw new Error("Expected active auth service");
    await activeAuth.grantA2APeerTrust({
      domain: "trust-mcp.example",
      keyFingerprint: "fingerprint-1",
      grantedLevel: "trusted",
    });

    const confirmation = await overTheToolBus(harness, "agent_set_standing", {
      agent: "trust-mcp.example",
      level: "public",
    });
    expectConfirmation(confirmation);

    const result = await overTheToolBus(
      harness,
      "agent_set_standing",
      confirmationArgs(confirmation),
    );

    expectSuccess(result);
    expect(
      await activeAuth.getA2APeerTrust("trust-mcp.example"),
    ).toBeUndefined();

    await authPlugin.shutdown?.();
    await harness.reset();
  });

  it("returns not_an_agent when agent_connect cannot verify an Agent Card", async () => {
    const harness = createPluginHarness<Plugin>({});
    const fetchMock = createMockAgentCardFetch({});

    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins({ fetch: fetchMock.fetch }));

    const confirmation = await harness.executeTool("agent_connect", {
      source: { kind: "url", url: "missing.example" },
    });
    expectConfirmation(confirmation);

    const result = await harness.executeTool(
      "agent_connect",
      confirmationArgs(confirmation),
    );

    expect(result).toEqual({
      success: false,
      error: "Could not verify an A2A Agent Card for missing.example.",
      code: "not_an_agent",
    });
    expect(
      await harness.getEntityService().getEntity({
        entityType: "agent",
        id: "missing.example",
      }),
    ).toBeNull();

    await harness.reset();
  });

  it("refuses an Agent Card that claims another host, saving and overwriting nothing", async () => {
    const harness = createPluginHarness<Plugin>({});
    const fetchMock = createMockAgentCardFetch({
      "a.example": createAgentCard("b.example"),
    });

    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins({ fetch: fetchMock.fetch }));
    const claimed = createTestAgent({
      id: "b.example",
      name: "B",
      url: "https://b.example/a2a",
      status: "discovered",
      about: "The real b.example.",
    });
    await harness.getEntityService().createEntity({ entity: claimed });
    const before = await harness.getEntityService().getEntity({
      entityType: "agent",
      id: "b.example",
    });

    const confirmation = await harness.executeTool("agent_connect", {
      source: { kind: "url", url: "https://a.example" },
    });
    expectConfirmation(confirmation);
    const result = await harness.executeTool(
      "agent_connect",
      confirmationArgs(confirmation),
    );

    expect(result).toEqual({
      success: false,
      error:
        "Agent Card for a.example has an endpoint URL on another host, b.example (https://b.example/a2a). The endpoint must be https:// on a.example.",
      code: "untrusted_agent_card",
    });
    expect(
      await harness.getEntityService().getEntity({
        entityType: "agent",
        id: "a.example",
      }),
    ).toBeNull();
    expect(
      await harness.getEntityService().getEntity({
        entityType: "agent",
        id: "b.example",
      }),
    ).toEqual(before);

    await harness.reset();
  });

  it("refuses an http:// agent URL before confirmation or any request", async () => {
    const harness = createPluginHarness<Plugin>({});
    const fetchMock = createMockAgentCardFetch({
      "plain.example": createAgentCard("plain.example"),
    });

    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins({ fetch: fetchMock.fetch }));

    const result = await harness.executeTool("agent_connect", {
      source: { kind: "url", url: "http://plain.example" },
    });

    expect(result).toEqual({
      success: false,
      error: "Invalid agent URL. Agent URLs must use https://.",
      code: "invalid_agent_url",
    });
    expect(fetchMock.calls).toEqual([]);

    await harness.reset();
  });

  it("bounds the agent_connect card fetch with a timeout signal", async () => {
    const harness = createPluginHarness<Plugin>({});
    const signals: Array<AbortSignal | undefined> = [];
    const card = createMockAgentCardFetch({
      "bounded.example": createAgentCard("bounded.example"),
    });
    const recordingFetch: FetchLike = (url, init) => {
      signals.push(init?.signal ?? undefined);
      return card.fetch(url, init);
    };

    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins({ fetch: recordingFetch }));
    const confirmation = await harness.executeTool("agent_connect", {
      source: { kind: "url", url: "bounded.example" },
    });
    expectConfirmation(confirmation);
    expectSuccess(
      await harness.executeTool(
        "agent_connect",
        confirmationArgs(confirmation),
      ),
    );

    expect(signals).toHaveLength(1);
    expect(signals[0]).toBeInstanceOf(AbortSignal);

    await harness.reset();
  });

  it("rejects confirmed agent_connect args that do not match pending approval", async () => {
    const harness = createPluginHarness<Plugin>({});

    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins());

    const confirmation = await harness.executeTool("agent_connect", {
      source: { kind: "url", url: "connect-original.example" },
    });
    expectConfirmation(confirmation);

    const result = await harness.executeTool("agent_connect", {
      ...confirmationArgs(confirmation),
      source: { kind: "url", url: "connect-changed.example" },
    });

    expect(result).toEqual({
      success: false,
      error:
        "Confirmed agent connection arguments do not match the pending approval. Please request connection again and confirm the new approval.",
    });

    await harness.reset();
  });

  it("agent_connect approves an existing discovered agent", async () => {
    const harness = createPluginHarness<Plugin>({});
    const fetchMock = createMockAgentCardFetch({
      "yeehaa.io": createAgentCard("yeehaa.io"),
    });

    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins({ fetch: fetchMock.fetch }));
    await harness
      .getEntityService()
      .createEntity({ entity: makeAgentEntity("discovered") });

    const confirmation = await harness.executeTool("agent_connect", {
      source: { kind: "url", url: "https://yeehaa.io" },
    });
    expectConfirmation(confirmation);

    const result = await harness.executeTool(
      "agent_connect",
      confirmationArgs(confirmation),
    );

    expectSuccess(result);
    expect(result.data).toMatchObject({
      status: "approved",
      entityId: "yeehaa.io",
      connected: true,
      created: false,
    });

    const entities = await harness.getEntityService().listEntities({
      entityType: "agent",
    });
    expect(entities).toHaveLength(1);
    expect(entities[0]?.metadata["status"]).toBe("approved");
    expect(entities[0]?.content).toContain("status: approved");

    await harness.reset();
  });

  it("agent_connect refreshes an existing approved agent without downgrading approval", async () => {
    const harness = createPluginHarness<Plugin>({});
    const fetchMock = createMockAgentCardFetch({
      "yeehaa.io": createAgentCard("yeehaa.io"),
    });

    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins({ fetch: fetchMock.fetch }));
    await harness
      .getEntityService()
      .createEntity({ entity: makeAgentEntity("approved") });

    const confirmation = await harness.executeTool("agent_connect", {
      source: { kind: "url", url: "https://yeehaa.io" },
    });
    expectConfirmation(confirmation);

    const result = await harness.executeTool(
      "agent_connect",
      confirmationArgs(confirmation),
    );

    expectSuccess(result);
    expect(result.data).toMatchObject({
      status: "approved",
      entityId: "yeehaa.io",
      connected: true,
      created: false,
    });

    const entities = await harness.getEntityService().listEntities({
      entityType: "agent",
    });
    expect(entities).toHaveLength(1);
    expect(entities[0]?.metadata["status"]).toBe("approved");

    await harness.reset();
  });

  it("agent_connect keeps the name and the notes the owner gave an existing agent", async () => {
    const harness = createPluginHarness<Plugin>({});
    const fetchMock = createMockAgentCardFetch({
      "yeehaa.io": createAgentCard("yeehaa.io"),
    });

    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins({ fetch: fetchMock.fetch }));
    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "yeehaa.io",
        name: "Yeehaa",
        shownAs: "The Professor",
        url: "https://yeehaa.io/a2a",
        status: "approved",
        notes: "Met in Rotterdam.",
      }),
    });

    const confirmation = await harness.executeTool("agent_connect", {
      source: { kind: "url", url: "https://yeehaa.io" },
    });
    expectConfirmation(confirmation);
    expectSuccess(
      await harness.executeTool(
        "agent_connect",
        confirmationArgs(confirmation),
      ),
    );

    const agent = await harness
      .getEntityService()
      .getEntity({ entityType: "agent", id: "yeehaa.io" }, agentEntitySchema);
    expect(agent?.metadata.shownAs).toBe("The Professor");
    expect(agent?.content).toContain("shownAs: The Professor");
    expect(agent?.content).toContain("Met in Rotterdam.");
    // The card's own fields are refreshed.
    expect(agent?.content).toContain("Research topics for collaborators.");

    await harness.reset();
  });

  it("keeps the name the owner shows an agent under when its ATProto card refreshes", async () => {
    const harness = createPluginHarness<Plugin>({});
    await installAll(harness, agentDiscoveryPlugins());
    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "peer.example.com",
        name: "Peer Brain",
        shownAs: "The Peer",
        url: "https://peer.example.com/a2a",
        status: "approved",
      }),
    });

    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_DISCOVERED,
      testBrainCardPayload,
      "atproto",
    );

    const agent = await harness
      .getEntityService()
      .getEntity(
        { entityType: "agent", id: "peer.example.com" },
        agentEntitySchema,
      );
    expect(agent?.metadata.shownAs).toBe("The Peer");
    expect(agent?.content).toContain("shownAs: The Peer");
    expect(agent?.content).toContain("Research");

    await harness.reset();
  });

  it("creates a discovered agent from an ATProto brain card event", async () => {
    const harness = createPluginHarness<Plugin>({});
    const events: unknown[] = [];

    harness.subscribe(ATPROTO_BRAIN_DISCOVERED, async (message) => {
      events.push(message.payload);
      return { success: true };
    });

    await installAll(harness, agentDiscoveryPlugins());
    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_DISCOVERED,
      testBrainCardPayload,
      "atproto",
    );

    const agent = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(agent?.metadata.status).toBe("discovered");
    expect(agent?.metadata.url).toBe("https://peer.example.com");
    expect(agent?.metadata.name).toBe("Peer Owner");
    expect(agent?.metadata.repoDid).toBe("did:plc:peer");
    expect(agent?.metadata.brainDid).toBe("did:web:peer.example.com");
    expect(agent?.metadata.cardUri).toBe(testBrainCardPayload.uri);
    expect(agent?.content).toContain("Research");
    expect(events).toEqual([
      expect.objectContaining({
        agentId: "peer.example.com",
        status: "discovered",
        brainDid: "did:web:peer.example.com",
        anchorDid: "did:plc:anchor",
        cardUri: testBrainCardPayload.uri,
      }),
    ]);

    await harness.reset();
  });

  it("refreshes remote card fields without overwriting local relationship notes", async () => {
    const harness = createPluginHarness<Plugin>({});

    await installAll(harness, agentDiscoveryPlugins());
    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "peer.example.com",
        name: "Old cached owner",
        brainName: "Old cached brain",
        url: "https://peer.example.com/a2a",
        status: "approved",
        notes: "Local trust note. Do not overwrite.",
      }),
    });

    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_DISCOVERED,
      testBrainCardPayload,
      "atproto",
    );

    const agent = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(agent?.metadata.status).toBe("approved");
    expect(agent?.metadata.url).toBe("https://peer.example.com/a2a");
    expect(agent?.metadata.name).toBe("Peer Owner");
    expect(
      await refreshState(
        harness.getMockShell().getRuntimeState(),
        "peer.example.com",
      ),
    ).toEqual({ cid: "bafy-peer-card" });
    expect(agent?.content).toContain("name: Peer Owner");
    expect(agent?.content).toContain("brainName: Peer Brain");
    expect(agent?.content).toContain("Local trust note. Do not overwrite.");

    await harness.reset();
  });

  it("enriches an approved agent from an ATProto brain card without downgrading it", async () => {
    const harness = createPluginHarness<Plugin>({});
    const events: unknown[] = [];

    harness.subscribe(ATPROTO_BRAIN_CARD_REFRESHED, async (message) => {
      events.push(message.payload);
      return { success: true };
    });

    await installAll(harness, agentDiscoveryPlugins());
    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "peer.example.com",
        name: "Peer Brain",
        brainName: "Peer Brain",
        // Stored endpoint carries a path; enrichment must not overwrite it
        // with the card's bare siteUrl.
        url: "https://peer.example.com/a2a",
        status: "approved",
      }),
    });

    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_DISCOVERED,
      testBrainCardPayload,
      "atproto",
    );

    const agent = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(agent?.metadata.status).toBe("approved");
    expect(agent?.metadata.url).toBe("https://peer.example.com/a2a");
    expect(agent?.metadata.repoDid).toBe("did:plc:peer");
    expect(agent?.metadata.brainDid).toBe("did:web:peer.example.com");
    expect(
      (
        await refreshState(
          harness.getMockShell().getRuntimeState(),
          "peer.example.com",
        )
      )?.cid,
    ).toBe("bafy-peer-card");
    // Body is refreshed from the signed card: the card's public skills and
    // purpose replace the stale generated body.
    expect(agent?.content).toContain("Research");
    expect(agent?.content).not.toContain("Content Creation");
    expect(agent?.content).toContain(
      "A peer brain discovered through ATProto.",
    );
    expect(events).toEqual([
      expect.objectContaining({
        agentId: "peer.example.com",
        status: "approved",
        brainDid: "did:web:peer.example.com",
        anchorDid: "did:plc:anchor",
        cardUri: testBrainCardPayload.uri,
      }),
    ]);

    await harness.reset();
  });

  it("fails closed when a different repo DID claims an existing agent domain", async () => {
    const harness = createPluginHarness<Plugin>({});
    const conflicts: unknown[] = [];
    harness.subscribe(ATPROTO_BRAIN_CARD_CONFLICT, async (message) => {
      conflicts.push(message.payload);
      return { success: true };
    });
    await installAll(harness, agentDiscoveryPlugins());
    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_DISCOVERED,
      testBrainCardPayload,
      "atproto",
    );

    const before = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(before).toBeDefined();
    if (!before) throw new Error("Expected discovered agent");
    await harness.getEntityService().updateEntity({
      entity: {
        ...before,
        content: before.content.replace(
          "status: discovered",
          "status: approved",
        ),
        metadata: { ...before.metadata, status: "approved" },
      },
    });

    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_DISCOVERED,
      {
        ...testBrainCardPayload,
        repoDid: "did:plc:attacker",
        uri: "at://did:plc:attacker/ai.rizom.brain.card/self",
        cid: "bafy-attacker-card",
      },
      "atproto",
    );

    const after = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(after?.metadata.status).toBe("approved");
    expect(after?.metadata.repoDid).toBe("did:plc:peer");
    expect(
      (
        await refreshState(
          harness.getMockShell().getRuntimeState(),
          "peer.example.com",
        )
      )?.cid,
    ).toBe("bafy-peer-card");
    expect(conflicts).toEqual([
      expect.objectContaining({
        domain: "peer.example.com",
        existingRepoDid: "did:plc:peer",
        candidateRepoDid: "did:plc:attacker",
      }),
    ]);

    await harness.reset();
  });

  it("skips a brain card for an agent saved above public, announcing nothing", async () => {
    const harness = createPluginHarness<Plugin>({});
    const announced: string[] = [];
    for (const channel of [
      ATPROTO_BRAIN_DISCOVERED,
      ATPROTO_BRAIN_CARD_REFRESHED,
      ATPROTO_BRAIN_CARD_CONFLICT,
    ]) {
      harness.subscribe(channel, async () => {
        announced.push(channel);
        return { success: true };
      });
    }
    await installAll(harness, agentDiscoveryPlugins());
    await harness.getEntityService().createEntity({
      entity: {
        ...createTestAgent({
          id: "peer.example.com",
          name: "Kept",
          url: "https://peer.example.com",
          status: "approved",
        }),
        visibility: "restricted",
      },
    });
    const readHidden = (): Promise<AgentEntity | null> =>
      harness.getEntityService().getEntity(
        {
          entityType: "agent",
          id: "peer.example.com",
          visibilityScope: "restricted",
        },
        agentEntitySchema,
      );
    const before = await readHidden();

    for (const repoDid of ["did:plc:peer", "did:plc:attacker"]) {
      await harness.sendMessage(
        ATPROTO_BRAIN_CARD_DISCOVERED,
        { ...testBrainCardPayload, repoDid },
        "atproto",
      );
    }

    expect(await readHidden()).toEqual(before);
    expect(announced).toEqual([]);
    expect(
      await refreshState(
        harness.getMockShell().getRuntimeState(),
        "peer.example.com",
      ),
    ).toBeNull();

    await harness.reset();
  });

  it("marks a deleted remote card unavailable without revoking approval", async () => {
    const harness = createPluginHarness<Plugin>({});
    await installAll(harness, agentDiscoveryPlugins());
    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_DISCOVERED,
      testBrainCardPayload,
      "atproto",
    );

    const before = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(before).toBeDefined();
    if (!before) throw new Error("Expected discovered agent");
    await harness.getEntityService().updateEntity({
      entity: {
        ...before,
        content: before.content.replace(
          "status: discovered",
          "status: approved",
        ),
        metadata: { ...before.metadata, status: "approved" },
      },
    });

    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_UNAVAILABLE,
      {
        repoDid: "did:plc:peer",
        observedAt: "2026-07-22T13:00:00.000Z",
        staleAfter: "2026-07-23T13:00:00.000Z",
        reason: "deleted",
      },
      "atproto",
    );

    const after = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(after?.metadata.status).toBe("approved");
    const marked = await refreshState(
      harness.getMockShell().getRuntimeState(),
      "peer.example.com",
    );
    expect(marked?.unavailableAt).toBe("2026-07-22T13:00:00.000Z");
    expect(marked?.lastError).toContain("deleted");
    expect(marked?.staleAfter).toBe("2026-07-23T13:00:00.000Z");

    await harness.reset();
  });

  it("keeps the stale deadline when a later unavailable event carries none", async () => {
    const harness = createPluginHarness<Plugin>({});
    await installAll(harness, agentDiscoveryPlugins());
    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_DISCOVERED,
      testBrainCardPayload,
      "atproto",
    );
    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_UNAVAILABLE,
      {
        repoDid: "did:plc:peer",
        observedAt: "2026-07-22T13:00:00.000Z",
        staleAfter: "2026-07-23T13:00:00.000Z",
        reason: "deleted",
      },
      "atproto",
    );
    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_UNAVAILABLE,
      {
        repoDid: "did:plc:peer",
        observedAt: "2026-07-22T14:00:00.000Z",
        reason: "refresh-failed",
      },
      "atproto",
    );

    const kept = await refreshState(
      harness.getMockShell().getRuntimeState(),
      "peer.example.com",
    );
    expect(kept?.unavailableAt).toBe("2026-07-22T14:00:00.000Z");
    expect(kept?.lastError).toContain("refresh failed");
    expect(kept?.staleAfter).toBe("2026-07-23T13:00:00.000Z");

    await harness.reset();
  });

  it("archives an expired never-approved unavailable candidate", async () => {
    const harness = createPluginHarness<Plugin>({});
    const shell = harness.getMockShell();
    let run:
      ((context: { signal: AbortSignal }) => Promise<unknown>) | undefined;
    shell.getRecurringChecks = (): ReturnType<
      typeof shell.getRecurringChecks
    > => ({
      register: (check): (() => void) => {
        if (check.id === "agent-card-refresh") run = check.run;
        return () => {};
      },
    });
    const unavailableFetch: FetchLike = async () =>
      new Response("unavailable", { status: 503 });
    await installAll(
      harness,
      agentDiscoveryPlugins({
        fetch: unavailableFetch,
        resolveHostname: resolvePublicHostname,
      }),
    );
    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_DISCOVERED,
      testBrainCardPayload,
      "atproto",
    );
    await harness.sendMessage(
      ATPROTO_BRAIN_CARD_UNAVAILABLE,
      {
        repoDid: "did:plc:peer",
        observedAt: "2026-07-21T13:00:00.000Z",
        staleAfter: "2026-07-22T13:00:00.000Z",
        reason: "deleted",
      },
      "atproto",
    );

    await run?.({ signal: new AbortController().signal });

    const expired = await harness.getEntityService().getEntity(
      {
        entityType: "agent",
        id: "peer.example.com",
      },
      agentEntitySchema,
    );
    expect(expired?.metadata.status).toBe("archived");
    await harness.reset();
  });

  it("starts an agent's refresh record from nothing its file still carries", async () => {
    const harness = createPluginHarness<Plugin>({});
    const shell = harness.getMockShell();
    let run:
      ((context: { signal: AbortSignal }) => Promise<unknown>) | undefined;
    shell.getRecurringChecks = (): ReturnType<
      typeof shell.getRecurringChecks
    > => ({
      register: (check): (() => void) => {
        if (check.id === "agent-card-refresh") run = check.run;
        return () => {};
      },
    });
    const unavailableFetch: FetchLike = async () =>
      new Response("unavailable", { status: 503 });
    await installAll(
      harness,
      agentDiscoveryPlugins({
        fetch: unavailableFetch,
        resolveHostname: resolvePublicHostname,
      }),
    );
    // Imported as directory sync imports a file.
    await harness.getEntityService().createEntityFromMarkdown({
      input: {
        entityType: "agent",
        id: "peer.example.com",
        markdown: agentFileWithCardState(),
      },
    });

    await run?.({ signal: new AbortController().signal });

    // The first failure the loop itself saw, and nothing the file said.
    expect(
      await refreshState(shell.getRuntimeState(), "peer.example.com"),
    ).toEqual({
      lastError: expect.stringContaining("PLC lookup failed"),
      failureCount: 1,
    });
    // A stale deadline in the file archives no one.
    const agent = await harness
      .getEntityService()
      .getEntity(
        { entityType: "agent", id: "peer.example.com" },
        agentEntitySchema,
      );
    expect(agent?.metadata.status).toBe("discovered");
    await harness.reset();
  });

  it("retires agent frontmatter fields nothing reads", async () => {
    const harness = createPluginHarness<Plugin>({});
    await installAll(harness, agentDiscoveryPlugins());

    expect(
      harness.getEntityRegistry().getEntityTypeConfig("agent").retiredFields,
    ).toEqual([
      "cardObservedAt",
      "cardLastCheckedAt",
      "a2aEndpoint",
      "did",
      "anchorDid",
      ...STORED_CARD_FIELDS,
    ]);
    await harness.reset();
  });

  it("reads an agent stored with its card refresh state and writes it back without it", async () => {
    const harness = createPluginHarness<Plugin>({});
    await installAll(harness, agentDiscoveryPlugins());
    const file = agentFileWithCardState();

    const read = harness
      .getEntityRegistry()
      .getAdapter("agent")
      .fromMarkdown(file);
    await harness.getEntityService().createEntityFromMarkdown({
      input: { entityType: "agent", id: "peer.example.com", markdown: file },
    });
    const saved = await harness
      .getEntityService()
      .getEntity(
        { entityType: "agent", id: "peer.example.com" },
        agentEntitySchema,
      );

    for (const field of STORED_CARD_FIELDS) {
      expect(read.metadata).not.toHaveProperty(field);
      expect(saved?.metadata).not.toHaveProperty(field);
      expect(saved?.content).not.toContain(`${field}:`);
    }
    expect(saved?.metadata.status).toBe("discovered");
    expect(saved?.content).toContain("Local trust note.");
    await harness.reset();
  });

  it("registers agent directory and proximity-map datasources", async () => {
    const harness = createPluginHarness<Plugin>({});

    await installAll(harness, agentDiscoveryPlugins());

    expect(Array.from(harness.getDataSources().keys()).sort()).toEqual([
      "agent-discovery:entities",
      "agent-discovery:proximity-map",
    ]);

    await harness.reset();
  });

  it("registers site templates under the scoped names routes reference", async () => {
    const harness = createPluginHarness<Plugin>({});

    await installAll(harness, agentDiscoveryPlugins());

    // Site routes address templates as `${pluginId}:${key}` — these names are
    // the public contract (sites/rizom-ai routes reference them verbatim).
    const names = Array.from(harness.getTemplates().keys()).sort();
    expect(names).toEqual([
      "agent-discovery:agent-detail",
      "agent-discovery:agent-list",
      "agent-discovery:proximity-map",
    ]);

    await harness.reset();
  });

  it("should register dashboard widgets on plugins-registered", async () => {
    const harness = createPluginHarness<Plugin>({});
    const registrations: Array<{
      id: string;
      group: string;
      rendererName: string;
      drawsItself: boolean;
    }> = [];

    harness.subscribe<DashboardWidgetRegistration>(
      "dashboard:register-widget",
      async (message) => {
        const payload = message.payload;
        registrations.push({
          id: payload.id,
          group: payload.group,
          rendererName: payload.rendererName,
          drawsItself: typeof payload.renderer?.component === "function",
        });
        return { success: true };
      },
    );

    await installAll(harness, agentDiscoveryPlugins());
    // Every hearer, as the shell collects pluginsRegistered.
    await harness.sendMessage(
      SYSTEM_CHANNELS.pluginsRegistered,
      {},
      "shell",
      true,
    );

    // The network roster stays declarative; only the proximity map brings
    // its own renderer.
    expect(registrations).toEqual([
      {
        id: "agent-network",
        group: "network",
        rendererName: DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
        drawsItself: false,
      },
      {
        id: "agent-proximity",
        group: "network",
        rendererName: DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
        drawsItself: true,
      },
    ]);

    await harness.reset();
  });

  it("provides a valid Agent Network view for every normalized skill tag", async () => {
    const harness = createPluginHarness<Plugin>({});
    let networkWidget: DashboardWidgetRegistration | undefined;

    harness.subscribe<DashboardWidgetRegistration>(
      "dashboard:register-widget",
      async (message) => {
        const registration = message.payload;
        if (registration.id === "agent-network") networkWidget = registration;
        return { success: true };
      },
    );

    await installAll(harness, agentDiscoveryPlugins());
    await harness.getEntityService().createEntity({
      // Approved: the public dashboard names approved contacts only.
      entity: createTestAgent({
        status: "approved",
        skills: [
          {
            name: "Systems identity",
            description: "Maps identity across organizations and AI systems.",
            tags: ["identity", "organization", "systems", "ai-systems"],
          },
        ],
      }),
    });
    // Every hearer, as the shell collects pluginsRegistered.
    await harness.sendMessage(
      SYSTEM_CHANNELS.pluginsRegistered,
      {},
      "shell",
      true,
    );

    if (!networkWidget) throw new Error("Agent Network widget not registered");
    const data = await networkWidget.dataProvider({
      caller: null,
      signal: new AbortController().signal,
    });
    const viewData = networkViewSchema.parse(data);
    const tabs = viewData.view.blocks.find(
      (block) => block.type === "tabs",
    )?.tabs;
    const skills = tabs
      ?.find((tab) => tab.id === "skills")
      ?.blocks.find((block) => block.type === "list");

    expect(skills?.filter?.options.map(({ value }) => value)).toEqual([
      "all",
      "ai-systems",
      "identity",
      "organization",
      "systems",
    ]);
    expect(skills?.items?.[0]?.filterValues).toEqual([
      "identity",
      "organization",
      "systems",
      "ai-systems",
    ]);

    await harness.reset();
  });

  it("names only approved contacts to a viewer nobody signed in", async () => {
    const harness = createPluginHarness<Plugin>({});
    const widgets = new Map<string, DashboardWidgetRegistration>();
    harness.subscribe<DashboardWidgetRegistration>(
      "dashboard:register-widget",
      async (message) => {
        widgets.set(message.payload.id, message.payload);
        return { success: true };
      },
    );
    await installAll(harness, agentDiscoveryPlugins());
    const contacts = [
      createTestAgent({ name: "Approvedpeer", status: "approved" }),
      createTestAgent({ name: "Reviewpeer", status: "discovered" }),
      createTestAgent({ name: "Archivedpeer", status: "archived" }),
      createTestAgent({
        name: "Sightedpeer",
        status: "discovered",
        introducedBy: ["approvedpeer.io"],
      }),
    ];
    for (const entity of contacts) {
      await harness.getEntityService().createEntity({ entity });
    }
    // Every contact sits beside the brain, so only the read decides who shows.
    Object.assign(harness.getEntityService(), {
      projectSemanticSpace: async (request: { publishedOnly?: boolean }) => ({
        origin: { kind: "centroid" },
        points: contacts
          .filter(
            (entity) =>
              request.publishedOnly !== true ||
              entity.metadata.status === "approved",
          )
          .map((entity, index) => ({
            entityId: entity.id,
            entityType: "agent",
            coordinates: [0.1 * (index + 1), 0.1],
            distanceToOrigin: 0.1,
          })),
        neighbors: [],
        distanceRange: { min: 0, max: 1 },
      }),
    });
    await harness.sendMessage(
      SYSTEM_CHANNELS.pluginsRegistered,
      {},
      "shell",
      true,
    );
    const load = async (
      id: string,
      caller: Parameters<
        DashboardWidgetRegistration["dataProvider"]
      >[0]["caller"],
    ): Promise<string> => {
      const widget = widgets.get(id);
      if (!widget) throw new Error(`${id} was not registered`);
      return JSON.stringify(
        await widget.dataProvider({
          caller,
          signal: new AbortController().signal,
        }),
      );
    };
    const admin = {
      actor: { id: "owner" },
      ref: { kind: "user" as const, userId: "owner" },
      permission: "admin" as const,
      isAnchor: true,
    };

    for (const id of ["agent-network", "agent-proximity"]) {
      const anonymous = await load(id, null);
      expect(anonymous).toContain("Approvedpeer");
      for (const hidden of ["Reviewpeer", "Archivedpeer", "Sightedpeer"]) {
        expect(anonymous).not.toContain(hidden);
      }
    }
    // The owner still sees the contacts under review.
    expect(await load("agent-network", admin)).toContain("Reviewpeer");

    await harness.reset();
  });
});
