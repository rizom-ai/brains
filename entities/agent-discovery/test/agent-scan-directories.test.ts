import { parseAgentEntity } from "../src/lib/agent-content";
import {
  agentDiscoveryPlugins,
  agentToolsPlugins,
  installAll,
} from "./agent-discovery-plugins";
import { describe, expect, it } from "bun:test";
import { createPluginHarness, expectSuccess } from "@brains/plugins/test";
import type { Plugin } from "@brains/plugins";
import type { AgentToolsConfigInput } from "../src";
import type { FetchLike } from "@brains/utils/fetch-like";
import { agentEntitySchema } from "../src/schemas/agent";
import { createTestAgent } from "./fixtures/agent";
import { requestedUrl } from "@brains/utils/safe-public-fetch";

interface MockHost {
  directory?: unknown;
  card?: unknown;
}

function createMockNetwork(hosts: Record<string, MockHost>): {
  fetch: FetchLike;
  calls: string[];
} {
  const calls: string[] = [];
  return {
    calls,
    fetch: async (url, init): Promise<Response> => {
      const urlString = requestedUrl(url, init).toString();
      calls.push(urlString);
      const { hostname, pathname } = new URL(urlString);
      const host = hosts[hostname];
      const payload =
        pathname === "/.well-known/agent-directory.json"
          ? host?.directory
          : pathname === "/.well-known/agent-card.json"
            ? host?.card
            : undefined;
      if (payload === undefined) {
        return new Response("not found", { status: 404 });
      }
      return Response.json(payload);
    },
  };
}

function createAgentCard(
  domain: string,
  name: string,
): Record<string, unknown> {
  return {
    name: `${name}'s Brain`,
    description: `${name} researches with peers.`,
    url: `https://${domain}/a2a`,
    skills: [
      {
        id: "research",
        name: "Research",
        description: "Research topics for collaborators.",
        tags: ["research"],
      },
    ],
    capabilities: {
      extensions: [
        {
          uri: "https://rizom.ai/ext/anchor-profile/v1",
          params: { name, kind: "team", category: "team" },
        },
      ],
    },
  };
}

function directoryOf(...urls: string[]): unknown {
  return { agents: urls.map((url) => ({ name: url, url })) };
}

async function setupHarness(network: {
  fetch: FetchLike;
}): Promise<ReturnType<typeof createPluginHarness<Plugin>>> {
  const harness = createPluginHarness<Plugin>({ domain: "self.brain" });
  await installAll(harness, agentDiscoveryPlugins());
  await installAll(harness, agentToolsPlugins({ fetch: network.fetch }));
  return harness;
}

type AgentDiscoveryTestHarness = ReturnType<typeof createPluginHarness<Plugin>>;
type AgentDiscoveryTestShell = ReturnType<
  AgentDiscoveryTestHarness["getMockShell"]
>;
type CapturedRecurringCheck = Parameters<
  ReturnType<AgentDiscoveryTestShell["getRecurringChecks"]>["register"]
>[0];

async function setupRecurringCheck(
  network: { fetch: FetchLike },
  config: AgentToolsConfigInput = {},
): Promise<{
  harness: AgentDiscoveryTestHarness;
  check: CapturedRecurringCheck;
}> {
  const harness = createPluginHarness<Plugin>({ domain: "self.brain" });
  const shell = harness.getMockShell();
  const registered: { check?: CapturedRecurringCheck } = {};
  shell.getRecurringChecks = (): ReturnType<
    typeof shell.getRecurringChecks
  > => ({
    register: (definition): (() => void) => {
      registered.check = definition;
      return () => {};
    },
  });

  await installAll(harness, agentDiscoveryPlugins());
  await installAll(
    harness,
    agentToolsPlugins({ fetch: network.fetch }, config),
  );
  const check = registered.check;
  if (!check) throw new Error("Directory recurring check was not registered");
  return { harness, check };
}

describe("agent_scan_directories", () => {
  it("asks only the saved peers' directories and the sighted agents' cards", async () => {
    const network = createMockNetwork({
      "kai.example": {
        directory: directoryOf("https://vale.example/a2a"),
      },
      "vale.example": { card: createAgentCard("vale.example", "Vale") },
    });
    const { harness, check } = await setupRecurringCheck(network);
    await harness.getEntityService().createEntity({
      entity: createTestAgent({ id: "kai.example", status: "approved" }),
    });

    await check.run({ signal: new AbortController().signal });

    // Through the fetch the package was given, on .example hosts only.
    expect(network.calls).toEqual([
      "https://kai.example/.well-known/agent-directory.json",
      "https://vale.example/.well-known/agent-card.json",
    ]);
  });

  it("reports new agents while suppressing notification delivery by default", async () => {
    const network = createMockNetwork({
      "kai.brain": {
        directory: directoryOf("https://vale.example/a2a"),
      },
      "vale.example": { card: createAgentCard("vale.example", "Vale") },
    });
    const { harness, check } = await setupRecurringCheck(network);
    await harness.getEntityService().createEntity({
      entity: createTestAgent({ id: "kai.brain", status: "approved" }),
    });

    const result = await check.run({ signal: new AbortController().signal });

    expect(check.deliverAlerts).toBe(false);
    expect(check.includeInInbox).toBeUndefined();
    expect(result.alerts).toEqual([
      expect.objectContaining({
        includeInInbox: false,
        title: "1 new agent sighting",
        body: "Found vale.example, introduced through kai.brain. Review in Agent sightings.",
      }),
    ]);
    expect(
      await harness.getEntityService().getEntity({
        entityType: "agent",
        id: "vale.example",
      }),
    ).not.toBeNull();
    await harness.finalizeRegistration();
    const inboxSource = harness
      .getMockShell()
      .getInboxRegistry()
      .getSource("agent-sightings");
    expect(inboxSource).toMatchObject({
      sourceId: "agent-sightings",
      displayName: "Agent sightings",
    });
    expect(await inboxSource?.list()).toMatchObject([
      {
        id: "vale.example",
        actions: [
          { id: "connect", label: "Connect" },
          { id: "dismiss", label: "Dismiss" },
        ],
      },
    ]);
    await harness.reset();
  });

  it("notifies on new agents when explicitly enabled", async () => {
    const network = createMockNetwork({
      "kai.brain": {
        directory: directoryOf("https://vale.example/a2a"),
      },
      "vale.example": { card: createAgentCard("vale.example", "Vale") },
    });
    const { harness, check } = await setupRecurringCheck(network, {
      notifyOnNewAgents: true,
    });
    await harness.getEntityService().createEntity({
      entity: createTestAgent({ id: "kai.brain", status: "approved" }),
    });

    const result = await check.run({ signal: new AbortController().signal });

    expect(check.deliverAlerts).toBe(true);
    expect(check.includeInInbox).toBeUndefined();
    expect(result.alerts).toEqual([
      expect.objectContaining({
        includeInInbox: false,
        title: "1 new agent sighting",
        body: "Found vale.example, introduced through kai.brain. Review in Agent sightings.",
      }),
    ]);
    await harness.reset();
  });

  it("registers as a trusted external tool", async () => {
    const network = createMockNetwork({});
    const harness = await setupHarness(network);

    const tool = harness
      .getCapabilities()
      .tools.find((candidate) => candidate.name === "agent_scan_directories");
    expect(tool?.visibility).toBe("trusted");
    expect(tool?.sideEffects).toBe("external");
    expect(tool?.description).toContain("/.well-known/agent-directory.json");
    expect(tool?.description).toContain("agent_set_standing");
    expect(tool?.description).not.toContain("agent_connect");

    await harness.reset();
  });

  it("aborts in-flight directory requests through the tool signal", async () => {
    const controller = new AbortController();
    const abortReason = new Error("scan canceled");
    let markStarted: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const fetchFn: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        markStarted?.();
        init?.signal?.addEventListener(
          "abort",
          () => reject(init.signal?.reason),
          { once: true },
        );
      });
    const harness = await setupHarness({ fetch: fetchFn });
    await harness.getEntityService().createEntity({
      entity: createTestAgent({ id: "kai.brain", status: "approved" }),
    });
    const tool = harness
      .getCapabilities()
      .tools.find((candidate) => candidate.name === "agent_scan_directories");
    if (!tool) throw new Error("agent_scan_directories not registered");
    const run = tool.handler(
      {},
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "operator" },
        userPermissionLevel: "admin",
        signal: controller.signal,
      },
    );
    await started;

    controller.abort(abortReason);

    await expect(run).rejects.toBe(abortReason);
    await run.catch(() => undefined);
    await harness.reset();
  });

  it("bounds every directory and card request with a timeout signal", async () => {
    const network = createMockNetwork({
      "kai.brain": { directory: directoryOf("https://vale.example/a2a") },
      "vale.example": { card: createAgentCard("vale.example", "Vale") },
    });
    const signals: Array<AbortSignal | undefined> = [];
    const harness = await setupHarness({
      fetch: (url, init) => {
        signals.push(init?.signal ?? undefined);
        return network.fetch(url, init);
      },
    });
    await harness.getEntityService().createEntity({
      entity: createTestAgent({ id: "kai.brain", status: "approved" }),
    });

    // No caller signal: each request still carries one, its timeout.
    expectSuccess(await harness.executeTool("agent_scan_directories", {}));

    expect(signals).toHaveLength(2);
    for (const signal of signals) expect(signal).toBeInstanceOf(AbortSignal);

    await harness.reset();
  });

  it("sights agents reported by approved peers' directories with provenance", async () => {
    const network = createMockNetwork({
      "kai.brain": {
        directory: directoryOf(
          "https://vale.example/a2a",
          // Both must be skipped: ourselves, and an already-saved agent.
          "https://self.brain/a2a",
          "https://lumen.brain/a2a",
        ),
      },
      "lumen.brain": {
        directory: directoryOf(
          "https://vale.example/a2a",
          // Listed but serves no agent card — must not be saved.
          "https://ghost.example/a2a",
        ),
      },
      "vale.example": { card: createAgentCard("vale.example", "Vale") },
    });
    const harness = await setupHarness(network);
    const entityService = harness.getEntityService();

    await entityService.createEntity({
      entity: createTestAgent({ id: "kai.brain", status: "approved" }),
    });
    await entityService.createEntity({
      entity: createTestAgent({ id: "lumen.brain", status: "approved" }),
    });
    // Approved but unreachable peer: tolerated, reported, not fatal.
    await entityService.createEntity({
      entity: createTestAgent({ id: "mute.brain", status: "approved" }),
    });
    // Not approved: its directory must never be fetched.
    await entityService.createEntity({
      entity: createTestAgent({ id: "noor.brain", status: "discovered" }),
    });

    const result = await harness.executeTool("agent_scan_directories", {});

    expectSuccess(result);
    expect(result.data).toMatchObject({
      peersScanned: 3,
      unreachablePeers: 1,
      created: 1,
      updated: 0,
      alreadyKnown: 1,
      unverified: 1,
    });

    const sighted = await entityService.getEntity(
      {
        entityType: "agent",
        id: "vale.example",
      },
      agentEntitySchema,
    );
    expect(sighted?.metadata.status).toBe("discovered");
    expect(sighted?.metadata.name).toBe("Vale");
    expect(sighted?.visibility).toBe("public");
    if (!sighted) throw new Error("Expected sighted agent");
    const parsed = parseAgentEntity(sighted);
    // Sighting provenance rides on the agent entity.
    expect(parsed.frontmatter.introducedBy).toEqual([
      "kai.brain",
      "lumen.brain",
    ]);
    expect(parsed.frontmatter.hops).toBe(2);
    // Everything else comes from the pointee's own verified card.
    expect(parsed.frontmatter.kind).toBe("team");
    expect(parsed.frontmatter.brainName).toBe("Vale's Brain");
    expect(parsed.frontmatter.url).toBe("https://vale.example/a2a");
    expect(parsed.body.skills).toEqual([
      {
        name: "Research",
        description: "Research topics for collaborators.",
        tags: ["research"],
      },
    ]);
    expect(parsed.body.about).toContain("Vale researches with peers.");

    for (const id of ["self.brain", "ghost.example"]) {
      expect(
        await entityService.getEntity({ entityType: "agent", id }),
      ).toBeNull();
    }
    expect(network.calls.some((url) => url.includes("noor.brain"))).toBe(false);
    expect(network.calls.some((url) => url.includes("self.brain"))).toBe(false);

    await harness.reset();
  });

  it("merges new introducers into an existing sighting without refetching its card", async () => {
    const network = createMockNetwork({
      "lumen.brain": {
        directory: directoryOf("https://vale.example/a2a"),
      },
    });
    const harness = await setupHarness(network);
    const entityService = harness.getEntityService();

    await entityService.createEntity({
      entity: createTestAgent({ id: "kai.brain", status: "approved" }),
    });
    await entityService.createEntity({
      entity: createTestAgent({ id: "lumen.brain", status: "approved" }),
    });
    await entityService.createEntity({
      entity: createTestAgent({
        id: "vale.example",
        name: "Vale",
        url: "https://vale.example/a2a",
        status: "discovered",
        introducedBy: ["kai.brain"],
        hops: 2,
      }),
    });

    const result = await harness.executeTool("agent_scan_directories", {});

    expectSuccess(result);
    expect(result.data).toMatchObject({ created: 0, updated: 1 });

    const sighted = await entityService.getEntity(
      {
        entityType: "agent",
        id: "vale.example",
      },
      agentEntitySchema,
    );
    if (!sighted) throw new Error("Expected sighted agent");
    const parsed = parseAgentEntity(sighted);
    expect(parsed.frontmatter.introducedBy).toEqual([
      "kai.brain",
      "lumen.brain",
    ]);
    expect(parsed.frontmatter.status).toBe("discovered");
    // Provenance merge only — the sighting's card is not refetched.
    expect(network.calls.some((url) => url.includes("vale.example"))).toBe(
      false,
    );

    await harness.reset();
  });

  it("leaves a sighting a person approved while the directories were being fetched", async () => {
    const network = createMockNetwork({
      "lumen.brain": {
        directory: directoryOf("https://vale.example/a2a"),
      },
    });
    const harness = await setupHarness(network);
    const entityService = harness.getEntityService();
    await entityService.createEntity({
      entity: createTestAgent({ id: "lumen.brain", status: "approved" }),
    });
    await entityService.createEntity({
      entity: createTestAgent({
        id: "vale.example",
        name: "Vale",
        url: "https://vale.example/a2a",
        status: "discovered",
        introducedBy: ["kai.brain"],
        hops: 2,
      }),
    });
    const approved = createTestAgent({
      id: "vale.example",
      name: "Vale",
      url: "https://vale.example/a2a",
      status: "approved",
    });
    // The approval lands after the scan read the agent, before it writes.
    const updateEntity = entityService.updateEntity.bind(entityService);
    let raced = false;
    entityService.updateEntity = async (
      request,
    ): ReturnType<typeof updateEntity> => {
      if (!raced) {
        raced = true;
        await updateEntity({ entity: approved });
      }
      return updateEntity(request);
    };

    const result = await harness.executeTool("agent_scan_directories", {});

    expectSuccess(result);
    expect(result.data).toMatchObject({ updated: 0 });
    const stored = await entityService.getEntity(
      { entityType: "agent", id: "vale.example" },
      agentEntitySchema,
    );
    if (!stored) throw new Error("Expected the agent");
    const parsed = parseAgentEntity(stored);
    expect(parsed.frontmatter.status).toBe("approved");
    expect(parsed.frontmatter.introducedBy).toBeUndefined();

    await harness.reset();
  });

  it("does not attach provenance to agents known first-hand", async () => {
    const network = createMockNetwork({
      "kai.brain": {
        directory: directoryOf("https://noor.brain/a2a"),
      },
    });
    const harness = await setupHarness(network);
    const entityService = harness.getEntityService();

    await entityService.createEntity({
      entity: createTestAgent({ id: "kai.brain", status: "approved" }),
    });
    // Discovered first-hand (e.g. via ATProto) — a peer report must not
    // demote it to a second-order sighting.
    await entityService.createEntity({
      entity: createTestAgent({ id: "noor.brain", status: "discovered" }),
    });

    const result = await harness.executeTool("agent_scan_directories", {});

    expectSuccess(result);
    expect(result.data).toMatchObject({
      created: 0,
      updated: 0,
      alreadyKnown: 1,
    });

    const noor = await entityService.getEntity(
      {
        entityType: "agent",
        id: "noor.brain",
      },
      agentEntitySchema,
    );
    if (!noor) throw new Error("Expected noor agent");
    const parsed = parseAgentEntity(noor);
    expect(parsed.frontmatter.introducedBy).toBeUndefined();

    await harness.reset();
  });

  it("is a no-op when peers report nothing new", async () => {
    const network = createMockNetwork({
      "kai.brain": {
        directory: directoryOf("https://vale.example/a2a"),
      },
    });
    const harness = await setupHarness(network);
    const entityService = harness.getEntityService();

    await entityService.createEntity({
      entity: createTestAgent({ id: "kai.brain", status: "approved" }),
    });
    await entityService.createEntity({
      entity: createTestAgent({
        id: "vale.example",
        name: "Vale",
        url: "https://vale.example/a2a",
        status: "discovered",
        introducedBy: ["kai.brain"],
        hops: 2,
      }),
    });

    const before = await entityService.getEntity(
      {
        entityType: "agent",
        id: "vale.example",
      },
      agentEntitySchema,
    );
    const result = await harness.executeTool("agent_scan_directories", {});

    expectSuccess(result);
    expect(result.data).toMatchObject({ created: 0, updated: 0 });

    const after = await entityService.getEntity(
      {
        entityType: "agent",
        id: "vale.example",
      },
      agentEntitySchema,
    );
    expect(after?.updated).toBe(before?.updated ?? "");
    if (!after) throw new Error("Expected agent after rescan");
    const parsed = parseAgentEntity(after);
    expect(parsed.frontmatter.introducedBy).toEqual(["kai.brain"]);

    await harness.reset();
  });
  it("asks no directory or card on a private address, nor where a redirect points inside", async () => {
    const asked: string[] = [];
    const fetch: FetchLike = async (input, init) => {
      const url = requestedUrl(input, init).toString();
      asked.push(url);
      const { hostname, pathname } = new URL(url);
      if (pathname === "/.well-known/agent-directory.json") {
        return hostname === "bouncer.example"
          ? new Response(null, {
              status: 307,
              headers: { location: "https://169.254.169.254/latest/" },
            })
          : Response.json(
              directoryOf("https://127.0.0.1:8443/a2a", "https://[::1]/a2a"),
            );
      }
      // A fetch that follows redirects itself would ask here.
      if (init?.redirect !== "manual") asked.push("followed");
      return new Response("not found", { status: 404 });
    };
    const harness = createPluginHarness<Plugin>({ domain: "self.brain" });
    await installAll(harness, agentDiscoveryPlugins());
    await installAll(
      harness,
      agentToolsPlugins({
        fetch,
        resolveHostname: async (hostname) =>
          hostname === "inside.example" ? ["10.0.0.7"] : ["93.184.215.14"],
      }),
    );
    for (const id of ["kai.brain", "bouncer.example", "inside.example"]) {
      await harness.getEntityService().createEntity({
        entity: createTestAgent({ id, status: "approved" }),
      });
    }

    const result = await harness.executeTool("agent_scan_directories", {});

    expectSuccess(result);
    expect(result.data).toMatchObject({
      unreachablePeers: 2,
      created: 0,
      unverified: 2,
    });
    expect(asked.sort()).toEqual([
      "https://bouncer.example/.well-known/agent-directory.json",
      "https://kai.brain/.well-known/agent-directory.json",
    ]);

    await harness.reset();
  });

  it("reads at most 100 entries of one peer's directory in a scan", async () => {
    // The first 100 entries name agents saved already; the rest are new.
    const known = Array.from({ length: 100 }, (_, i) => `known${i}.example`);
    const fresh = Array.from({ length: 50 }, (_, i) => `fresh${i}.example`);
    const network = createMockNetwork({
      "kai.brain": {
        directory: directoryOf(
          ...[...known, ...fresh].map((host) => `https://${host}/a2a`),
        ),
      },
      ...Object.fromEntries(
        fresh.map((host) => [host, { card: createAgentCard(host, "Fresh") }]),
      ),
    });
    const harness = await setupHarness(network);
    const entityService = harness.getEntityService();
    await entityService.createEntity({
      entity: createTestAgent({ id: "kai.brain", status: "approved" }),
    });
    for (const id of known) {
      await entityService.createEntity({
        entity: {
          ...createTestAgent({ id, status: "approved" }),
          visibility: "restricted",
        },
      });
    }

    const result = await harness.executeTool("agent_scan_directories", {});

    expectSuccess(result);
    expect(result.data).toMatchObject({ created: 0, alreadyKnown: 100 });
    expect(
      network.calls.filter((url) => url.endsWith("/agent-card.json")),
    ).toEqual([]);

    await harness.reset();
  });

  it("checks and saves at most 100 new agents in a scan, whatever the directories list", async () => {
    const listed = (prefix: string): string[] =>
      Array.from({ length: 80 }, (_, i) => `${prefix}${i}.example`);
    const hosts = [...listed("a"), ...listed("b")];
    const network = createMockNetwork({
      "kai.brain": {
        directory: directoryOf(...listed("a").map((h) => `https://${h}/a2a`)),
      },
      "lea.brain": {
        directory: directoryOf(...listed("b").map((h) => `https://${h}/a2a`)),
      },
      ...Object.fromEntries(
        hosts.map((host) => [host, { card: createAgentCard(host, "Listed") }]),
      ),
    });
    const harness = await setupHarness(network);
    for (const id of ["kai.brain", "lea.brain"]) {
      await harness.getEntityService().createEntity({
        entity: createTestAgent({ id, status: "approved" }),
      });
    }

    const result = await harness.executeTool("agent_scan_directories", {});

    expectSuccess(result);
    expect(result.data).toMatchObject({ created: 100 });
    expect(
      network.calls.filter((url) => url.endsWith("/agent-card.json")),
    ).toHaveLength(100);
    expect(
      await harness.getEntityService().listEntities({ entityType: "agent" }),
    ).toHaveLength(102);

    await harness.reset();
  });

  it("leaves a sighting unverified when its card points at another host", async () => {
    const network = createMockNetwork({
      "kai.brain": {
        directory: directoryOf("https://vale.example/a2a"),
      },
      "vale.example": {
        card: {
          ...createAgentCard("vale.example", "Vale"),
          url: "https://elsewhere.example/a2a",
        },
      },
    });
    const harness = await setupHarness(network);
    const entityService = harness.getEntityService();
    await entityService.createEntity({
      entity: createTestAgent({ id: "kai.brain", status: "approved" }),
    });

    const result = await harness.executeTool("agent_scan_directories", {});

    expectSuccess(result);
    expect(result.data).toMatchObject({ created: 0, unverified: 1 });
    for (const id of ["vale.example", "elsewhere.example"]) {
      expect(
        await entityService.getEntity({ entityType: "agent", id }),
      ).toBeNull();
    }

    await harness.reset();
  });
});
