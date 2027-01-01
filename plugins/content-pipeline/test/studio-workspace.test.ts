import { toSdkError } from "@brains/contracts";
import { describe, expect, it } from "bun:test";
import {
  baseEntitySchema,
  createMockShell,
  createServicePluginContext,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import {
  BaseEntityAdapter,
  type BaseEntity,
  type StudioWorkspaceActor,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { ProviderRegistry } from "../src/provider-registry";
import { QueueManager } from "../src/queue-manager";
import { RetryTracker } from "../src/retry-tracker";
import { PublicationQueueService } from "../src/publication-queue-service";
import { PublishExecutor } from "../src/publish-executor";
import { registerStudioWorkspace } from "../src/lib/studio-workspace";
import { pipelineRuntime } from "./pipeline-runtime";

async function expectStaleReview(
  result: Promise<unknown> | undefined,
): Promise<void> {
  const refusal = await result?.catch((error: unknown) =>
    toSdkError(error).toJSON(),
  );
  expect(refusal).toEqual({
    code: "conflict",
    message:
      "This entry changed elsewhere. Reopen it and review the latest version before publishing.",
  });
}

const fixtureFrontmatterSchema = z.object({});

class FixtureAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "social-post",
      purpose: "Studio workspace fixture",
      schema: baseEntitySchema,
      frontmatterSchema: fixtureFrontmatterSchema,
    });
  }

  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { entityType: this.entityType, content: markdown };
  }
}

const trustedActor: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "editor",
  actor: { kind: "user", userId: "editor" },
  userPermissionLevel: "trusted",
  visibilityScope: "shared",
  isAnchor: false,
};

const adminActor: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "operator",
  actor: { kind: "user", userId: "operator" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

const preparedConfirmationSchema = z.object({
  kind: z.literal("prepared-confirmation"),
  token: z.string().uuid(),
  summary: z.string(),
  expiresAt: z.string().datetime(),
});
const successResultSchema = z.object({ success: z.literal(true) });

describe("content-pipeline Studio workspace registration", () => {
  it("offers a new draft and keeps all five empty stages in a disclosure", async () => {
    const shell = createMockShell();
    const permissions = shell.getPermissionService();
    const check = permissions.assertEntityActionAllowed.bind(permissions);
    permissions.assertEntityActionAllowed = (type, action, level): void => {
      if (level === "trusted" && action === "create")
        throw Error("Review only");
      check(type, action, level);
    };
    shell.getPermissionService = (): typeof permissions => permissions;
    const context = createServicePluginContext(shell, "content-pipeline");
    context.entities.register(
      "social-post",
      baseEntitySchema,
      new FixtureAdapter(),
    );
    const providers = ProviderRegistry.createFresh();
    providers.register("social-post", {
      name: "linkedin",
      publish: async () => ({ id: "remote" }),
    });
    const queue = QueueManager.createFresh();
    const studio = recordStudioWorkspaces(shell, {
      host: () => "/studio/workspaces/publishing",
    });
    await registerStudioWorkspace(
      (await pipelineRuntime(shell)).studio,
      context,
      {
        providerRegistry: providers,
        queueManager: queue,
        publicationQueueService: new PublicationQueueService(context, queue),
        retryTracker: RetryTracker.createFresh(),
        publishExecutor: new PublishExecutor({
          context,
          providerRegistry: providers,
        }),
      },
    );
    const registration = studio.registered.at(-1);
    if (!registration) throw Error("Workspace was not registered");
    const result = JSON.stringify(await registration.dataProvider(adminActor));
    expect(result).toContain("Nothing is in flight");
    expect(result).toContain(
      '"target":"create-entry","entityType":"social-post"',
    );
    expect(result).toContain('"presentation":"disclosure"');
    expect(result).toContain('"id":"publishing-board"');
    for (const empty of [
      "No drafts.",
      "Nothing is queued.",
      "Nothing is scheduled.",
      "Nothing published yet.",
      "Nothing failed.",
    ])
      expect(result).toContain(empty);
    expect(result).not.toContain("0 published");
    expect(result).not.toContain('"id":"publishing-summary"');
    const review = JSON.stringify(
      await registration.dataProvider(trustedActor),
    );
    expect(review).toContain("View board");
    expect(review).toContain('"query":{"view":"calendar"}');
    expect(review).not.toContain("create-entry");
    expect(review).not.toContain("Start a draft");
    const calendar = await registration.dataProvider(trustedActor, {
      view: "calendar",
    });
    expect(JSON.stringify(calendar)).toContain('"id":"publishing-calendar"');
  });
  it("keeps a draft on Drafts until it has what its type needs", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    context.entities.register(
      "social-post",
      baseEntitySchema,
      new FixtureAdapter(),
      {
        publish: {
          publishStatuses: ["queued", "published"],
          requiredFields: ["excerpt"],
        },
      },
    );
    await context.entityService.createEntity({
      entity: {
        id: "unready",
        entityType: "social-post",
        content: "Unready",
        visibility: "public",
        metadata: { status: "draft", title: "Unready" },
      },
    });
    const providers = ProviderRegistry.createFresh();
    providers.register("social-post", {
      name: "linkedin",
      publish: async () => ({ id: "remote" }),
    });
    const queue = QueueManager.createFresh();
    const studio = recordStudioWorkspaces(shell, {
      host: () => "/studio/workspaces/publishing",
    });
    await registerStudioWorkspace(
      (await pipelineRuntime(shell)).studio,
      context,
      {
        providerRegistry: providers,
        queueManager: queue,
        publicationQueueService: new PublicationQueueService(context, queue),
        retryTracker: RetryTracker.createFresh(),
        publishExecutor: new PublishExecutor({
          context,
          providerRegistry: providers,
        }),
      },
    );
    const registration = studio.registered.at(-1);
    if (!registration) throw Error("Workspace was not registered");
    const workspace = await registration.dataProvider(adminActor);
    expect(JSON.stringify(workspace)).not.toContain('"actionId":"queue"');
    expect(JSON.stringify(workspace)).not.toContain('"actionId":"schedule"');
    expect(workspace).toMatchObject({
      view: {
        blocks: [
          {
            id: "publishing-board",
            cells: [
              {
                id: "drafts",
                items: [
                  {
                    title: "Unready",
                    description: "Needs excerpt",
                  },
                ],
              },
              { id: "queued" },
              { id: "scheduled" },
              { id: "published" },
              { id: "failed" },
            ],
          },
        ],
      },
    });
  });

  it("registers the workspace for the agent, with no Studio link, when the Studio is absent", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    const { registered } = recordStudioWorkspaces(shell, { host: false });

    const queueManager = QueueManager.createFresh();
    const providerRegistry = ProviderRegistry.createFresh();
    const href = await registerStudioWorkspace(
      (await pipelineRuntime(shell)).studio,
      context,
      {
        providerRegistry,
        queueManager,
        publicationQueueService: new PublicationQueueService(
          context,
          queueManager,
        ),
        retryTracker: RetryTracker.createFresh(),
        publishExecutor: new PublishExecutor({ context, providerRegistry }),
      },
    );

    expect(href).toBeUndefined();
    expect(registered.map(({ id }) => id)).toEqual([
      "content-pipeline:publishing",
    ]);
  });

  it("registers the declarative Publishing workspace backed by the canonical snapshot", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    context.entities.register(
      "social-post",
      baseEntitySchema,
      new FixtureAdapter(),
    );
    await context.entityService.createEntity({
      entity: {
        id: "queued-post",
        entityType: "social-post",
        content: "Queued post",
        metadata: { status: "queued", title: "Queued post" },
        visibility: "public",
      },
    });

    const providers = ProviderRegistry.createFresh();
    providers.register("social-post", {
      name: "linkedin",
      publish: async () => ({ id: "remote-post" }),
    });
    const queue = QueueManager.createFresh();
    await queue.add("social-post", "queued-post");
    await context.entityService.createEntity({
      entity: {
        id: "failed-post",
        entityType: "social-post",
        content: "Failed post",
        visibility: "public",
        metadata: {
          status: "failed",
          title: "Failed post",
          error: "Provider refused delivery.\nRequest: delivery-123",
        },
      },
    });
    const studio = recordStudioWorkspaces(shell, {
      host: () => "/studio/workspaces/publishing",
    });

    const href = await registerStudioWorkspace(
      (await pipelineRuntime(shell)).studio,
      context,
      {
        providerRegistry: providers,
        queueManager: queue,
        publicationQueueService: new PublicationQueueService(context, queue),
        retryTracker: RetryTracker.createFresh(),
        publishExecutor: new PublishExecutor({
          context,
          providerRegistry: providers,
        }),
      },
    );
    const registration = studio.registered.at(-1);

    expect(href).toBe("/studio/workspaces/publishing");
    expect(registration).toMatchObject({
      id: "content-pipeline:publishing",
      pluginId: "content-pipeline",
      label: "Queue",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 40,
    });
    if (!registration) throw new Error("Workspace was not registered");
    // Studio draws these types' way out from the lifecycle declared here.
    expect(
      registration.lifecycle?.steps.map((step) => [
        step.action,
        step.to,
        step.confirms ?? false,
      ]),
    ).toEqual([
      ["queue", "queued", false],
      ["remove", "draft", false],
      ["retry", "queued", false],
      // Publishing asks first, as its action does.
      ["publish", "published", true],
      ["send-again", "published", true],
    ]);
    // Entity types resolve against the caller so descriptors never disclose
    // types the actor cannot act on.
    expect(
      typeof registration.entityTypes === "function"
        ? await registration.entityTypes(adminActor)
        : registration.entityTypes,
    ).toEqual(["social-post"]);
    expect(await registration.accessHandler(adminActor)).toBe(true);
    const workspace = await registration.dataProvider(adminActor);
    expect(workspace).toMatchObject({
      view: { title: "Queue" },
    });
    expect(JSON.stringify(workspace)).toContain('"title":"Queued post"');
    expect(JSON.stringify(workspace)).toContain('"entityType":"social-post"');
    expect(workspace).toMatchObject({
      view: {
        status: { label: "1 failed · 0 published", tone: "error" },
        blocks: [
          {
            type: "matrix",
            id: "publishing-board",
            cells: [
              {
                id: "failed",
                tone: "error",
                items: [
                  {
                    title: "Failed post",
                    description:
                      "Provider refused delivery.\nRequest: delivery-123",
                    metadata: ["Social post", "Retries: 0"],
                    actions: [
                      {
                        actionId: "retry",
                        dropTarget: "queued",
                        input: {
                          entityType: "social-post",
                          entityId: "failed-post",
                        },
                      },
                    ],
                  },
                ],
              },
              { id: "drafts", items: [] },
              {
                id: "queued",
                items: [
                  {
                    title: "Queued post",
                    metadata: ["Social post", "linkedin", "Position 1"],
                    actionsLabel: "Queue options",
                    actions: [
                      { label: "Move up", disabled: true },
                      { label: "Move down", disabled: true },
                      { actionId: "schedule", label: "Schedule…" },
                      {
                        actionId: "remove",
                        label: "Back to drafts",
                        dropTarget: "drafts",
                      },
                    ],
                  },
                ],
              },
              { id: "scheduled", items: [] },
              { id: "published", items: [] },
            ],
          },
        ],
      },
    });
  });

  it("owns validated queue, reorder, remove, and retry actions", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    context.entities.register(
      "social-post",
      baseEntitySchema,
      new FixtureAdapter(),
    );
    const fixtureEntities: Array<readonly [string, "draft" | "failed"]> = [
      ["timed", "draft"],
      ["first", "draft"],
      ["second", "draft"],
      ["failed", "failed"],
      ["failed-for-queue", "failed"],
    ];
    for (const [id, status] of fixtureEntities) {
      await context.entityService.createEntity({
        entity: {
          id,
          entityType: "social-post",
          content: id,
          visibility: "public",
          metadata: { status, title: id },
        },
      });
    }

    const providers = ProviderRegistry.createFresh();
    providers.register("social-post", {
      name: "linkedin",
      publish: async () => ({ id: "remote-post" }),
    });
    const queue = QueueManager.createFresh();
    const queueService = new PublicationQueueService(context, queue);
    const studio = recordStudioWorkspaces(shell, {
      host: () => "/studio/workspaces/publishing",
    });
    await registerStudioWorkspace(
      (await pipelineRuntime(shell)).studio,
      context,
      {
        providerRegistry: providers,
        queueManager: queue,
        publicationQueueService: queueService,
        retryTracker: RetryTracker.createFresh(),
        publishExecutor: new PublishExecutor({
          context,
          providerRegistry: providers,
        }),
      },
    );
    const registration = studio.registered.at(-1);
    const act = registration?.actionHandler;
    expect(act).toBeFunction();
    const actor = adminActor;

    for (const [actionId, entityId] of [
      ["queue", "first"],
      ["retry", "failed"],
    ] as const) {
      await expectStaleReview(
        act?.(
          {
            actionId,
            input: {
              entityType: "social-post",
              entityId,
              expectedContentHash: "old",
            },
          },
          actor,
        ),
      );
    }
    expect(await queue.list("social-post")).toEqual([]);

    await act?.(
      {
        actionId: "schedule",
        input: {
          entityType: "social-post",
          entityId: "timed",
          at: "2999-01-01T09:00:00.000Z",
        },
      },
      actor,
    );
    await act?.(
      {
        actionId: "queue",
        input: { entityType: "social-post", entityId: "first" },
      },
      actor,
    );
    await act?.(
      {
        actionId: "queue",
        input: { entityType: "social-post", entityId: "second" },
      },
      actor,
    );
    await act?.(
      {
        actionId: "reorder",
        input: {
          entityType: "social-post",
          entityId: "second",
          position: 1,
        },
      },
      actor,
    );
    expect(
      (await queue.list("social-post")).map((item) => item.entityId),
    ).toEqual(["timed", "second", "first"]);
    const mixed = JSON.stringify(await registration?.dataProvider(actor));
    expect(mixed).toContain("Position 1");
    expect(mixed).not.toContain("Position 3");
    await act?.(
      {
        actionId: "remove",
        input: { entityType: "social-post", entityId: "timed" },
      },
      actor,
    );

    await act?.(
      {
        actionId: "remove",
        input: { entityType: "social-post", entityId: "first" },
      },
      actor,
    );
    expect(
      (
        await context.entityService.getEntity({
          entityType: "social-post",
          id: "first",
        })
      )?.metadata["status"],
    ).toBe("draft");

    let invalidTransitionError: unknown;
    try {
      await act?.(
        {
          actionId: "queue",
          input: {
            entityType: "social-post",
            entityId: "failed-for-queue",
          },
        },
        actor,
      );
    } catch (error) {
      invalidTransitionError = error;
    }
    if (!(invalidTransitionError instanceof Error)) {
      throw new Error("Expected invalid transition to fail");
    }
    expect(invalidTransitionError.message).toContain(
      'lifecycle step "queue" was requested from state "failed"',
    );

    await act?.(
      {
        actionId: "retry",
        input: { entityType: "social-post", entityId: "failed" },
      },
      actor,
    );
    expect(
      (
        await context.entityService.getEntity({
          entityType: "social-post",
          id: "failed",
        })
      )?.metadata["status"],
    ).toBe("queued");
    expect(await queueService.listStored("social-post")).toHaveLength(2);

    let invalidActionError: unknown;
    try {
      await act?.({ actionId: "launch", input: {} }, actor);
    } catch (error) {
      invalidActionError = error;
    }
    if (!(invalidActionError instanceof Error)) {
      throw new Error("Expected invalid action to fail");
    }
    expect(invalidActionError.message).toContain(
      'does not declare action "launch"',
    );
  });

  it("scopes Trusted workspace data and separates arrange from publish", async () => {
    const shell = createMockShell();
    const permissionService = shell.getPermissionService();
    const originalAssert =
      permissionService.assertEntityActionAllowed.bind(permissionService);
    permissionService.assertEntityActionAllowed = (
      entityType,
      action,
      userPermissionLevel,
    ): void => {
      if (entityType === "social-post" && userPermissionLevel === "trusted") {
        if (action === "update") return;
        if (action === "publish") {
          throw new Error("publish social-post requires admin permission");
        }
      }
      originalAssert(entityType, action, userPermissionLevel);
    };
    shell.getPermissionService = (): typeof permissionService =>
      permissionService;
    const context = createServicePluginContext(shell, "content-pipeline");
    context.entities.register(
      "social-post",
      baseEntitySchema,
      new FixtureAdapter(),
    );
    const scopedEntities: Array<{
      id: string;
      visibility: "shared" | "restricted";
      status: "draft" | "queued";
    }> = [
      {
        id: "shared-queued",
        visibility: "shared",
        status: "queued",
      },
      {
        id: "restricted-queued",
        visibility: "restricted",
        status: "queued",
      },
      { id: "shared-draft", visibility: "shared", status: "draft" },
    ];
    for (const entity of scopedEntities) {
      await context.entityService.createEntity({
        entity: {
          id: entity.id,
          entityType: "social-post",
          content: entity.id,
          visibility: entity.visibility,
          metadata: { status: entity.status, title: entity.id },
        },
      });
    }

    const providers = ProviderRegistry.createFresh();
    providers.register("social-post", {
      name: "linkedin",
      publish: async () => ({ id: "remote-post" }),
    });
    const queue = QueueManager.createFresh();
    await queue.add("social-post", "restricted-queued");
    await queue.add("social-post", "shared-queued");
    const studio = recordStudioWorkspaces(shell, {
      host: () => "/studio/workspaces/publishing",
    });
    await registerStudioWorkspace(
      (await pipelineRuntime(shell)).studio,
      context,
      {
        providerRegistry: providers,
        queueManager: queue,
        publicationQueueService: new PublicationQueueService(context, queue),
        retryTracker: RetryTracker.createFresh(),
        publishExecutor: new PublishExecutor({
          context,
          providerRegistry: providers,
        }),
      },
    );
    const registration = studio.registered.at(-1);
    if (!registration?.actionHandler) {
      throw new Error("Workspace was not registered");
    }

    expect(
      await Promise.resolve(registration.accessHandler(trustedActor)),
    ).toBe(true);
    const trustedWorkspace = await registration.dataProvider(trustedActor);
    expect(trustedWorkspace).toMatchObject({
      view: { title: "Queue" },
    });
    const trustedSerialized = JSON.stringify(trustedWorkspace);
    expect(trustedSerialized).toContain("shared-queued");
    expect(trustedSerialized).not.toContain("restricted-queued");
    expect(trustedSerialized).toContain(
      "Shared. Only public entries can be published.",
    );
    expect(trustedSerialized).not.toContain("Schedule or queue");
    for (const actionId of ["queue", "schedule"]) {
      const failure = await registration
        .actionHandler(
          {
            actionId,
            input: {
              entityType: "social-post",
              entityId: "shared-draft",
              ...(actionId === "schedule"
                ? { at: "2999-01-01T09:00:00.000Z" }
                : {}),
            },
          },
          adminActor,
        )
        .then(
          () => null,
          (error: unknown) => toSdkError(error).toJSON(),
        );
      expect(failure).toMatchObject({
        code: "conflict",
        message: expect.stringContaining("Review visibility"),
      });
    }
    expect(
      await registration.actionHandler(
        {
          actionId: "reorder",
          input: {
            entityType: "social-post",
            entityId: "shared-queued",
            position: 1,
          },
        },
        trustedActor,
      ),
    ).toEqual({ success: true });
    // View position 1 is the caller's own (and only) slot — the hidden
    // restricted entry must keep absolute priority.
    expect(
      (await queue.list("social-post")).map((entry) => entry.entityId),
    ).toEqual(["restricted-queued", "shared-queued"]);
    await expect(
      registration.actionHandler(
        {
          actionId: "queue",
          input: {
            entityType: "social-post",
            entityId: "shared-draft",
          },
        },
        trustedActor,
      ),
    ).rejects.toThrow('action "queue" failed');
  });

  it("reuses confirmed publishing with content-hash protection", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    context.entities.register(
      "social-post",
      baseEntitySchema,
      new FixtureAdapter(),
    );
    await context.entityService.createEntity({
      entity: {
        id: "draft-post",
        entityType: "social-post",
        content: "Original content",
        visibility: "public",
        metadata: { status: "draft", title: "Draft post" },
      },
    });

    let publishCalls = 0;
    const providers = ProviderRegistry.createFresh();
    providers.register("social-post", {
      name: "linkedin",
      publish: async () => {
        publishCalls += 1;
        return { id: "remote-post" };
      },
    });
    const queue = QueueManager.createFresh();
    const queueService = new PublicationQueueService(context, queue);
    const studio = recordStudioWorkspaces(shell, {
      host: () => "/studio/workspaces/publishing",
    });
    await registerStudioWorkspace(
      (await pipelineRuntime(shell)).studio,
      context,
      {
        providerRegistry: providers,
        queueManager: queue,
        publicationQueueService: queueService,
        retryTracker: RetryTracker.createFresh(),
        publishExecutor: new PublishExecutor({
          context,
          providerRegistry: providers,
        }),
      },
    );
    const registration = studio.registered.at(-1);
    const actor = adminActor;
    const publishInput = {
      entityType: "social-post",
      entityId: "draft-post",
    };
    const first = preparedConfirmationSchema.parse(
      await registration?.actionHandler?.(
        { actionId: "publish", input: publishInput, mode: "prepare" },
        actor,
      ),
    );
    expect(first.summary).toContain("Draft post");
    expect(first.summary).toContain("publicly via linkedin");

    const entity = await context.entityService.getEntity({
      entityType: "social-post",
      id: "draft-post",
    });
    if (!entity) throw new Error("Expected entity");
    await context.entityService.updateEntity({
      entity: { ...entity, content: "Changed after confirmation" },
    });
    await expect(
      registration?.actionHandler?.(
        {
          actionId: "publish",
          input: publishInput,
          confirmationToken: first.token,
        },
        actor,
      ),
    ).rejects.toThrow("invalid or stale");
    expect(publishCalls).toBe(0);

    // A fresh token must not authorize content that the editor never showed.
    await expectStaleReview(
      registration?.actionHandler?.(
        {
          actionId: "publish",
          input: { ...publishInput, expectedContentHash: entity.contentHash },
          mode: "prepare",
        },
        actor,
      ),
    );
    expect(publishCalls).toBe(0);
    const latest = await context.entityService.getEntity({
      entityType: "social-post",
      id: "draft-post",
    });
    if (!latest) throw new Error("Expected updated draft");
    const reviewed = {
      ...publishInput,
      expectedContentHash: latest.contentHash,
    };
    const fresh = preparedConfirmationSchema.parse(
      await registration?.actionHandler?.(
        { actionId: "publish", input: reviewed, mode: "prepare" },
        actor,
      ),
    );
    const published = successResultSchema.parse(
      await registration?.actionHandler?.(
        {
          actionId: "publish",
          input: reviewed,
          confirmationToken: fresh.token,
        },
        actor,
      ),
    );
    expect(published.success).toBe(true);
    expect(publishCalls).toBe(1);
    await expect(
      registration?.actionHandler?.(
        {
          actionId: "publish",
          input: publishInput,
          // Once published, publishing again is not a step its lifecycle offers.
          confirmationToken: fresh.token,
        },
        actor,
      ),
    ).rejects.toThrow(
      'lifecycle step "publish" was requested from state "published"',
    );
    expect(publishCalls).toBe(1);
    expect(
      (
        await context.entityService.getEntity({
          entityType: "social-post",
          id: "draft-post",
        })
      )?.metadata["status"],
    ).toBe("published");

    // Why a publish cannot be prepared reaches the operator by code.
    const refusal = async (input: object): Promise<unknown> =>
      Promise.resolve(
        registration?.actionHandler?.(
          { actionId: "publish", input, mode: "prepare" },
          actor,
        ),
      ).then(
        () => {
          throw new Error("Expected the publish to be refused");
        },
        (error: unknown) => toSdkError(error).toJSON(),
      );
    expect(await refusal(publishInput)).toEqual({
      code: "conflict",
      message: "Publish now isn't possible while it's published",
    });
    expect(
      await refusal({ entityType: "social-post", entityId: "missing-post" }),
    ).toEqual({
      code: "not_found",
      message: "This entry no longer exists",
    });
  });
});

describe("publishing at a chosen time", () => {
  it("schedules a draft, shows it under Scheduled, and lets it publish in turn again", async () => {
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "content-pipeline");
    context.entities.register(
      "social-post",
      baseEntitySchema,
      new FixtureAdapter(),
    );
    await context.entityService.createEntity({
      entity: {
        id: "first",
        entityType: "social-post",
        content: "first",
        visibility: "public",
        metadata: { status: "draft", title: "First post" },
      },
    });
    const providers = ProviderRegistry.createFresh();
    providers.register("social-post", {
      name: "linkedin",
      publish: async () => ({ id: "remote-post" }),
    });
    const queue = QueueManager.createFresh();
    const studio = recordStudioWorkspaces(shell, {
      host: () => "/studio/workspaces/publishing",
    });
    await registerStudioWorkspace(
      (await pipelineRuntime(shell)).studio,
      context,
      {
        providerRegistry: providers,
        queueManager: queue,
        publicationQueueService: new PublicationQueueService(context, queue),
        retryTracker: RetryTracker.createFresh(),
        publishExecutor: new PublishExecutor({
          context,
          providerRegistry: providers,
        }),
      },
    );
    const registration = studio.registered.at(-1);
    const act = registration?.actionHandler;
    const target = { entityType: "social-post", entityId: "first" };

    const drafts = JSON.stringify(await registration?.dataProvider(adminActor));
    expect(drafts).toContain('"actionsLabel":"Schedule or queue"');
    expect(drafts).toContain('"actionId":"schedule"');
    expect(drafts).toContain('"label":"Queue for next run"');
    expect(await queue.list("social-post")).toEqual([]);

    // A time already gone is refused, in words the operator reads.
    const refused = await Promise.resolve(
      act?.(
        {
          actionId: "schedule",
          input: { ...target, at: "2000-01-01T00:00:00.000Z" },
        },
        adminActor,
      ),
    ).then(
      () => null,
      (error: unknown) => toSdkError(error).toJSON(),
    );
    expect(refused).toEqual({
      code: "invalid_input",
      message: "Pick a time still to come",
    });

    await act?.(
      {
        actionId: "schedule",
        input: { ...target, at: "2999-01-01T09:00:00.000Z" },
      },
      adminActor,
    );
    expect((await queue.list("social-post"))[0]?.publishAt).toBe(
      "2999-01-01T09:00:00.000Z",
    );
    const board = JSON.stringify(await registration?.dataProvider(adminActor));
    expect(board).toContain('"id":"scheduled","label":"Scheduled"');
    expect(board).toContain('"2999-01-01T09:00:00.000Z"');
    expect(board).not.toContain("Publishes 2999");
    expect(board).toContain('"control":"datetime"');

    // The calendar reads what is scheduled and what went out, in time order.
    const view = z
      .object({
        view: z.object({
          viewQuery: z.unknown(),
          blocks: z.array(
            z.looseObject({
              id: z.string().optional(),
              items: z.array(z.object({ title: z.string() })).optional(),
            }),
          ),
        }),
      })
      .parse(
        await registration?.dataProvider(adminActor, { view: "calendar" }),
      );
    expect(view.view.viewQuery).toMatchObject({ value: "calendar" });
    const calendar = view.view.blocks.find(
      (block) => block.id === "publishing-calendar",
    );
    expect(calendar?.items?.map((item) => item.title)).toEqual(["First post"]);
    expect(
      JSON.stringify(
        await registration?.dataProvider(adminActor, { view: "calendar" }),
      ),
    ).toContain('"label":"Scheduled","tone":"neutral"');

    await act?.({ actionId: "unschedule", input: target }, adminActor);
    expect((await queue.list("social-post"))[0]).not.toHaveProperty(
      "publishAt",
    );
  });
});
