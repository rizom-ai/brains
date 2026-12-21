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

/** How long a publish under way is held for without a sign of life. */
export const LEASE_MS = 30_000;

/**
 * One process of the brain: its own queue in memory, executor and scheduler,
 * over the records and runtime state every process of the brain shares.
 */
export interface PublishProcess {
  readonly backend: TestSchedulerBackend;
  readonly queueManager: QueueManager;
  readonly queue: PublicationQueueService;
  readonly executor: PublishExecutor;
  readonly scheduler: ContentScheduler;
  readonly logger: ReturnType<typeof createMockLogger>;
  /** What the brain does to its queue when it becomes ready. */
  boot(): Promise<void>;
  /** Show the publishes this process has under way to be alive. */
  beat(): Promise<void>;
}

/** A brain's pipeline: its first process, and what a test does to its records. */
export interface ScheduledPublishPipeline extends PublishProcess {
  readonly shell: Shell;
  readonly context: Context;
  readonly providerRegistry: ProviderRegistry;
  /** Another process of the same brain, as a redeploy starts beside the old. */
  startProcess(): PublishProcess;
  /** Let time pass for every process. */
  advance(ms: number): void;
  post(id: string): Promise<BaseEntity>;
  /** Write a status as an edit from outside the pipeline does. */
  setStatus(id: string, status: string): Promise<void>;
  /** A new post arrives with this status, as a file import creates one. */
  arrive(id: string, status: string): Promise<void>;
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
  const providerRegistry = ProviderRegistry.createFresh();
  providerRegistry.register(POST_TYPE, provider);
  const clock = { now: Date.parse("2026-06-04T12:00:00.000Z") };

  const startProcess = (): PublishProcess => {
    const logger = createMockLogger();
    const queueManager = QueueManager.createFresh();
    const queue = new PublicationQueueService(context, queueManager);
    const beats: Array<() => Promise<void>> = [];
    const executor = new PublishExecutor({
      context: { ...context, logger },
      providerRegistry,
      lease: {
        durationMs: LEASE_MS,
        now: (): number => clock.now,
        // No timer: a test says when a process shows it is alive.
        every: (_ms, beat): (() => void) => {
          beats.push(beat);
          return (): void => {
            beats.splice(beats.indexOf(beat), 1);
          };
        },
      },
    });
    const backend = new TestSchedulerBackend();
    const scheduler = ContentScheduler.createFresh({
      queueManager,
      providerRegistry,
      retryTracker: RetryTracker.createFresh(),
      logger,
      backend,
      messageBus: runtime.messaging,
      publishExecutor: executor,
    });
    return {
      backend,
      queueManager,
      queue,
      executor,
      scheduler,
      logger,
      boot: async (): Promise<void> => {
        await queue.reconcile([POST_TYPE]);
        await scheduler.start();
      },
      beat: async (): Promise<void> => {
        await Promise.all(beats.map((beat) => beat()));
      },
    };
  };

  const first = startProcess();
  const publishAssetRegistry = PublishAssetRegistry.createFresh();
  subscribeToMessages(runtime, context, {
    publishExecutor: first.executor,
    publicationQueueService: first.queue,
    providerRegistry,
    publishAssetRegistry,
    publishAssetPreflight: new PublishAssetPreflight({
      context,
      registry: publishAssetRegistry,
      retries: runtime.retries,
    }),
    logger: first.logger,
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
    const previous = await context.entityService.getEntity({
      entityType: request.entity.entityType,
      id: request.entity.id,
    });
    const written = await update(request);
    if (events.heard && !written.skipped) {
      await shell.getMessageBus().send({
        type: "entity:updated",
        payload: {
          entityType: request.entity.entityType,
          entityId: request.entity.id,
          entity: await post(request.entity.id),
          ...(previous && { previousMetadata: previous.metadata }),
        },
        sender: "test",
        broadcast: true,
      });
    }
    return written;
  };
  return {
    ...first,
    shell,
    context,
    providerRegistry,
    startProcess,
    advance: (ms): void => {
      clock.now += ms;
    },
    post,
    waiting: async (): Promise<string[]> => {
      // A release takes its turn in the queue when the change is heard, so
      // any later turn, as this one that changes nothing, comes after it.
      await first.queue.complete(POST_TYPE, "nobody");
      return (await first.queueManager.list(POST_TYPE)).map(
        (entry) => entry.entityId,
      );
    },
    unheard: async (write): Promise<void> => {
      events.heard = false;
      await write().finally(() => {
        events.heard = true;
      });
    },
    arrive: async (id, status): Promise<void> => {
      await context.entityService.createEntity({
        entity: {
          id,
          entityType: POST_TYPE,
          visibility: "public",
          content: `---\ntitle: ${id}\nstatus: ${status}\n---\n\nBody of ${id}`,
          metadata: { title: id, status },
        },
      });
      await shell.getMessageBus().send({
        type: "entity:created",
        payload: {
          entityType: POST_TYPE,
          entityId: id,
          entity: await post(id),
        },
        sender: "test",
        broadcast: true,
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
