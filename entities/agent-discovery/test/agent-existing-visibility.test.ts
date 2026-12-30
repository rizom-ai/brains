import type { ContactApprovals } from "../src/lib/contact-approvals";
import { afterEach, describe, expect, it } from "bun:test";
import { atprotoBrainCardDiscoveredPayloadSchema } from "@brains/atproto-contracts";
import { AuthService } from "@brains/auth-service";
import { EntityActionPermissionError } from "@brains/sdk/internal/entity-runtime";
import { EntityRegistry, EntityService } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { type ToolContext, type ToolResponse } from "@brains/plugins";
import {
  confirmationArgs,
  createMemoryRuntimeStateNamespace,
  createMockEntityPluginContext,
  createMockShell,
  expectConfirmation,
  expectSuccess,
  isDeclaredEntityType,
} from "@brains/plugins/test";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import type { FetchLike } from "@brains/utils/fetch-like";
import {
  agentDiscoveryPlugins,
  resolvePublicHost,
} from "./agent-discovery-plugins";
import { upsertAgentFromCard } from "../src/lib/atproto-card-events";
import {
  CARD_REFRESH_STATE_NAMESPACE,
  cardRefreshStateSchema,
} from "../src/lib/card-refresh-state";
import { AGENT_ENTITY_TYPE } from "../src/lib/constants";
import { agentEntitySchema, type AgentEntity } from "../src/schemas/agent";
import { createAgentConnectTool } from "../src/tools/agent-connect";
import { scanAgentDirectories } from "../src/tools/agent-scan-directories";
import { createAgentSetStandingTool } from "../src/tools/agent-set-standing";
import { createTestAgent } from "./fixtures/agent";
import { requestedUrl } from "@brains/utils/safe-public-fetch";

/**
 * Agents saved above public, against the real entity service on SQLite: the
 * in-memory fake overwrites a duplicate id where the database refuses it.
 */

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

async function realEntityService(): Promise<EntityService> {
  const directory = await createTestDirectory();
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  // The package's declared agent type.
  const [agentType] = agentDiscoveryPlugins();
  if (!isDeclaredEntityType(agentType)) throw new Error("No agent type");
  registry.registerEntityType(
    AGENT_ENTITY_TYPE,
    agentType.schema,
    agentType.adapter,
  );
  const dbConfig = { url: `file:${directory.dir}/entities.db` };
  await migrateEntities(dbConfig, logger);
  const service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: createMockShell().getJobQueueService(),
    embeddingsEnabled: false,
    embeddingService: {
      identity: { model: "test:none", dimensions: 1536, promptRevision: 0 },
      embedQuery: async (): Promise<never> => {
        throw new Error("Unexpected embedding");
      },
      embedDocuments: async (): Promise<never> => {
        throw new Error("Unexpected embedding");
      },
    },
  });
  await service.initialize();
  cleanups.push(async () => {
    service.close();
    await directory.cleanup();
  });
  return service;
}

function savedAgent(
  id: string,
  visibility: AgentEntity["visibility"],
  status: AgentEntity["metadata"]["status"] = "discovered",
): AgentEntity {
  return {
    ...createTestAgent({
      id,
      name: "Saved",
      url: `https://${id}/a2a`,
      status,
      introducedBy: ["old.brain"],
      hops: 2,
      about: `Private notes about ${id}.`,
    }),
    visibility,
  };
}

/** Serves each host's Agent Card and the peers' directories. */
function network(directories: Record<string, string[]> = {}): {
  fetch: FetchLike;
  calls: string[];
} {
  const calls: string[] = [];
  return {
    calls,
    fetch: async (input, init): Promise<Response> => {
      const url = requestedUrl(input, init);
      calls.push(url.toString());
      if (url.pathname === "/.well-known/agent-directory.json") {
        const listed = directories[url.hostname];
        if (!listed) return new Response("not found", { status: 404 });
        return Response.json({
          agents: listed.map((host) => ({
            name: host,
            url: `https://${host}/a2a`,
          })),
        });
      }
      return Response.json({
        name: `${url.hostname} Brain`,
        description: "A remote brain.",
        url: `https://${url.hostname}/a2a`,
      });
    },
  };
}

const allowAll = { assertEntityActionAllowed: (): void => {} };

function readFull(
  service: EntityService,
  id: string,
): Promise<AgentEntity | null> {
  return service.getEntity(
    { entityType: AGENT_ENTITY_TYPE, id, visibilityScope: "restricted" },
    agentEntitySchema,
  );
}

function connectionTool(
  service: EntityService,
  fetchFn: FetchLike,
  permissions = allowAll,
  approvals: Partial<ContactApprovals> = {},
): ReturnType<typeof createAgentConnectTool> {
  return createAgentConnectTool(
    {
      entityService: service,
      permissions,
      logger: createSilentLogger("agent-connect-visibility"),
      // No A2A answers here: the peer is not asked what it shares.
      messaging: {
        request: async () => ({ status: "unavailable" }),
        broadcast: async () => {},
      },
      runtimeState: createMemoryRuntimeStateNamespace(),
    },
    { ...noApprovals, ...approvals },
    { fetch: fetchFn, resolveHostname: resolvePublicHost },
  );
}

async function connect(
  service: EntityService,
  fetchFn: FetchLike,
  host: string,
  userPermissionLevel: "admin" | "trusted",
  approvals: Partial<ContactApprovals> = {},
): Promise<ToolResponse> {
  const tool = connectionTool(service, fetchFn, allowAll, approvals);
  const toolContext: ToolContext = {
    interfaceType: "test",
    actor: { kind: "user", userId: "caller" },
    userPermissionLevel,
  };
  const confirmation = await tool.handler(
    { source: { kind: "url", url: host } },
    toolContext,
  );
  if (!("needsConfirmation" in confirmation)) return confirmation;
  return tool.handler(confirmationArgs(confirmation), toolContext);
}

/** Approvals these tests do not read: every one is taken and none is kept. */
const noApprovals: ContactApprovals = {
  isApproved: async () => false,
  list: async () => [],
  approve: async () => {},
  revoke: async () => {},
};

describe("agent_connect for an agent already saved above public", () => {
  it.each([
    ["agent policy refusal", true, true, false],
    ["separate model bundle", true, true, true],
    ["direct policy refusal", true, false, false],
    ["same-named unexpected failure", false, true, false],
  ] as const)(
    "classifies %s before proposing a connection",
    async (_, policy, agent, separate) => {
      const remote = network();
      const denied = new EntityActionPermissionError({
        entityType: "agent",
        action: "create",
        callerLevel: "trusted",
        requiredLevel: "admin",
      });
      // An independently bundled model does not share the host's prototype.
      if (separate) Object.setPrototypeOf(denied, Error.prototype);
      const tool = connectionTool(await realEntityService(), remote.fetch, {
        assertEntityActionAllowed: () => {
          throw policy
            ? denied
            : Object.assign(new Error(denied.message), { name: denied.name });
        },
      });
      const result = await tool.handler(
        { source: { kind: "url", url: "blocked.example" } },
        {
          interfaceType: "test",
          actor: { kind: "user", userId: "caller" },
          userPermissionLevel: "trusted",
          ...(agent && { toolCallId: "call-1" }),
        },
      );
      expect(result).toEqual({
        success: false,
        ...(agent && policy && { code: "permission_denied" }),
        error: denied.message,
      });
      expect(remote.calls).toEqual([]);
    },
  );

  it("refuses a trusted caller an agent saved restricted, changing nothing", async () => {
    const service = await realEntityService();
    await service.createEntity({
      entity: savedAgent("hidden.example", "restricted"),
    });
    const before = await readFull(service, "hidden.example");
    const remote = network();

    const result = await connect(
      service,
      remote.fetch,
      "hidden.example",
      "trusted",
    );

    expect(result).toEqual({
      success: false,
      error:
        "Agent hidden.example is already saved and can't be changed at your access.",
      code: "agent_already_saved",
    });
    expect(remote.calls).toEqual([]);
    expect(await readFull(service, "hidden.example")).toEqual(before);
  });

  it("lets an admin refresh an approved agent saved restricted", async () => {
    const service = await realEntityService();
    await service.createEntity({
      entity: savedAgent("hidden.example", "restricted", "approved"),
    });

    const result = await connect(
      service,
      network().fetch,
      "hidden.example",
      "admin",
    );

    expectSuccess(result);
    expect(result.data).toMatchObject({
      entityId: "hidden.example",
      status: "approved",
      created: false,
    });
    const saved = await readFull(service, "hidden.example");
    expect(saved?.visibility).toBe("restricted");
    expect(saved?.metadata.status).toBe("approved");
  });

  it("lets a trusted caller and an admin update an agent saved shared", async () => {
    const service = await realEntityService();
    await service.createEntity({
      entity: savedAgent("team.example", "shared", "approved"),
    });

    const levels: Array<"trusted" | "admin"> = ["trusted", "admin"];
    for (const level of levels) {
      const result = await connect(
        service,
        network().fetch,
        "team.example",
        level,
      );
      expectSuccess(result);
      expect(result.data).toMatchObject({
        entityId: "team.example",
        status: "approved",
        created: false,
      });
    }
    const saved = await readFull(service, "team.example");
    expect(saved?.visibility).toBe("shared");
    expect(saved?.metadata.status).toBe("approved");
  });
});

describe("agent_connect for a contact already saved", () => {
  const levels: Array<"trusted" | "admin"> = ["trusted", "admin"];
  for (const status of ["discovered", "archived"] as const) {
    it(`leaves one saved as ${status} to agent_set_standing, whoever asks`, async () => {
      const service = await realEntityService();
      await service.createEntity({
        entity: savedAgent("peer.example", "public", status),
      });
      const before = await readFull(service, "peer.example");
      const approved: string[] = [];
      const remote = network();

      for (const level of levels) {
        const result = await connect(
          service,
          remote.fetch,
          "peer.example",
          level,
          {
            approve: async (domain): Promise<void> =>
              void approved.push(domain),
          },
        );
        expect(result).toEqual({
          success: false,
          error: `Agent peer.example is already saved as ${status}. Only an admin can approve or restore it, with agent_set_standing.`,
          code: "agent_already_saved",
        });
      }

      expect(approved).toEqual([]);
      expect(remote.calls).toEqual([]);
      expect(await readFull(service, "peer.example")).toEqual(before);
    });
  }

  it("does not undo an archive made while the peer's card was fetched", async () => {
    const service = await realEntityService();
    await service.createEntity({
      entity: savedAgent("peer.example", "public", "approved"),
    });
    const remote = network();

    const result = await connect(
      service,
      async (input, init) => {
        const saved = await readFull(service, "peer.example");
        if (saved?.metadata.status === "approved")
          await service.updateEntity({
            entity: savedAgent("peer.example", "public", "archived"),
          });
        return remote.fetch(input, init);
      },
      "peer.example",
      "trusted",
    );

    expect(result).toMatchObject({
      success: false,
      code: "agent_already_saved",
    });
    const saved = await readFull(service, "peer.example");
    expect(saved?.metadata.status).toBe("archived");
  });

  /** Has `change` saved right before the contact's next write. */
  function savedJustBefore(
    service: EntityService,
    change: AgentEntity | undefined,
  ): void {
    const update = service.updateEntity.bind(service);
    service.updateEntity = async (request): ReturnType<typeof update> => {
      service.updateEntity = update;
      if (change) await update({ entity: change });
      else {
        await service.deleteEntity({
          entityType: AGENT_ENTITY_TYPE,
          id: "peer.example",
        });
      }
      return update(request);
    };
  }

  it("refreshes a contact whose notes changed right before the write, and keeps them", async () => {
    const service = await realEntityService();
    const saved = savedAgent("peer.example", "public", "approved");
    await service.createEntity({ entity: saved });
    savedJustBefore(service, {
      ...saved,
      content: saved.content.replace("## Notes\n", "## Notes\n\nMet in May.\n"),
    });

    const result = await connect(
      service,
      network().fetch,
      "peer.example",
      "admin",
    );

    expect(result).toMatchObject({ success: true, data: { created: false } });
    const now = await readFull(service, "peer.example");
    expect(now?.content).toContain("Met in May.");
    expect(now?.content).toContain("peer.example Brain");
  });

  it("does not say it connected a contact archived right before the write", async () => {
    const service = await realEntityService();
    await service.createEntity({
      entity: savedAgent("peer.example", "public", "approved"),
    });
    savedJustBefore(service, savedAgent("peer.example", "public", "archived"));

    const result = await connect(
      service,
      network().fetch,
      "peer.example",
      "admin",
    );

    expect(result).toMatchObject({
      success: false,
      code: "agent_already_saved",
    });
    const now = await readFull(service, "peer.example");
    expect(now?.metadata.status).toBe("archived");
  });

  it("does not say it connected a contact deleted right before the write", async () => {
    const service = await realEntityService();
    await service.createEntity({
      entity: savedAgent("peer.example", "public", "approved"),
    });
    savedJustBefore(service, undefined);

    const result = await connect(
      service,
      network().fetch,
      "peer.example",
      "admin",
    );

    expect(result).toEqual({
      success: false,
      error:
        "Agent peer.example was deleted while it was being connected, so nothing was saved.",
      code: "agent_deleted",
    });
    expect(await readFull(service, "peer.example")).toBeNull();
  });
});

describe("agent_scan_directories for sightings already saved above public", () => {
  it("counts them as already known, leaving them as saved", async () => {
    const service = await realEntityService();
    await service.createEntity({
      entity: createTestAgent({
        id: "kai.brain",
        url: "https://kai.brain/a2a",
        status: "approved",
      }),
    });
    await service.createEntity({
      entity: savedAgent("hidden.example", "restricted"),
    });
    await service.createEntity({
      entity: savedAgent("team.example", "shared"),
    });
    // An approved peer saved restricted is not walked: sightings are saved
    // public and name the peers that introduced them.
    await service.createEntity({
      entity: {
        ...createTestAgent({
          id: "secret.brain",
          url: "https://secret.brain/a2a",
          status: "approved",
        }),
        visibility: "restricted",
      },
    });
    const before = await Promise.all([
      readFull(service, "hidden.example"),
      readFull(service, "team.example"),
    ]);

    const remote = network({
      "kai.brain": ["hidden.example", "team.example"],
      "secret.brain": ["fresh.example"],
    });

    const result = await scanAgentDirectories(
      { entityService: service, permissions: allowAll, domain: "self.brain" },
      { fetch: remote.fetch, resolveHostname: resolvePublicHost },
    );

    expect(result).toMatchObject({
      peersScanned: 1,
      created: 0,
      updated: 0,
      alreadyKnown: 2,
    });
    expect(
      await Promise.all([
        readFull(service, "hidden.example"),
        readFull(service, "team.example"),
      ]),
    ).toEqual(before);
    expect(remote.calls.some((url) => url.includes("secret.brain"))).toBe(
      false,
    );
    expect(await readFull(service, "fresh.example")).toBeNull();
  });
});

/** A signed brain card from ATProto for the site at `host`. */
function brainCard(
  host: string,
): ReturnType<typeof atprotoBrainCardDiscoveredPayloadSchema.parse> {
  return atprotoBrainCardDiscoveredPayloadSchema.parse({
    repoDid: "did:plc:claimant",
    uri: "at://did:plc:claimant/ai.rizom.brain.card/self",
    cid: "bafy-claimant-card",
    record: {
      $type: "ai.rizom.brain.card",
      siteUrl: `https://${host}`,
      brain: {
        did: `did:web:${host}`,
        name: "Claimant Brain",
        role: "assistant",
        purpose: "A brain announced over ATProto.",
        values: ["openness"],
      },
      anchor: {
        did: "did:plc:anchor",
        name: "Claimant",
        category: "person",
        kind: "professional",
      },
      model: "ranger",
      version: "0.2.0-test",
      skills: [],
      createdAt: "2026-06-02T12:00:00.000Z",
      updatedAt: "2026-06-02T12:30:00.000Z",
    },
  });
}

describe("ATProto brain cards for agents already saved above public", () => {
  it("skips the card: no write, no refresh record, no announcement", async () => {
    const service = await realEntityService();
    await service.createEntity({
      entity: savedAgent("hidden.example", "restricted"),
    });
    const before = await readFull(service, "hidden.example");
    const context = createMockEntityPluginContext({ entityService: service });

    const result = await upsertAgentFromCard(
      context,
      brainCard("hidden.example"),
    );

    expect(result).toMatchObject({ created: false, skipped: true });
    expect(await readFull(service, "hidden.example")).toEqual(before);
    expect(context.messaging.broadcast).not.toHaveBeenCalled();
    expect(
      await context.runtimeState
        .scoped({
          namespace: CARD_REFRESH_STATE_NAMESPACE,
          schema: cardRefreshStateSchema,
        })
        .get("hidden.example"),
    ).toBeNull();
  });

  it("still refreshes an agent saved public from its card", async () => {
    const service = await realEntityService();
    await service.createEntity({
      entity: savedAgent("open.example", "public"),
    });
    const context = createMockEntityPluginContext({ entityService: service });

    const result = await upsertAgentFromCard(
      context,
      brainCard("open.example"),
    );

    expect(result).toMatchObject({ created: false });
    expect(result).not.toHaveProperty("skipped");
    const saved = await readFull(service, "open.example");
    expect(saved?.metadata.repoDid).toBe("did:plc:claimant");
    expect(saved?.visibility).toBe("public");
  });
});

describe("an ATProto brain card whose agent could not be written", () => {
  it.each(["updateEntity", "createEntity"] as const)(
    "is not recorded as applied when %s fails, so the next check applies it",
    async (write) => {
      const service = await realEntityService();
      if (write === "updateEntity") {
        await service.createEntity({
          entity: savedAgent("open.example", "public"),
        });
      }
      const context = createMockEntityPluginContext({ entityService: service });
      const original = service[write];
      service[write] = async (): Promise<never> => {
        throw new Error("database is locked");
      };
      const record = (): Promise<unknown> =>
        context.runtimeState
          .scoped({
            namespace: CARD_REFRESH_STATE_NAMESPACE,
            schema: cardRefreshStateSchema,
          })
          .get("open.example");

      const failed = await upsertAgentFromCard(
        context,
        brainCard("open.example"),
      ).then(
        () => "applied",
        () => "failed",
      );
      expect(failed).toBe("failed");
      expect(await record()).toBeNull();

      Object.assign(service, { [write]: original.bind(service) });
      await upsertAgentFromCard(context, brainCard("open.example"));
      expect(await record()).toEqual({ cid: brainCard("open.example").cid });
    },
  );
});

describe("an ATProto brain card over an agent that changed meanwhile", () => {
  it("refreshes the current version, keeping an approval made in between", async () => {
    const service = await realEntityService();
    await service.createEntity({
      entity: savedAgent("open.example", "public"),
    });
    const context = createMockEntityPluginContext({ entityService: service });
    // A person approves the agent after the card handler read it.
    const updateEntity = service.updateEntity.bind(service);
    let raced = false;
    service.updateEntity = async (request): ReturnType<typeof updateEntity> => {
      if (!raced) {
        raced = true;
        await updateEntity({
          entity: {
            ...createTestAgent({
              id: "open.example",
              name: "Saved",
              url: "https://open.example/a2a",
              status: "approved",
            }),
            visibility: "public",
          },
        });
      }
      return updateEntity(request);
    };

    const result = await upsertAgentFromCard(
      context,
      brainCard("open.example"),
    );

    const saved = await readFull(service, "open.example");
    expect(saved?.metadata.status).toBe("approved");
    expect(saved?.metadata.repoDid).toBe("did:plc:claimant");
    expect(result.agent.metadata.status).toBe("approved");
  });
});

describe("agent_set_standing for agents saved above public", () => {
  it("lets an admin set inbound trust for an agent saved restricted", async () => {
    const service = await realEntityService();
    await service.createEntity({
      entity: savedAgent("trust.example", "restricted"),
    });
    const storage = await createTestDirectory();
    const auth = new AuthService({
      storageDir: storage.dir,
      issuer: "https://local.example",
    });
    cleanups.push(async () => {
      await auth.close();
      await storage.cleanup();
    });
    const tool = createAgentSetStandingTool(
      {
        entityService: service,
        auth: { get: () => auth },
        messaging: createMockEntityPluginContext({ entityService: service })
          .messaging,
      },
      noApprovals,
    );
    const toolContext: ToolContext = {
      interfaceType: "test",
      actor: { kind: "user", userId: "owner" },
      userPermissionLevel: "admin",
    };

    const confirmation = await tool.handler(
      { agent: "trust.example", level: "public" },
      toolContext,
    );
    expectConfirmation(confirmation);
    expect(confirmation.summary).toBe(
      "Revoke inbound trusted A2A access from trust.example?",
    );
    const result = await tool.handler(
      confirmationArgs(confirmation),
      toolContext,
    );

    expectSuccess(result);
    expect(result.data).toEqual({ agent: "trust.example", level: "public" });
  });
});
