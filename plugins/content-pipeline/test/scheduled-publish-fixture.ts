import {
  baseEntitySchema,
  createMockShell,
  createServicePluginContext,
  createTestEntityAdapter,
} from "@brains/plugins/test";
import type { BaseEntity } from "@brains/plugins";
import type { PublishProvider } from "@brains/contracts";
import { TestSchedulerBackend } from "@brains/scheduler/test";
import { createMockLogger } from "@brains/test-utils";
import { subscribeToMessages } from "../src/lib/message-handlers";
import { ProviderRegistry } from "../src/provider-registry";
import { PublicationQueueService } from "../src/publication-queue-service";
import { PublishAssetPreflight } from "../src/publish-asset-preflight";
import { PublishAssetRegistry } from "../src/publish-assets";
import { PublishExecutor } from "../src/publish-executor";
import { QueueManager } from "../src/queue-manager";
import { RetryTracker } from "../src/retry-tracker";
import { ContentScheduler } from "../src/scheduler";
import { pipelineRuntime } from "./pipeline-runtime";

type Shell = ReturnType<typeof createMockShell>;
type Context = ReturnType<typeof createServicePluginContext>;

export const POST_TYPE = "social-post";

/** One running brain's pipeline: what a boot builds over the stored records. */
export interface ScheduledPublishPipeline {
  readonly shell: Shell;
  readonly context: Context;
  readonly backend: TestSchedulerBackend;
  readonly queueManager: QueueManager;
  readonly queue: PublicationQueueService;
  readonly providerRegistry: ProviderRegistry;
  readonly executor: PublishExecutor;
  readonly scheduler: ContentScheduler;
  /** What the brain does to its queue when it becomes ready. */
  boot(): Promise<void>;
  post(id: string): Promise<BaseEntity>;
  /** Write a status as an edit from outside the pipeline does. */
  setStatus(id: string, status: string): Promise<void>;
  /** Write with no event heard, as when the brain is down for an edit. */
  unheard(write: () => Promise<void>): Promise<void>;
  /** Who waits in the queue, once it has heard every change so far. */
  waiting(): Promise<string[]>;
}

/** The pipeline as the package wires it, on a scheduler the test ticks. */
export async function scheduledPublishPipeline(
  provider: PublishProvider,
): Promise<ScheduledPublishPipeline> {
  const shell = createMockShell();
  const context = createServicePluginContext(shell, "content-pipeline");
  context.entities.register(
    POST_TYPE,
    baseEntitySchema,
    createTestEntityAdapter(POST_TYPE),
  );
  const runtime = await pipelineRuntime(shell);
  const logger = createMockLogger();
  const queueManager = QueueManager.createFresh();
  const queue = new PublicationQueueService(context, queueManager);
  const providerRegistry = ProviderRegistry.createFresh();
  providerRegistry.register(POST_TYPE, provider);
  const retryTracker = RetryTracker.createFresh();
  const publishAssetRegistry = PublishAssetRegistry.createFresh();
  const executor = new PublishExecutor({ context, providerRegistry });
  subscribeToMessages(runtime, context, {
    publishExecutor: executor,
    publicationQueueService: queue,
    providerRegistry,
    publishAssetRegistry,
    publishAssetPreflight: new PublishAssetPreflight({
      context,
      registry: publishAssetRegistry,
      retries: runtime.retries,
    }),
    logger,
  });
  const backend = new TestSchedulerBackend();
  const scheduler = ContentScheduler.createFresh({
    queueManager,
    providerRegistry,
    retryTracker,
    logger,
    backend,
    messageBus: runtime.messaging,
    publishExecutor: executor,
  });
  const post = async (id: string): Promise<BaseEntity> => {
    const entity = await context.entityService.getEntity({
      entityType: POST_TYPE,
      id,
    });
    if (!entity) throw new Error(`No post ${id}`);
    return entity;
  };
  // As the entity service does, and its mock does not: a written record is
  // announced, and the write waits for whoever hears it.
  const events = { heard: true };
  const update = context.entityService.updateEntity.bind(context.entityService);
  context.entityService.updateEntity = async (
    request,
  ): ReturnType<typeof update> => {
    const written = await update(request);
    if (events.heard && !written.skipped) {
      await shell.getMessageBus().send({
        type: "entity:updated",
        payload: {
          entityType: request.entity.entityType,
          entityId: request.entity.id,
          entity: await post(request.entity.id),
        },
        sender: "test",
        broadcast: true,
      });
    }
    return written;
  };
  return {
    shell,
    context,
    backend,
    queueManager,
    queue,
    providerRegistry,
    executor,
    scheduler,
    boot: async (): Promise<void> => {
      await queue.reconcile([POST_TYPE]);
      await scheduler.start();
    },
    post,
    waiting: async (): Promise<string[]> => {
      // A release takes its turn in the queue when the change is heard, so
      // any later turn, as this one that changes nothing, comes after it.
      await queue.complete(POST_TYPE, "nobody");
      return (await queueManager.list(POST_TYPE)).map(
        (entry) => entry.entityId,
      );
    },
    unheard: async (write): Promise<void> => {
      events.heard = false;
      await write().finally(() => {
        events.heard = true;
      });
    },
    setStatus: async (id, status): Promise<void> => {
      const entity = await post(id);
      await context.entityService.updateEntity({
        entity: {
          ...entity,
          content: entity.content.replace(/status: \w+/, `status: ${status}`),
          metadata: { ...entity.metadata, status },
        },
      });
    },
  };
}

export async function addDraft(
  pipeline: ScheduledPublishPipeline,
  id: string,
): Promise<void> {
  await pipeline.context.entityService.createEntity({
    entity: {
      id,
      entityType: POST_TYPE,
      visibility: "public",
      content: `---\ntitle: ${id}\nstatus: draft\n---\n\nBody of ${id}`,
      metadata: { title: id, status: "draft" },
    },
  });
}
