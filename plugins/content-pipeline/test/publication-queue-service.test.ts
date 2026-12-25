import { describe, expect, it } from "bun:test";
import {
  baseEntitySchema,
  createMockShell,
  createServicePluginContext,
  createTestEntityAdapter,
} from "@brains/plugins/test";
import { QueueManager } from "../src/queue-manager";
import { PublicationQueueService } from "../src/publication-queue-service";

async function createFixture(): Promise<{
  context: ReturnType<typeof createServicePluginContext>;
  queueManager: QueueManager;
  service: PublicationQueueService;
}> {
  const context = createServicePluginContext(
    createMockShell(),
    "content-pipeline",
  );
  context.entities.register(
    "social-post",
    baseEntitySchema,
    createTestEntityAdapter("social-post"),
  );
  for (const [id, title] of [
    ["first", "First post"],
    ["second", "Second post"],
    ["third", "Third post"],
  ] as const) {
    await context.entityService.createEntity({
      entity: {
        id,
        entityType: "social-post",
        content: `---\ntitle: ${title}\nstatus: draft\n---\n\nBody`,
        metadata: { title, status: "draft" },
      },
    });
  }
  const queueManager = QueueManager.createFresh();
  return {
    context,
    queueManager,
    service: new PublicationQueueService(context, queueManager),
  };
}

describe("PublicationQueueService", () => {
  it("persists queue intent on the entity and operational order in runtime state", async () => {
    const { context, queueManager, service } = await createFixture();

    const result = await service.enqueue("social-post", "first", {
      interfaceType: "studio",
      actor: { kind: "user", userId: "operator" },
      userPermissionLevel: "admin",
      authorization: "user",
    });

    expect(result.position).toBe(1);
    expect(await queueManager.list("social-post")).toEqual([
      expect.objectContaining({
        entityId: "first",
        entityType: "social-post",
        position: 1,
      }),
    ]);
    const entity = await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    });
    expect(entity?.metadata).toMatchObject({ status: "queued" });
    expect(entity?.metadata).not.toHaveProperty("queueOrder");
    expect(entity?.content).toContain("status: queued");
    expect(await service.listStored()).toEqual([
      expect.objectContaining({
        entityType: "social-post",
        entityId: "first",
        rank: 1024,
        revision: 1,
        contentHashAtEnqueue: expect.any(String),
        authContext: expect.objectContaining({
          interfaceType: "studio",
          actor: { kind: "user", userId: "operator" },
          authorization: "user",
        }),
      }),
    ]);
  });

  it("reorders runtime records without rewriting entity content", async () => {
    const { context, queueManager, service } = await createFixture();
    await service.enqueue("social-post", "first");
    await service.enqueue("social-post", "second");
    await service.enqueue("social-post", "third");
    const before = await context.entityService.getEntity({
      entityType: "social-post",
      id: "third",
    });

    await service.reorder("social-post", "third", 1);

    expect(
      (await queueManager.list("social-post")).map((entry) => entry.entityId),
    ).toEqual(["third", "first", "second"]);
    expect(
      (await service.listStored("social-post")).map((entry) => ({
        id: entry.entityId,
        rank: entry.rank,
      })),
    ).toEqual([
      { id: "third", rank: 1024 },
      { id: "first", rank: 2048 },
      { id: "second", rank: 3072 },
    ]);
    const after = await context.entityService.getEntity({
      entityType: "social-post",
      id: "third",
    });
    expect(after?.content).toBe(before?.content);
    expect(after?.contentHash).toBe(before?.contentHash);
  });

  it("removes queue intent and its runtime record", async () => {
    const { context, queueManager, service } = await createFixture();
    await service.enqueue("social-post", "first");
    await service.enqueue("social-post", "second");

    await service.remove("social-post", "first");

    expect(
      (await queueManager.list("social-post")).map((entry) => entry.entityId),
    ).toEqual(["second"]);
    expect(await service.listStored("social-post")).toEqual([
      expect.objectContaining({ entityId: "second", rank: 1024 }),
    ]);
    const entity = await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    });
    expect(entity?.metadata).toMatchObject({ status: "draft" });
    expect(entity?.content).toContain("status: draft");
  });

  it("cleans operational state after successful publication", async () => {
    const { context, queueManager, service } = await createFixture();
    await service.enqueue("social-post", "first");
    const entity = await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    });
    if (!entity) throw new Error("fixture entity missing");
    await context.entityService.updateEntity({
      entity: {
        ...entity,
        metadata: { ...entity.metadata, status: "published" },
        content: entity.content.replace("status: queued", "status: published"),
      },
    });

    await service.complete("social-post", "first");

    expect(await service.listStored("social-post")).toEqual([]);
    expect(await queueManager.list("social-post")).toEqual([]);
  });

  it("persists failed publication state before dropping operational order", async () => {
    const { context, queueManager, service } = await createFixture();
    await service.enqueue("social-post", "first");

    await service.fail("social-post", "first", "Provider unavailable");

    expect(await service.listStored("social-post")).toEqual([]);
    expect(await queueManager.list("social-post")).toEqual([]);
    const entity = await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    });
    expect(entity?.metadata).toMatchObject({
      status: "failed",
      error: "Provider unavailable",
    });
    expect(entity?.content).toContain("status: failed");
  });

  it.each([
    ["a bare fence", "\n", "---"],
    ["a fence with a trailing space", "\n", "--- "],
    ["a fence with a trailing tab", "\n", "---\t"],
    ["a CRLF file", "\r\n", "---"],
    ["a CRLF file with a trailing space", "\r\n", "--- "],
  ])(
    "writes queue status into frontmatter behind %s",
    async (_l, eol, fence) => {
      const { context, service } = await createFixture();
      await context.entityService.createEntity({
        entity: {
          id: "fenced",
          entityType: "social-post",
          content: [
            "---",
            "title: Fenced",
            "status: draft",
            fence,
            "Body",
          ].join(eol),
          metadata: { title: "Fenced", status: "draft" },
        },
      });

      await service.enqueue("social-post", "fenced");

      const entity = await context.entityService.getEntity({
        entityType: "social-post",
        id: "fenced",
      });
      expect(entity?.content).toBe(
        "---\ntitle: Fenced\nstatus: queued\n---\nBody\n",
      );
    },
  );

  it("reconciles a fresh in-memory queue from entities and runtime ordering", async () => {
    const { context, service } = await createFixture();
    await service.enqueue("social-post", "first");
    await service.enqueue("social-post", "second");
    await service.reorder("social-post", "second", 1);
    const storedBeforeRestart = await service.listStored("social-post");

    const restoredManager = QueueManager.createFresh();
    const restored = new PublicationQueueService(context, restoredManager);
    await restored.reconcile(["social-post"]);

    expect(
      (await restoredManager.list("social-post")).map((entry) => ({
        id: entry.entityId,
        queuedAt: entry.queuedAt,
      })),
    ).toEqual(
      storedBeforeRestart.map((entry) => ({
        id: entry.entityId,
        queuedAt: entry.queuedAt,
      })),
    );
  });

  // Unscoped reads see public entities only; reconcile once dropped every
  // queued non-public entity's record on restart.
  it("keeps a non-public queued entity across a restart", async () => {
    const { context, service } = await createFixture();
    await context.entityService.createEntity({
      entity: {
        id: "members-only",
        entityType: "social-post",
        content: "---\ntitle: Members only\nstatus: draft\n---\n\nBody",
        metadata: { title: "Members only", status: "draft" },
        visibility: "shared",
      },
    });
    await service.enqueue("social-post", "members-only");

    const restoredManager = QueueManager.createFresh();
    const restored = new PublicationQueueService(context, restoredManager);
    await restored.reconcile(["social-post"]);

    expect(
      (await restoredManager.list("social-post")).map(
        (entry) => entry.entityId,
      ),
    ).toEqual(["members-only"]);
  });

  it("holds a queued entity whose runtime record is missing and drops orphaned records", async () => {
    const { context, queueManager, service } = await createFixture();
    await service.enqueue("social-post", "first");
    await service.enqueue("social-post", "second");

    // Simulate recoverable runtime-state loss for one queued entity.
    await service.deleteStored("social-post", "second");
    // Simulate an entity transition committed before stale queue cleanup.
    const first = await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    });
    if (!first) throw new Error("fixture entity missing");
    await context.entityService.updateEntity({
      entity: {
        ...first,
        metadata: { ...first.metadata, status: "draft" },
        content: first.content.replace("status: queued", "status: draft"),
      },
    });

    await service.reconcile(["social-post"]);

    // Without its record, second's chosen time (if any) is unknown.
    expect(await queueManager.list("social-post")).toEqual([]);
    expect(await service.listStored("social-post")).toEqual([]);
    const second = await context.entityService.getEntity({
      entityType: "social-post",
      id: "second",
    });
    expect(second?.metadata).toMatchObject({ status: "failed" });
    expect(second?.content).toContain("status: failed");
  });
});

// What a type needs before it can be published is checked when it is
// queued, not when it is written: a draft may leave it empty.
describe("publish requirements", () => {
  it("refuses to queue an entry missing what its type needs to publish", async () => {
    const context = createServicePluginContext(
      createMockShell(),
      "content-pipeline",
    );
    context.entities.register(
      "post",
      baseEntitySchema,
      createTestEntityAdapter("post"),
      {
        publish: {
          publishStatuses: ["queued", "published"],
          requiredFields: ["excerpt", "author"],
        },
      },
    );
    await context.entityService.createEntity({
      entity: {
        id: "unready",
        entityType: "post",
        content: "---\ntitle: Unready\nstatus: draft\n---\n\nBody",
        metadata: {
          title: "Unready",
          status: "draft",
          excerpt: "",
          author: "",
        },
      },
    });
    const service = new PublicationQueueService(
      context,
      QueueManager.createFresh(),
    );
    await expect(service.enqueue("post", "unready")).rejects.toThrow(
      "Add excerpt and author before publishing.",
    );
    const unready = await context.entityService.getEntity({
      entityType: "post",
      id: "unready",
    });
    if (!unready) throw new Error("The draft was not written");
    await context.entityService.updateEntity({
      entity: {
        ...unready,
        metadata: {
          title: "Unready",
          status: "draft",
          excerpt: "Ready now.",
          author: "Alex",
        },
      },
    });
    expect((await service.enqueue("post", "unready")).position).toBe(1);
  });
});

describe("PublicationQueueService with a publish time", () => {
  it("never exposes a draft to the next run before installing its time", async () => {
    const { service, queueManager } = await createFixture();
    const add = queueManager.add.bind(queueManager);
    const at = "2999-01-01T09:00:00.000Z";
    let inspected = false;
    queueManager.add = async (...args): Promise<{ position: number }> => {
      const added = await add(...args);
      expect(await queueManager.getNext("social-post")).toBeNull();
      expect((await service.listStored())[0]?.publishAt).toBe(at);
      inspected = true;
      return added;
    };
    await service.schedule("social-post", "first", at);
    expect(inspected).toBe(true);
    await service.remove("social-post", "first");
    expect(await service.listStored()).toEqual([]);
    expect(await queueManager.list("social-post")).toEqual([]);
  });

  it("does not admit a private draft or revive a staged date on a later queue request", async () => {
    const { context, service, queueManager } = await createFixture();
    const draft = await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    });
    if (!draft) throw new Error("Missing draft");
    await context.entityService.updateEntity({
      entity: { ...draft, visibility: "restricted" },
    });
    await expect(
      service.schedule("social-post", "first", "2999-01-01T09:00:00.000Z"),
    ).rejects.toThrow("draft changed");
    expect(await queueManager.getNext("social-post")).toBeNull();
    expect(await queueManager.list("social-post")).toEqual([]);
    await context.entityService.updateEntity({
      entity: { ...draft, visibility: "public" },
    });
    await service.enqueue("social-post", "first");
    expect((await service.listStored())[0]).not.toHaveProperty("publishAt");
    expect((await queueManager.getNext("social-post"))?.entityId).toBe("first");
  });

  it("does not schedule what was written from another brain's content", async () => {
    const { context, service, queueManager } = await createFixture();
    const draft = await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    });
    if (!draft) throw new Error("Missing draft");
    await context.entityService.updateEntity({
      entity: { ...draft, fromBrains: ["third.example"] },
    });
    await expect(
      service.schedule("social-post", "first", "2999-01-01T09:00:00.000Z"),
    ).rejects.toThrow("draft changed");
    expect(await queueManager.list("social-post")).toEqual([]);
  });

  it("queues a draft for a chosen time, keeps the time across a restart, and can take it away", async () => {
    const { context, queueManager, service } = await createFixture();

    await service.schedule("social-post", "first", "2026-12-10T09:00:00.000Z");

    expect(await queueManager.list("social-post")).toEqual([
      expect.objectContaining({
        entityId: "first",
        publishAt: "2026-12-10T09:00:00.000Z",
      }),
    ]);
    const entity = await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    });
    expect(entity?.metadata).toMatchObject({ status: "queued" });
    expect(await service.listStored()).toEqual([
      expect.objectContaining({ publishAt: "2026-12-10T09:00:00.000Z" }),
    ]);

    // A restart rebuilds the queue from what was kept.
    const restarted = QueueManager.createFresh();
    await new PublicationQueueService(context, restarted).reconcile([
      "social-post",
    ]);
    expect(await restarted.list("social-post")).toEqual([
      expect.objectContaining({
        entityId: "first",
        publishAt: "2026-12-10T09:00:00.000Z",
      }),
    ]);

    await service.schedule("social-post", "first", undefined);
    expect((await queueManager.list("social-post"))[0]).not.toHaveProperty(
      "publishAt",
    );
    expect((await service.listStored())[0]).not.toHaveProperty("publishAt");
  });
});
