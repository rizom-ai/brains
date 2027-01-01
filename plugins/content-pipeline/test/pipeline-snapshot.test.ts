import { describe, expect, it } from "bun:test";
import { BaseEntityAdapter, type BaseEntity } from "@brains/plugins";
import {
  baseEntitySchema,
  createMockShell,
  createServicePluginContext,
  type ServicePluginContext,
} from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { ProviderRegistry } from "../src/provider-registry";
import { QueueManager } from "../src/queue-manager";
import { RetryTracker } from "../src/retry-tracker";
import { PublishAttempts } from "../src/publish-attempts";
import {
  getPublicationPipelineSnapshot,
  publicationRefusal,
} from "../src/pipeline-snapshot";

class FixtureAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string) {
    super({
      entityType,
      purpose: "Publication pipeline snapshot fixture",
      schema: baseEntitySchema,
      frontmatterSchema: z.object({}),
    });
  }

  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { entityType: this.entityType, content: markdown };
  }
}

function registerType(context: ServicePluginContext, entityType: string): void {
  context.entities.register(
    entityType,
    baseEntitySchema,
    new FixtureAdapter(entityType),
  );
}

async function addEntity(
  context: ServicePluginContext,
  input: {
    entityType: string;
    id: string;
    status: string;
    title: string;
    error?: string;
    scheduledFor?: string;
    visibility?: "public" | "shared" | "restricted";
    updated?: string;
  },
): Promise<void> {
  await context.entityService.createEntity({
    entity: {
      id: input.id,
      entityType: input.entityType,
      content: input.title,
      ...(input.visibility ? { visibility: input.visibility } : {}),
      ...(input.updated ? { updated: input.updated } : {}),
      metadata: {
        status: input.status,
        title: input.title,
        ...(input.error ? { error: input.error } : {}),
        ...(input.scheduledFor ? { scheduledFor: input.scheduledFor } : {}),
      },
    },
  });
}

describe("publication pipeline snapshot", () => {
  it("joins registered provider entities, the queue, failures, and active jobs", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    registerType(context, "social-post");
    registerType(context, "workflow-card");

    await addEntity(context, {
      entityType: "social-post",
      id: "queued-post",
      status: "queued",
      title: "Queued post",
    });
    await addEntity(context, {
      entityType: "social-post",
      id: "draft-post",
      status: "draft",
      title: "Draft post",
    });
    await addEntity(context, {
      entityType: "social-post",
      id: "failed-post",
      status: "failed",
      title: "Failed post",
      error: "Provider rejected sender",
    });
    await addEntity(context, {
      entityType: "social-post",
      id: "published-post",
      status: "published",
      title: "Published post",
    });
    await addEntity(context, {
      entityType: "social-post",
      id: "lost-post",
      status: "unconfirmed",
      title: "Lost post",
      error: "It may already have gone out.",
    });
    // A type without that status, or an edit, leaves another on the entry.
    await addEntity(context, {
      entityType: "social-post",
      id: "edited-post",
      status: "draft",
      title: "Edited post",
    });
    await new PublishAttempts(context).doubt("social-post", "edited-post");
    // This status-bearing type is not registered with the content pipeline.
    await addEntity(context, {
      entityType: "workflow-card",
      id: "unrelated-draft",
      status: "draft",
      title: "Unrelated draft",
    });

    const providers = ProviderRegistry.createFresh();
    providers.register("social-post", {
      name: "linkedin",
      publish: async () => ({ id: "remote-post" }),
    });
    const queue = QueueManager.createFresh();
    await queue.add("social-post", "queued-post");
    queue.setPublishAt(
      "social-post",
      "queued-post",
      "2026-07-20T09:00:00.000Z",
    );
    const retries = RetryTracker.createFresh();
    retries.recordFailure("failed-post", "Transient provider error");
    type ActiveJobs = Awaited<
      ReturnType<ServicePluginContext["jobs"]["getActiveJobs"]>
    >;
    context.jobs.getActiveJobs = async (): Promise<ActiveJobs> => [
      {
        id: "job-1",
        type: "image:image-render-source",
        data: JSON.stringify({
          sourceEntityType: "social-post",
          sourceEntityId: "queued-post",
          attachmentType: "og-image",
        }),
        status: "processing",
        source: "content-pipeline",
        priority: 0,
        retryCount: 0,
        maxRetries: 3,
        lastError: null,
        lastErrorPublic: null,
        createdAt: 0,
        scheduledFor: 0,
        startedAt: null,
        completedAt: null,
        attemptId: "attempt-1",
        workerSlotId: "worker-a",
        workerSessionId: "session-a",
        leaseExpiresAt: 30_000,
        attemptHeartbeatAt: 0,
        runtimeUpdatedAt: 0,
        progress: null,
        metadata: {
          operationType: "content_operations",
          rootJobId: "job-1",
        },
      },
    ];

    const snapshot = await getPublicationPipelineSnapshot(
      context,
      providers,
      queue,
      retries,
    );

    expect(snapshot.summary).toEqual({
      draft: 1,
      queued: 1,
      generating: 1,
      failed: 1,
      unconfirmed: 2,
      published: 1,
      needsOperator: 4,
    });
    expect(snapshot.unconfirmed).toEqual([
      {
        entityId: "edited-post",
        entityType: "social-post",
        title: "Edited post",
        reason: expect.stringContaining("may already have gone out"),
        destination: "linkedin",
        marked: false,
      },
      {
        entityId: "lost-post",
        entityType: "social-post",
        title: "Lost post",
        reason: "It may already have gone out.",
        destination: "linkedin",
        marked: true,
      },
    ]);
    expect(snapshot.publishableEntityTypes).toEqual(["social-post"]);
    expect(snapshot.typeLabels).toEqual({ "social-post": "Social post" });
    const named = await getPublicationPipelineSnapshot(
      { ...context, entityDisplay: { "social-post": { label: "Update" } } },
      providers,
      queue,
      retries,
    );
    expect(named.typeLabels).toEqual({ "social-post": "Update" });
    expect(snapshot.queue).toEqual([
      expect.objectContaining({
        entityId: "queued-post",
        entityType: "social-post",
        title: "Queued post",
        position: 1,
        destination: "linkedin",
        scheduledFor: "2026-07-20T09:00:00.000Z",
      }),
    ]);
    expect(snapshot.generating).toEqual([
      {
        id: "job-1",
        label: "og-image",
        target: "social-post/queued-post",
        status: "processing",
      },
    ]);
    expect(snapshot.failures).toEqual([
      {
        entityId: "failed-post",
        entityType: "social-post",
        title: "Failed post",
        error: "Provider rejected sender",
        retryCount: 1,
      },
    ]);
  });

  it("says why an entry may not go out to everyone", () => {
    expect(publicationRefusal({ visibility: "public" })).toBeUndefined();
    expect(publicationRefusal({ visibility: "shared" })).toContain(
      "Only public entries can be published",
    );
    expect(
      publicationRefusal({
        visibility: "public",
        fromBrains: ["third.example"],
      }),
    ).toContain("third.example shared with this brain only");
  });

  it("lists failures with the same title by id", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    registerType(context, "social-post");
    // Newest first is c, b, a: the store's order must not decide the tie.
    for (const [id, updated] of [
      ["failed-c", "2026-07-03T00:00:00.000Z"],
      ["failed-a", "2026-07-01T00:00:00.000Z"],
      ["failed-b", "2026-07-02T00:00:00.000Z"],
    ] as const) {
      await addEntity(context, {
        entityType: "social-post",
        id,
        status: "failed",
        title: "Same title",
        updated,
      });
    }
    const providers = ProviderRegistry.createFresh();
    providers.register("social-post", {
      name: "linkedin",
      publish: async () => ({ id: "remote-post" }),
    });

    const snapshot = await getPublicationPipelineSnapshot(
      context,
      providers,
      QueueManager.createFresh(),
      RetryTracker.createFresh(),
    );

    expect(snapshot.failures.map((failure) => failure.entityId)).toEqual([
      "failed-a",
      "failed-b",
      "failed-c",
    ]);
  });

  it("keeps each destination contiguous in its executable order", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    registerType(context, "newsletter");
    registerType(context, "post");
    for (const input of [
      { entityType: "post", id: "post-one", title: "Post one" },
      { entityType: "post", id: "post-two", title: "Post two" },
      {
        entityType: "newsletter",
        id: "newsletter-one",
        title: "Newsletter one",
      },
    ]) {
      await addEntity(context, { ...input, status: "queued" });
    }

    const providers = ProviderRegistry.createFresh();
    providers.register("post", {
      name: "website",
      publish: async () => ({ id: "remote-post" }),
    });
    providers.register("newsletter", {
      name: "buttondown",
      publish: async () => ({ id: "remote-newsletter" }),
    });
    const queue = QueueManager.createFresh();
    queue.replace([
      {
        entityType: "post",
        entityId: "post-one",
        position: 1,
        queuedAt: "2026-07-14T08:00:00.000Z",
        authContext: {},
      },
      {
        entityType: "newsletter",
        entityId: "newsletter-one",
        position: 1,
        queuedAt: "2026-07-14T08:01:00.000Z",
        authContext: {},
      },
      {
        entityType: "post",
        entityId: "post-two",
        position: 2,
        queuedAt: "2026-07-14T08:02:00.000Z",
        authContext: {},
      },
    ]);

    const snapshot = await getPublicationPipelineSnapshot(
      context,
      providers,
      queue,
      RetryTracker.createFresh(),
    );

    expect(
      snapshot.queue.map((item) =>
        [item.entityType, item.entityId, item.position].join(":"),
      ),
    ).toEqual([
      "newsletter:newsletter-one:1",
      "post:post-one:1",
      "post:post-two:2",
    ]);
  });

  it("renumbers scoped queue positions so hidden entries leave no gap", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    registerType(context, "social-post");
    await addEntity(context, {
      entityType: "social-post",
      id: "restricted-first",
      status: "queued",
      title: "Restricted first",
      visibility: "restricted",
    });
    await addEntity(context, {
      entityType: "social-post",
      id: "shared-second",
      status: "queued",
      title: "Shared second",
      visibility: "shared",
    });

    const providers = ProviderRegistry.createFresh();
    providers.register("social-post", {
      name: "linkedin",
      publish: async () => ({ id: "remote-post" }),
    });
    const queue = QueueManager.createFresh();
    await queue.add("social-post", "restricted-first");
    await queue.add("social-post", "shared-second");

    const snapshot = await getPublicationPipelineSnapshot(
      context,
      providers,
      queue,
      RetryTracker.createFresh(),
      { visibilityScope: "shared" },
    );

    // A gap (position 2 with no position 1) would reveal that a hidden
    // restricted publication is queued ahead of the caller's.
    expect(
      snapshot.queue.map((item) => [item.entityId, item.position].join(":")),
    ).toEqual(["shared-second:1"]);
  });

  it("keeps orphaned generation jobs visible at full restricted scope", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    registerType(context, "social-post");

    const providers = ProviderRegistry.createFresh();
    providers.register("social-post", {
      name: "linkedin",
      publish: async () => ({ id: "remote-post" }),
    });
    type ActiveJobs = Awaited<
      ReturnType<ServicePluginContext["jobs"]["getActiveJobs"]>
    >;
    // The job's source entity does not exist (deleted mid-generation).
    context.jobs.getActiveJobs = async (): Promise<ActiveJobs> => [
      {
        id: "job-orphan",
        type: "image:image-render-source",
        data: JSON.stringify({
          sourceEntityType: "social-post",
          sourceEntityId: "deleted-post",
          attachmentType: "og-image",
        }),
        status: "processing",
        source: "content-pipeline",
        priority: 0,
        retryCount: 0,
        maxRetries: 3,
        lastError: null,
        lastErrorPublic: null,
        createdAt: 0,
        scheduledFor: 0,
        startedAt: null,
        completedAt: null,
        attemptId: "attempt-orphan",
        workerSlotId: "worker-a",
        workerSessionId: "session-a",
        leaseExpiresAt: 30_000,
        attemptHeartbeatAt: 0,
        runtimeUpdatedAt: 0,
        progress: null,
        metadata: {
          operationType: "content_operations",
          rootJobId: "job-orphan",
        },
      },
    ];

    const adminSnapshot = await getPublicationPipelineSnapshot(
      context,
      providers,
      QueueManager.createFresh(),
      RetryTracker.createFresh(),
      { visibilityScope: "restricted" },
    );
    // Restricted scope reads everything — still-running work must not vanish
    // from the operator view just because its source entity is gone.
    expect(adminSnapshot.generating.map((job) => job.id)).toEqual([
      "job-orphan",
    ]);
    expect(adminSnapshot.summary.generating).toBe(1);

    const trustedSnapshot = await getPublicationPipelineSnapshot(
      context,
      providers,
      QueueManager.createFresh(),
      RetryTracker.createFresh(),
      { visibilityScope: "shared" },
    );
    // Narrower scopes fail closed: unverifiable sources stay hidden.
    expect(trustedSnapshot.generating).toEqual([]);
  });

  it("returns an idle snapshot when no publish provider is registered", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    registerType(context, "workflow-card");
    await addEntity(context, {
      entityType: "workflow-card",
      id: "draft",
      status: "draft",
      title: "Not publication content",
    });

    const snapshot = await getPublicationPipelineSnapshot(
      context,
      ProviderRegistry.createFresh(),
      QueueManager.createFresh(),
      RetryTracker.createFresh(),
    );

    expect(snapshot).toEqual({
      summary: {
        draft: 0,
        queued: 0,
        generating: 0,
        failed: 0,
        unconfirmed: 0,
        published: 0,
        needsOperator: 0,
      },
      drafts: [],
      queue: [],
      generating: [],
      failures: [],
      unconfirmed: [],
      published: [],
      publishableEntityTypes: [],
      typeLabels: {},
    });
  });
});

// The board lists the drafts waiting to go out and what went out, not only
// how many there are.
describe("the board's drafts and publications", () => {
  it("lists drafts with what they need, and publications with where they went", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    context.entities.register(
      "post",
      baseEntitySchema,
      new FixtureAdapter("post"),
      {
        publish: {
          publishStatuses: ["queued", "published"],
          requiredFields: ["excerpt"],
        },
      },
    );
    await addEntity(context, {
      entityType: "post",
      id: "older-draft",
      status: "draft",
      title: "Older draft",
      updated: "2026-11-01T00:00:00.000Z",
    });
    await addEntity(context, {
      entityType: "post",
      id: "newer-draft",
      status: "draft",
      title: "Newer draft",
      updated: "2026-11-20T00:00:00.000Z",
    });
    await addEntity(context, {
      entityType: "post",
      id: "out",
      status: "published",
      title: "Out",
    });
    const providers = ProviderRegistry.createFresh();
    providers.register("post", {
      name: "site",
      publish: async () => ({ id: "out" }),
    });

    const snapshot = await getPublicationPipelineSnapshot(
      context,
      providers,
      QueueManager.createFresh(),
      RetryTracker.createFresh(),
    );

    expect(snapshot.drafts).toEqual([
      {
        entityId: "newer-draft",
        entityType: "post",
        title: "Newer draft",
        updated: "2026-11-20T00:00:00.000Z",
        missing: ["excerpt"],
        destination: "site",
      },
      {
        entityId: "older-draft",
        entityType: "post",
        title: "Older draft",
        updated: "2026-11-01T00:00:00.000Z",
        missing: ["excerpt"],
        destination: "site",
      },
    ]);
    expect(snapshot.published).toEqual([
      {
        entityId: "out",
        entityType: "post",
        title: "Out",
        destination: "site",
      },
    ]);
  });
});
