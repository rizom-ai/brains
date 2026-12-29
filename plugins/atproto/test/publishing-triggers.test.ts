import { createAtprotoPlugin, type AtprotoTestPlugin } from "./atproto-plugins";
import { createMockShell as createBaseMockShell } from "@brains/plugins/test";
import { describe, expect, it, mock } from "bun:test";
import { SYSTEM_CHANNELS, type BaseEntity } from "@brains/plugins";
import { waitUntil } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  ATPROTO_PUBLISH_FAILED,
  AtprotoProjectionRegistry,
  listCanonicalAtprotoLexicons,
  type AtprotoLexicon,
  type AtprotoPdsClientLike,
} from "../src";

function createMockShell(
  options: Parameters<typeof createBaseMockShell>[0] = {},
): ReturnType<typeof createBaseMockShell> {
  const shell = createBaseMockShell({
    ...options,
    profileKind: "collective",
  });
  shell.getProfileKindRegistry().register("test", {
    kind: "collective",
    category: "organization",
    fields: z.object({}),
    labels: { singular: "Collective", plural: "Collectives" },
  });
  shell.getProfileKindRegistry().finalize();
  return shell;
}

/**
 * Let queued work run to completion.
 *
 * Yielding, not sleeping: `Bun.sleep(0)` gives the loop a turn rather than
 * waiting for a duration. Used where the assertion is that something has *not*
 * happened, which has no condition to wait for — only turns in which it did
 * not occur.
 */
async function settleTicks(count = 20): Promise<void> {
  for (let i = 0; i < count; i += 1) {
    await Bun.sleep(0);
  }
}

function createEntity(
  input: {
    entityType?: string;
    visibility?: "public" | "restricted";
    status?: string;
  } = {},
): BaseEntity {
  return {
    id: "note-123",
    entityType: input.entityType ?? "note",
    content: "A public note",
    created: "2026-07-20T10:00:00.000Z",
    updated: "2026-07-20T10:00:00.000Z",
    visibility: input.visibility ?? "public",
    contentHash: "note-hash",
    metadata: {
      title: "Public note",
      ...(input.status && { status: input.status }),
    },
  };
}

function createLexicon(id: string): AtprotoLexicon {
  return {
    lexicon: 1,
    id,
    defs: {
      main: {
        type: "record",
        key: "tid",
        record: {
          type: "object",
          required: ["title", "createdAt"],
          properties: {
            title: { type: "string" },
            createdAt: { type: "string", format: "datetime" },
          },
        },
      },
    },
  };
}

function createRegistry(
  input: { isPublishable?: (entity: BaseEntity) => boolean } = {},
): AtprotoProjectionRegistry {
  const registry = new AtprotoProjectionRegistry();
  registry.register({
    ...(input.isPublishable && { isPublishable: input.isPublishable }),
    entityType: "note",
    collection: "ai.rizom.brain.note",
    lexicon: createLexicon("ai.rizom.brain.note"),
    validate: false,
    buildRecord: async ({ entity }) => ({
      $type: "ai.rizom.brain.note",
      title: String(entity.metadata["title"]),
      createdAt: entity.created,
    }),
  });
  return registry;
}

function createClientMocks(input: { putError?: Error } = {}): {
  client: AtprotoPdsClientLike;
  createSession: ReturnType<typeof mock>;
  putRecord: ReturnType<typeof mock>;
  deleteRecord: ReturnType<typeof mock>;
} {
  const createSession = mock(async () => ({
    did: "did:plc:repo",
    handle: "brain.example.com",
    accessJwt: "access-token",
    refreshJwt: "refresh-token",
  }));
  const putRecord = mock(
    async (
      _input: Parameters<NonNullable<AtprotoPdsClientLike["putRecord"]>>[0],
    ) => {
      if (input.putError) throw input.putError;
      return { uri: "at://did:plc:repo/record", cid: "cid" };
    },
  );
  const deleteRecord = mock(async () => {});
  return {
    client: {
      createSession,
      createRecord: mock(async () => ({
        uri: "at://did:plc:repo/record",
        cid: "cid",
      })),
      putRecord,
      deleteRecord,
    },
    createSession,
    putRecord,
    deleteRecord,
  };
}

function createConfiguredPlugin(
  registry: AtprotoProjectionRegistry,
  client: AtprotoPdsClientLike,
  config: { lexiconAuthority?: boolean } = {},
): AtprotoTestPlugin {
  return createAtprotoPlugin(
    {
      identifier: "brain.example.com",
      appPassword: "secret",
      repoDid: "did:plc:repo",
      ...config,
    },
    {
      projectionRegistry: registry,
      createPdsClient: () => client,
    },
  );
}

// Real boots broadcast pluginsRegistered before ready; startup-check boots
// never do. Tests that expect boot publishing must arm the full-boot signal.
async function armFullBoot(
  shell: ReturnType<typeof createMockShell>,
): Promise<void> {
  await shell.getMessageBus().send({
    type: SYSTEM_CHANNELS.pluginsRegistered,
    payload: {},
    sender: "test",
    broadcast: true,
  });
}

describe("AT Protocol ambient publishing triggers", () => {
  it("does not publish the brain card on the plugins-registered coordination event", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client);
    const shell = createMockShell({ domain: "brain.example.com" });
    await plugin.register(shell);

    await shell.getMessageBus().send({
      type: SYSTEM_CHANNELS.pluginsRegistered,
      payload: {},
      sender: "test",
      broadcast: true,
    });
    await plugin.shutdown();

    expect(client.putRecord).not.toHaveBeenCalled();
  });

  it("upserts the brain card from identity loaded before ready", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client);
    const shell = createMockShell({ domain: "brain.example.com" });
    await plugin.register(shell);
    shell.getIdentity = (): ReturnType<typeof shell.getIdentity> => ({
      name: "Ready Brain",
      role: "Post-registration role",
      purpose: "Identity loaded before ready",
      values: ["presence", "coordination"],
    });
    shell.getProfile = (): ReturnType<typeof shell.getProfile> => ({
      name: "Ready Anchor",
      description: "Loaded profile",
    });

    await armFullBoot(shell);
    await plugin.ready();
    await plugin.shutdown();

    expect(client.putRecord).toHaveBeenCalledTimes(1);
    expect(client.putRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        repo: "did:plc:repo",
        collection: "ai.rizom.brain.card",
        rkey: "self",
        validate: false,
        record: expect.objectContaining({
          brain: expect.objectContaining({
            name: "Ready Brain",
            role: "Post-registration role",
            purpose: "Identity loaded before ready",
            values: ["presence", "coordination"],
          }),
          anchor: expect.objectContaining({
            name: "Ready Anchor",
            category: "organization",
            kind: "collective",
          }),
        }),
      }),
    );
    expect(client.putRecord).not.toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "com.atproto.lexicon.schema",
      }),
    );
  });

  function countCardWrites(
    client: ReturnType<typeof createClientMocks>,
  ): number {
    return client.putRecord.mock.calls.filter(
      ([input]) =>
        input.collection === "ai.rizom.brain.card" && input.rkey === "self",
    ).length;
  }

  /** Card writes after the boot publish has landed and `messages` arrive. */
  async function countCardWritesAfter(
    messages: Array<{ type: string; payload: Record<string, unknown> }>,
    options: { concurrent?: boolean; peer?: boolean } = {},
  ): Promise<number> {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client);
    const shell = createMockShell({ domain: "brain.example.com" });
    await plugin.register(shell);
    await armFullBoot(shell);
    await plugin.ready();
    await waitUntil(
      () => countCardWrites(client) === 1,
      "the boot card publish",
    );

    // A peer event is a change the runtime's other process made.
    const send = (message: (typeof messages)[number]): Promise<unknown> =>
      options.peer
        ? shell.getMessageBus().deliverPeer(message.type, message.payload)
        : shell.getMessageBus().send({
            ...message,
            sender: "test",
            broadcast: true,
          });
    if (options.concurrent) {
      await Promise.all(messages.map(send));
    } else {
      for (const message of messages) await send(message);
    }
    await plugin.shutdown();

    return countCardWrites(client);
  }

  it("republishes the brain card once the shell signals an identity change", async () => {
    const writes = await countCardWritesAfter([
      {
        type: SYSTEM_CHANNELS.identityChanged,
        payload: { entityType: "anchor-profile" },
      },
    ]);

    expect(writes).toBe(2);
  });

  for (const type of ["entity:created", "entity:updated", "entity:deleted"]) {
    it(`republishes the brain card on skill ${type}`, async () => {
      const writes = await countCardWritesAfter([
        { type, payload: { entityType: "skill", entityId: "skill-1" } },
      ]);

      expect(writes).toBe(2);
    });
  }

  it("republishes the brain card when the worker changes a skill", async () => {
    const writes = await countCardWritesAfter(
      [
        {
          type: "entity:updated",
          payload: { entityType: "skill", entityId: "skill-1" },
        },
      ],
      { peer: true },
    );

    expect(writes).toBe(2);
  });

  it("coalesces a burst of skill changes into one pending republish", async () => {
    const writes = await countCardWritesAfter(
      Array.from({ length: 5 }, (_, index) => ({
        type: "entity:created",
        payload: { entityType: "skill", entityId: `skill-${index}` },
      })),
      { concurrent: true },
    );

    expect(writes).toBe(2);
  });

  it("covers changes before the boot publish with the boot publish", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client);
    const shell = createMockShell({ domain: "brain.example.com" });
    await plugin.register(shell);
    await armFullBoot(shell);

    await shell.getMessageBus().send({
      type: SYSTEM_CHANNELS.identityChanged,
      payload: { entityType: "anchor-profile" },
      sender: "test",
      broadcast: true,
    });
    await plugin.ready();
    await plugin.shutdown();

    expect(countCardWrites(client)).toBe(1);
  });

  it("leaves identity entity events to the shell's refreshed identity signal", async () => {
    const writes = await countCardWritesAfter(
      ["brain-character", "anchor-profile"].map((entityType) => ({
        type: "entity:updated",
        payload: { entityType, entityId: entityType },
      })),
    );

    expect(writes).toBe(1);
  });

  it("upserts every canonical lexicon schema when this repo is the authority", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client, {
      lexiconAuthority: true,
    });
    const shell = createMockShell({ domain: "brain.example.com" });
    await plugin.register(shell);

    await armFullBoot(shell);
    await plugin.ready();
    await plugin.shutdown();

    const lexicons = listCanonicalAtprotoLexicons();
    expect(client.createSession).toHaveBeenCalledTimes(2);
    expect(client.putRecord).toHaveBeenCalledTimes(lexicons.length + 1);
    for (const lexicon of lexicons) {
      expect(client.putRecord).toHaveBeenCalledWith({
        repo: "did:plc:repo",
        collection: "com.atproto.lexicon.schema",
        rkey: lexicon.id,
        record: {
          $type: "com.atproto.lexicon.schema",
          ...lexicon,
        },
      });
    }
  });

  it("converges lexicon schemas under the same record keys on every ready call", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client, {
      lexiconAuthority: true,
    });
    const shell = createMockShell({ domain: "brain.example.com" });
    await plugin.register(shell);

    await armFullBoot(shell);
    for (let index = 0; index < 2; index += 1) {
      await plugin.ready();
    }
    await plugin.shutdown();

    for (const lexicon of listCanonicalAtprotoLexicons()) {
      const matchingCalls = client.putRecord.mock.calls.filter(
        ([input]) =>
          input.collection === "com.atproto.lexicon.schema" &&
          input.rkey === lexicon.id,
      );
      expect(matchingCalls).toHaveLength(2);
    }
  });

  it("isolates one schema failure and continues publishing the remaining lexicons", async () => {
    const client = createClientMocks();
    const putRecord = mock(
      async (
        input: Parameters<NonNullable<AtprotoPdsClientLike["putRecord"]>>[0],
      ) => {
        if (
          input.collection === "com.atproto.lexicon.schema" &&
          input.rkey === "ai.rizom.brain.card"
        ) {
          throw new Error("schema rejected");
        }
        return { uri: "at://did:plc:repo/record", cid: "cid" };
      },
    );
    client.client.putRecord = putRecord;
    const plugin = createConfiguredPlugin(createRegistry(), client.client, {
      lexiconAuthority: true,
    });
    const shell = createMockShell({ domain: "brain.example.com" });
    const failures: unknown[] = [];
    shell.getMessageBus().subscribe(ATPROTO_PUBLISH_FAILED, async (message) => {
      failures.push(message.payload);
      return { success: true };
    });
    await plugin.register(shell);

    await armFullBoot(shell);
    await plugin.ready();
    await plugin.shutdown();

    expect(putRecord).toHaveBeenCalledTimes(
      listCanonicalAtprotoLexicons().length + 1,
    );
    expect(putRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "com.atproto.lexicon.schema",
        rkey: "ai.rizom.brain.topic",
      }),
    );
    expect(failures).toEqual([
      {
        operation: "upsert-record",
        entityType: "lexicon-schema",
        entityId: "ai.rizom.brain.card",
        collection: "com.atproto.lexicon.schema",
        error: "schema rejected",
      },
    ]);
  });

  it("skips the ready trigger when publishing credentials are absent", async () => {
    const createPdsClient = mock(() => createClientMocks().client);
    const plugin = createAtprotoPlugin(
      { lexiconAuthority: true },
      { projectionRegistry: createRegistry(), createPdsClient },
    );
    const shell = createMockShell({ domain: "brain.example.com" });
    await plugin.register(shell);

    await armFullBoot(shell);
    await plugin.ready();
    await plugin.shutdown();

    expect(createPdsClient).not.toHaveBeenCalled();
  });

  it("stays silent rather than reporting failures without credentials", async () => {
    // The credentials gate lives on the trigger path, not just at the PDS
    // client. Without it an unconfigured brain would attempt every ambient
    // publish, fail, and broadcast a publish-failed event for each one.
    const plugin = createAtprotoPlugin(
      { lexiconAuthority: true },
      { projectionRegistry: createRegistry() },
    );
    const shell = createMockShell({ domain: "brain.example.com" });
    const failures: unknown[] = [];
    shell.getMessageBus().subscribe(ATPROTO_PUBLISH_FAILED, async (message) => {
      failures.push(message.payload);
      return { success: true };
    });
    await plugin.register(shell);

    await armFullBoot(shell);
    await plugin.ready();
    await settleTicks();
    await plugin.shutdown();

    expect(failures).toEqual([]);
  });

  it("skips boot publishing when the registration broadcast never fired", async () => {
    // startup-check boots run ready hooks but never emit pluginsRegistered;
    // they are documented as side-effect-free and must not write to the PDS.
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client, {
      lexiconAuthority: true,
    });
    const shell = createMockShell({ domain: "brain.example.com" });
    await plugin.register(shell);

    await plugin.ready();
    await plugin.shutdown();

    expect(client.createSession).not.toHaveBeenCalled();
    expect(client.putRecord).not.toHaveBeenCalled();
  });

  it("resolves ready() while the PDS is still in flight", async () => {
    let releasePut = (): void => {};
    const gate = new Promise<void>((resolve) => {
      releasePut = resolve;
    });
    const putRecord = mock(async () => {
      await gate;
      return { uri: "at://did:plc:repo/record", cid: "cid" };
    });
    const client: AtprotoPdsClientLike = {
      createSession: mock(async () => ({
        did: "did:plc:repo",
        handle: "brain.example.com",
        accessJwt: "access-token",
        refreshJwt: "refresh-token",
      })),
      createRecord: mock(async () => ({
        uri: "at://did:plc:repo/record",
        cid: "cid",
      })),
      putRecord,
      deleteRecord: mock(async () => {}),
    };
    const plugin = createConfiguredPlugin(createRegistry(), client);
    const shell = createMockShell({ domain: "brain.example.com" });
    await plugin.register(shell);

    await armFullBoot(shell);
    // Boot must not block on the PDS: ready() schedules the publish and
    // returns; a hung ready() here fails the test by timeout.
    await plugin.ready();

    releasePut();
    await plugin.shutdown();
    expect(putRecord).toHaveBeenCalledTimes(1);
  });

  it("upserts a public projected entity after publish completion", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client);
    const shell = createMockShell({ domain: "brain.example.com" });
    shell.addEntities([createEntity()]);
    await plugin.register(shell);

    await shell.getMessageBus().send({
      type: "publish:completed",
      payload: {
        entityType: "note",
        entityId: "note-123",
        result: { id: "note-123" },
      },
      sender: "publish-service",
      broadcast: true,
    });
    await plugin.shutdown();

    expect(client.putRecord).toHaveBeenCalledTimes(1);
    expect(client.putRecord).toHaveBeenCalledWith({
      repo: "did:plc:repo",
      collection: "ai.rizom.brain.note",
      rkey: "note-123",
      validate: false,
      record: {
        $type: "ai.rizom.brain.note",
        title: "Public note",
        createdAt: "2026-07-20T10:00:00.000Z",
      },
    });
  });

  it("deletes the projected record when a public entity is deleted", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client);
    const shell = createMockShell({ domain: "brain.example.com" });
    await plugin.register(shell);
    const entity = createEntity();

    await shell.getMessageBus().send({
      type: "entity:deleted",
      payload: { entityType: "note", entityId: "note-123", entity },
      sender: "entity-service",
      broadcast: true,
    });
    await plugin.shutdown();

    expect(client.deleteRecord).toHaveBeenCalledWith({
      repo: "did:plc:repo",
      collection: "ai.rizom.brain.note",
      rkey: "note-123",
    });
    expect(client.putRecord).not.toHaveBeenCalled();
  });

  it("deletes the projected record when the worker deletes a public entity", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client);
    const shell = createMockShell({ domain: "brain.example.com" });
    await plugin.register(shell);
    const entity = createEntity();

    await shell.getMessageBus().deliverPeer("entity:deleted", {
      entityType: "note",
      entityId: "note-123",
      entity,
    });
    await plugin.shutdown();

    expect(client.deleteRecord).toHaveBeenCalledWith({
      repo: "did:plc:repo",
      collection: "ai.rizom.brain.note",
      rkey: "note-123",
    });
  });

  it("deletes the projected record when the worker turns an entity non-public", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client);
    const shell = createMockShell({ domain: "brain.example.com" });
    const entity = createEntity({ visibility: "restricted" });
    shell.addEntities([entity]);
    await plugin.register(shell);

    await shell.getMessageBus().deliverPeer("entity:updated", {
      entityType: "note",
      entityId: "note-123",
      entity,
    });
    await plugin.shutdown();

    expect(client.deleteRecord).toHaveBeenCalledWith({
      repo: "did:plc:repo",
      collection: "ai.rizom.brain.note",
      rkey: "note-123",
    });
  });

  it("deletes the projected record when an entity turns non-public", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client);
    const shell = createMockShell({ domain: "brain.example.com" });
    const entity = createEntity({ visibility: "restricted" });
    shell.addEntities([entity]);
    await plugin.register(shell);

    await shell.getMessageBus().send({
      type: "entity:updated",
      payload: { entityType: "note", entityId: "note-123", entity },
      sender: "entity-service",
      broadcast: true,
    });
    await plugin.shutdown();

    expect(client.deleteRecord).toHaveBeenCalledWith({
      repo: "did:plc:repo",
      collection: "ai.rizom.brain.note",
      rkey: "note-123",
    });
    expect(client.putRecord).not.toHaveBeenCalled();
  });

  it("deletes instead of upserting a public entity its projection does not deem publishable", async () => {
    // A public draft must never reach the PDS; deleting on update also cleans
    // up a draft record projected before this guard existed.
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(
      createRegistry({
        isPublishable: (entity) => entity.metadata["status"] === "published",
      }),
      client.client,
    );
    const shell = createMockShell({ domain: "brain.example.com" });
    const entity = createEntity({ status: "draft" });
    shell.addEntities([entity]);
    await plugin.register(shell);

    await shell.getMessageBus().send({
      type: "entity:updated",
      payload: { entityType: "note", entityId: "note-123", entity },
      sender: "entity-service",
      broadcast: true,
    });
    await plugin.shutdown();

    expect(client.deleteRecord).toHaveBeenCalledWith({
      repo: "did:plc:repo",
      collection: "ai.rizom.brain.note",
      rkey: "note-123",
    });
    expect(client.putRecord).not.toHaveBeenCalled();
  });

  it("upserts a public entity when it is created, as an import creates it", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client);
    const shell = createMockShell({ domain: "brain.example.com" });
    const entity = createEntity();
    shell.addEntities([entity]);
    await plugin.register(shell);

    await shell.getMessageBus().send({
      type: "entity:created",
      payload: { entityType: "note", entityId: "note-123", entity },
      sender: "entity-service",
      broadcast: true,
    });
    await plugin.shutdown();

    expect(client.putRecord).toHaveBeenCalledTimes(1);
    expect(client.putRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "ai.rizom.brain.note",
        rkey: "note-123",
      }),
    );
  });

  it("upserts a public entity once its projection deems it publishable", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(
      createRegistry({
        isPublishable: (entity) => entity.metadata["status"] === "published",
      }),
      client.client,
    );
    const shell = createMockShell({ domain: "brain.example.com" });
    const entity = createEntity({ status: "published" });
    shell.addEntities([entity]);
    await plugin.register(shell);

    await shell.getMessageBus().send({
      type: "entity:updated",
      payload: { entityType: "note", entityId: "note-123", entity },
      sender: "entity-service",
      broadcast: true,
    });
    await plugin.shutdown();

    expect(client.putRecord).toHaveBeenCalledTimes(1);
    expect(client.putRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "ai.rizom.brain.note",
        rkey: "note-123",
      }),
    );
    expect(client.deleteRecord).not.toHaveBeenCalled();
  });

  it("upserts a draft once the publish pipeline marks it published", async () => {
    // The pipeline persists status: "published" before broadcasting
    // publish:completed, so the re-fetched entity must reach the PDS.
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(
      createRegistry({
        isPublishable: (entity) => entity.metadata["status"] === "published",
      }),
      client.client,
    );
    const shell = createMockShell({ domain: "brain.example.com" });
    const draft = createEntity({ status: "draft" });
    shell.addEntities([draft]);
    await plugin.register(shell);
    const bus = shell.getMessageBus();

    await bus.send({
      type: "entity:updated",
      payload: { entityType: "note", entityId: "note-123", entity: draft },
      sender: "entity-service",
      broadcast: true,
    });

    const published = createEntity({ status: "published" });
    shell.addEntities([published]);
    await bus.send({
      type: "entity:updated",
      payload: { entityType: "note", entityId: "note-123", entity: published },
      sender: "entity-service",
      broadcast: true,
    });
    await bus.send({
      type: "publish:completed",
      payload: {
        entityType: "note",
        entityId: "note-123",
        result: { id: "note-123" },
      },
      sender: "publish-service",
      broadcast: true,
    });
    await plugin.shutdown();

    expect(client.deleteRecord).toHaveBeenCalledTimes(1);
    expect(client.putRecord).toHaveBeenCalledTimes(2);
    expect(client.putRecord).toHaveBeenLastCalledWith(
      expect.objectContaining({
        collection: "ai.rizom.brain.note",
        rkey: "note-123",
      }),
    );
    const [deleteOrder] = client.deleteRecord.mock.invocationCallOrder;
    const [, lastPutOrder] = client.putRecord.mock.invocationCallOrder;
    expect(lastPutOrder).toBeGreaterThan(deleteOrder ?? Infinity);
  });

  it("ignores entity types without a registered projection", async () => {
    const client = createClientMocks();
    const plugin = createConfiguredPlugin(createRegistry(), client.client);
    const shell = createMockShell({ domain: "brain.example.com" });
    shell.addEntities([createEntity({ entityType: "agent" })]);
    await plugin.register(shell);

    await shell.getMessageBus().send({
      type: "publish:completed",
      payload: {
        entityType: "agent",
        entityId: "note-123",
        result: { id: "note-123" },
      },
      sender: "publish-service",
      broadcast: true,
    });
    await plugin.shutdown();

    expect(client.createSession).not.toHaveBeenCalled();
    expect(client.putRecord).not.toHaveBeenCalled();
    expect(client.deleteRecord).not.toHaveBeenCalled();
  });

  it("serializes same-entity writes so a delete cannot lose to an in-flight upsert", async () => {
    const calls: string[] = [];
    let releaseUpsert = (): void => {};
    const gate = new Promise<void>((resolve) => {
      releaseUpsert = resolve;
    });
    const createSession = mock(async () => ({
      did: "did:plc:repo",
      handle: "brain.example.com",
      accessJwt: "access-token",
      refreshJwt: "refresh-token",
    }));
    const putRecord = mock(async () => {
      calls.push("put:start");
      await gate;
      calls.push("put:end");
      return { uri: "at://did:plc:repo/record", cid: "cid" };
    });
    const deleteRecord = mock(async () => {
      calls.push("delete");
    });
    const client: AtprotoPdsClientLike = {
      createSession,
      createRecord: mock(async () => ({
        uri: "at://did:plc:repo/record",
        cid: "cid",
      })),
      putRecord,
      deleteRecord,
    };
    const plugin = createConfiguredPlugin(createRegistry(), client);
    const shell = createMockShell({ domain: "brain.example.com" });
    const entity = createEntity();
    shell.addEntities([entity]);
    await plugin.register(shell);

    await shell.getMessageBus().send({
      type: "publish:completed",
      payload: {
        entityType: "note",
        entityId: "note-123",
        result: { id: "note-123" },
      },
      sender: "publish-service",
      broadcast: true,
    });
    await waitUntil(() => calls.includes("put:start"), "the upsert to start");

    await shell.getMessageBus().send({
      type: "entity:deleted",
      payload: { entityType: "note", entityId: "note-123", entity },
      sender: "entity-service",
      broadcast: true,
    });
    await settleTicks();
    expect(calls).toEqual(["put:start"]);

    releaseUpsert();
    await plugin.shutdown();

    expect(calls).toEqual(["put:start", "put:end", "delete"]);
    expect(deleteRecord).toHaveBeenCalledTimes(1);
  });

  it("still publishes distinct entities concurrently", async () => {
    let releaseUpserts = (): void => {};
    const gate = new Promise<void>((resolve) => {
      releaseUpserts = resolve;
    });
    const putRecord = mock(async () => {
      await gate;
      return { uri: "at://did:plc:repo/record", cid: "cid" };
    });
    const client: AtprotoPdsClientLike = {
      createSession: mock(async () => ({
        did: "did:plc:repo",
        handle: "brain.example.com",
        accessJwt: "access-token",
        refreshJwt: "refresh-token",
      })),
      createRecord: mock(async () => ({
        uri: "at://did:plc:repo/record",
        cid: "cid",
      })),
      putRecord,
      deleteRecord: mock(async () => {}),
    };
    const plugin = createConfiguredPlugin(createRegistry(), client);
    const shell = createMockShell({ domain: "brain.example.com" });
    shell.addEntities([createEntity(), { ...createEntity(), id: "note-456" }]);
    await plugin.register(shell);

    for (const entityId of ["note-123", "note-456"]) {
      await shell.getMessageBus().send({
        type: "publish:completed",
        payload: { entityType: "note", entityId, result: { id: entityId } },
        sender: "publish-service",
        broadcast: true,
      });
    }
    // Both upserts must be in flight while the gate is closed: per-entity
    // serialization must not degrade into one global write queue.
    await waitUntil(
      () => putRecord.mock.calls.length === 2,
      "both records to be written",
    );

    releaseUpserts();
    await plugin.shutdown();
    expect(putRecord).toHaveBeenCalledTimes(2);
  });

  it("reports PDS failures without failing the source publish event", async () => {
    const client = createClientMocks({
      putError: new Error("PDS unavailable"),
    });
    const plugin = createConfiguredPlugin(createRegistry(), client.client);
    const shell = createMockShell({ domain: "brain.example.com" });
    shell.addEntities([createEntity()]);
    const failures: unknown[] = [];
    shell.getMessageBus().subscribe(ATPROTO_PUBLISH_FAILED, async (message) => {
      failures.push(message.payload);
      return { success: true };
    });
    await plugin.register(shell);

    const response = await shell.getMessageBus().send({
      type: "publish:completed",
      payload: {
        entityType: "note",
        entityId: "note-123",
        result: { id: "note-123" },
      },
      sender: "publish-service",
      broadcast: true,
    });
    await plugin.shutdown();

    expect(response).toEqual({ success: true });
    expect(failures).toEqual([
      {
        operation: "upsert-record",
        entityType: "note",
        entityId: "note-123",
        collection: "ai.rizom.brain.note",
        error: "PDS unavailable",
      },
    ]);
  });
});
