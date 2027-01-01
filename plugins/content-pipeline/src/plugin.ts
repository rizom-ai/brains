import {
  defineServicePlugin,
  transition,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { publishCompletedChannel } from "@brains/contracts";
import {
  serviceRuntime,
  withWebRoutes,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { ownerSchedule } from "./owner-schedule";
import { QueueManager } from "./queue-manager";
import { ProviderRegistry } from "./provider-registry";
import { RetryTracker } from "./retry-tracker";
import { PublicationQueueService } from "./publication-queue-service";
import { PublishExecutor } from "./publish-executor";
import { publishCompleted } from "./scheduler-publish";
import { PublishAssetRegistry } from "./publish-assets";
import { PublishAssetPreflight } from "./publish-asset-preflight";
import type { ContentScheduler } from "./scheduler";
import {
  contentPipelineConfigSchema,
  type ContentPipelineConfig,
} from "./types/config";
import { subscribeToMessages } from "./lib/message-handlers";
import { createScheduler } from "./lib/create-scheduler";
import { registerDashboardWidget } from "./lib/dashboard-widget";
import {
  publishingList,
  publishingPublish,
  publishingQueue,
  publishingRemove,
  publishingReorder,
  publishingRetry,
  publishingSchedule,
  publishingSendAgain,
  publishingUnschedule,
} from "./lib/publishing-actions";
import {
  createPublishingHandlers,
  registerStudioWorkspace,
  type PublishingHandlers,
} from "./lib/studio-workspace";
import type { PipelineContext } from "./lib/pipeline-context";

/** The services the package builds when it sets up, as one unit. */
export interface ContentPipelineServices {
  readonly context: PipelineContext;
  readonly queueManager: QueueManager;
  readonly publicationQueueService: PublicationQueueService;
  readonly providerRegistry: ProviderRegistry;
  readonly retryTracker: RetryTracker;
  readonly publishExecutor: PublishExecutor;
  readonly publishAssetRegistry: PublishAssetRegistry;
  readonly publishAssetPreflight: PublishAssetPreflight;
  readonly scheduler: ContentScheduler;
  readonly scheduling?: ReturnType<typeof ownerSchedule>;
  /** What Studio's Publishing and the agent's act tool run. */
  readonly publishing: PublishingHandlers;
}

export interface ContentPipelineDeps {
  /** Told the services once setup has built them. */
  onSetup?: ((services: ContentPipelineServices) => void) | undefined;
}

/** What the pipeline reads, writes, checks and queues through, from the runtime. */
function pipelineContextOf(runtime: ServiceRuntime): PipelineContext {
  return {
    logger: runtime.logger,
    entityService: {
      getEntity: runtime.entityReads.getEntity,
      getEntityRaw: runtime.entityReads.getEntityRaw,
      hasEntityType: runtime.entityReads.hasEntityType,
      listEntities: runtime.entityReads.listEntities,
      readAsset: runtime.entityReads.readAsset,
      openAsset: runtime.entityReads.openAsset,
      getEntityTypeConfig: runtime.entityReads.getEntityTypeConfig,
      getEntityReadForm: runtime.entityReads.getEntityReadForm,
      updateEntity: runtime.entityWrites.updateEntity,
    },
    permissions: runtime.permissions,
    attachments: runtime.attachments,
    jobs: runtime.jobs,
    runtimeState: runtime.classRuntimeState,
    entityDisplay: runtime.entityDisplay,
  };
}

/**
 * Build the pipeline as the class built it when it registered: its queue,
 * providers, retries, publish executor, asset preflight and scheduler; the
 * bus it answers and hears; and, once the brain is ready, its queue
 * reconciled, its Publishing workspace shown and its scheduler started.
 */
function setUpContentPipeline(
  runtime: ServiceRuntime,
  config: ContentPipelineConfig,
  onCleanup: (cleanup: () => void | Promise<void>) => void,
): ContentPipelineServices {
  const context = pipelineContextOf(runtime);
  const logger = runtime.logger;
  const queueManager = QueueManager.createFresh();
  const publicationQueueService = new PublicationQueueService(
    context,
    queueManager,
  );
  const providerRegistry = ProviderRegistry.createFresh();
  const retryTracker = RetryTracker.createFresh();
  const publishAssetRegistry = PublishAssetRegistry.createFresh();
  const publishAssetPreflight = new PublishAssetPreflight({
    context,
    registry: publishAssetRegistry,
    retries: runtime.retries,
  });
  const publishExecutor = new PublishExecutor({
    context,
    providerRegistry,
    publishAssetPreflight,
    onPublished: (published): void =>
      void runtime.messaging.broadcast(
        publishCompletedChannel,
        publishCompleted(published),
      ),
  });
  const scheduler = createScheduler({
    context,
    // The scheduler broadcasts events and sends commands, as the package.
    messaging: runtime.messaging,
    config,
    queueManager,
    providerRegistry,
    retryTracker,
    publishExecutor,
    logger,
  });
  const scheduling = config.ownerSchedule
    ? ownerSchedule(runtime, scheduler)
    : undefined;
  const publishingDeps = {
    providerRegistry,
    queueManager,
    publicationQueueService,
    retryTracker,
    publishExecutor,
  };
  const publishing = createPublishingHandlers(context, publishingDeps);
  const services: ContentPipelineServices = {
    ...(scheduling ? { scheduling } : {}),
    publishing,
    context,
    queueManager,
    publicationQueueService,
    providerRegistry,
    retryTracker,
    publishExecutor,
    publishAssetRegistry,
    publishAssetPreflight,
    scheduler,
  };

  subscribeToMessages(runtime, context, {
    publishExecutor,
    publicationQueueService,
    providerRegistry,
    publishAssetRegistry,
    publishAssetPreflight,
    logger,
  });
  registerDashboardWidget(runtime, context, {
    providerRegistry,
    queueManager,
    retryTracker,
  });

  runtime.ready(async () => {
    await publicationQueueService.reconcile(
      providerRegistry.getRegisteredTypes(),
    );
    await registerStudioWorkspace(
      runtime.studio,
      context,
      publishingDeps,
      publishing,
    );
    if (scheduling)
      await scheduling
        .start()
        .catch(() =>
          logger.warn(
            "Publishing schedules are stopped. Check the Brain encryption key.",
          ),
        );
    else await scheduler.start();
    logger.info("Content pipeline plugin started");
  });
  onCleanup(async () => {
    // Withdrawing a workspace that never registered changes nothing.
    await runtime.studio.unregister("content-pipeline:publishing");
    if (scheduling) await scheduling.stop();
    else await scheduler.stop();
  });
  return services;
}

/**
 * The publishing pipeline: one queue per publishable type, the providers
 * entity packages register, scheduled publishing and generation, publish
 * assets prepared before a record publishes, the Studio Publishing workspace
 * with the agent's tools for it, and the Dashboard pipeline widget.
 */
export function createContentPipelinePackage(
  deps: ContentPipelineDeps = {},
): ServicePackageDefinition<typeof contentPipelineConfigSchema> {
  const service = defineServicePlugin(
    {
      id: "content-pipeline",
      config: contentPipelineConfigSchema,
      agentSpecialties: {
        "content-pipeline_act":
          "Reorder the publishing queue, schedule or unschedule publication, send again what may already have gone out.",
      },
      setup: (context): ContentPipelineServices => {
        const services = setUpContentPipeline(
          serviceRuntime(context),
          context.config,
          context.lifecycle.onCleanup,
        );
        deps.onSetup?.(services);
        return services;
      },
    },
    {
      // The agent reads and works Publishing as Studio's buttons do.
      operations: (context) => {
        const { publishing } = context.state;
        return [
          publishingList.bind(context, ({ caller, input }) =>
            publishing.list(caller, input),
          ),
          transition(
            publishingQueue.bind(context, ({ caller, input }) =>
              publishing.queue(caller, input),
            ),
          ),
          transition(
            publishingRemove.bind(context, ({ caller, input }) =>
              publishing.remove(caller, input),
            ),
          ),
          transition(
            publishingRetry.bind(context, ({ caller, input }) =>
              publishing.retry(caller, input),
            ),
          ),
          publishingReorder.bind(context, ({ caller, input }) =>
            publishing.reorder(caller, input),
          ),
          publishingSchedule.bind(context, ({ caller, input }) =>
            publishing.schedule(caller, input),
          ),
          publishingUnschedule.bind(context, ({ caller, input }) =>
            publishing.unschedule(caller, input),
          ),
          transition(
            publishingPublish.bind(
              context,
              ({ caller, input }) => publishing.publish(caller, input),
              ({ caller, input }) => publishing.preparePublish(caller, input),
            ),
          ),
          publishingSendAgain.bind(
            context,
            ({ caller, input }) => publishing.sendAgain(caller, input),
            ({ caller, input }) => publishing.prepareSendAgain(caller, input),
          ),
        ];
      },
    },
  );
  return withWebRoutes<
    typeof contentPipelineConfigSchema,
    ContentPipelineServices
  >(service, ({ state }) => state.scheduling?.routes() ?? []);
}
