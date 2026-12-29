import { AtprotoProjectionRegistry } from "@brains/atproto-contracts";
import {
  AIService,
  EmbeddingUsageMeter,
  GenerationUsageMeter,
  OnlineEmbeddingProvider,
  resolveEmbeddingProfile,
} from "@brains/ai-service";
import {
  ContentService as ContentServiceClass,
  GenerationAuthorizer,
} from "@brains/content-service";
import { createCallerAuthorizer } from "./caller-authorization";
import {
  ConversationServiceTag,
  createConversationServiceLayer,
} from "@brains/conversation-service/effect";
import {
  InMemoryDataSourceRegistry,
  EntityRegistry,
  type EntityTypeConfig,
} from "@brains/entity-service";
import {
  EntityServiceTag,
  createEntityServiceLayer,
} from "@brains/entity-service/effect";
import { ProfileKindRegistry } from "@brains/identity-service";
import type { ResettableAmbientScope } from "@brains/job-queue";
import { MCPService } from "@brains/mcp-service";
import { broadcastChannel, MessageBus } from "@brains/messaging-service";
import { inboxChangedChannel } from "@brains/contracts";
import {
  AccountSettingsRegistry,
  AttachmentRegistry,
  AuthRegistry,
  ChannelRegistry,
  followRecordGroups,
  InboxFollowUpRegistry,
  InboxRegistry,
  OperationalHealthRegistry,
  PluginManager,
  RuntimeUploadRegistry,
  StudioWorkspaceRegistry,
} from "@brains/plugins";
import { RecurringCheckService } from "@brains/recurring-checks";
import {
  RuntimeStateServiceTag,
  createRuntimeStateServiceLayer,
} from "@brains/runtime-state/effect";
import { BunSchedulerBackend } from "@brains/scheduler";
import { createScheduledMaintenanceDaemon } from "@brains/scheduler/maintenance";
import {
  PermissionService,
  RenderService,
  InMemoryTemplateRegistry,
} from "@brains/templates";
import { Clock, Context, Effect } from "@brains/utils/effect";
import type { Logger } from "@brains/utils/logger";
import { OperationContext } from "@brains/operation-context";

import { DaemonRegistry } from "../daemon-registry";
import { ProjectionRuntimeSupervisor } from "../projection-runtime-supervisor";
import type { ShellConfig } from "../config";
import type { ShellDependencies, ShellServices } from "../types/shell-types";
import type { ShellLifecycle } from "./shell-lifecycle";
import {
  runtimeRoleProfile,
  type RuntimeProcessRole,
} from "../runtime-process-role";
import { relayPeerEvents, type PeerChannel } from "../peer-event-relay";
import {
  answerPeerRequests,
  forwardRequestsToPeer,
} from "../peer-request-relay";
import { nightlyBackupHealth } from "../nightly-backup-health";
import { createProviderKeyGuard } from "../provider-key-guard";
import { initializeIdentityAndAgentServices } from "./identity-agent-services";
import { createFatalHandler, initializeJobServices } from "./job-services";
import { createRecurringCheckDelivery } from "./recurring-check-delivery";
import { createRecurringCheckInboxSource } from "./recurring-check-inbox-source";
import {
  createAIModelConfig,
  createDatabaseConfig,
  createServiceLogger,
} from "./service-config";

/** Longer than the web process lets an answer take, so its own failure wins. */
const PEER_REQUEST_TIMEOUT_MS = 30_000;

export function createShellServices(options: {
  config: ShellConfig;
  dependencies: ShellDependencies | undefined;
  initializerLogger: Logger;
  lifecycle: ShellLifecycle;
  processRole?: RuntimeProcessRole;
  peerChannel?: PeerChannel;
}): ShellServices {
  const {
    config,
    dependencies,
    initializerLogger,
    lifecycle,
    processRole,
    peerChannel,
  } = options;
  initializerLogger.debug("Initializing Shell services");
  const role = runtimeRoleProfile(processRole);

  const logger = createServiceLogger(config, dependencies?.logger);
  const operationContext =
    dependencies?.operationContext ?? OperationContext.createFresh();
  const disposables: Array<() => void> = [];

  // Tells a guest turn what its embeddings cost: the provider reports each
  // call, the agent measures each turn.
  const embeddingUsage = EmbeddingUsageMeter.createFresh(
    !dependencies?.embeddingService,
  );
  const generationUsage = GenerationUsageMeter.createFresh();
  const entityRegistry =
    dependencies?.entityRegistry ?? EntityRegistry.createFresh(logger);
  const messageBus =
    dependencies?.messageBus ??
    MessageBus.createFresh(logger, operationContext);
  // A supervised process tells the runtime's other processes what it changed.
  if (peerChannel) {
    lifecycle.addSyncFinalizer(
      relayPeerEvents(messageBus, peerChannel, logger),
    );
    // What only the web process can answer, it answers for the worker too.
    lifecycle.addSyncFinalizer(
      role.serves
        ? answerPeerRequests(messageBus, peerChannel, logger)
        : forwardRequestsToPeer(messageBus, peerChannel, {
            timeoutMs: PEER_REQUEST_TIMEOUT_MS,
          }),
    );
  }
  const templateRegistry =
    dependencies?.templateRegistry ??
    InMemoryTemplateRegistry.createFresh(logger);
  const dataSourceRegistry =
    dependencies?.dataSourceRegistry ??
    InMemoryDataSourceRegistry.createFresh(logger);
  const renderService =
    dependencies?.renderService ?? RenderService.createFresh(templateRegistry);
  const daemonRegistry =
    dependencies?.daemonRegistry ?? DaemonRegistry.createFresh(logger);
  const pluginManager =
    dependencies?.pluginManager ??
    PluginManager.createFresh(logger, daemonRegistry);
  const permissionService =
    dependencies?.permissionService ??
    new PermissionService(config.permissions, {
      spaces: config.spaces,
      // A registered type's own minimum, so an admin-only type stays admin-only
      // in a brain assembled without the bundle that carries its rule.
      entityActionFloor: (
        entityType: string,
      ): EntityTypeConfig["actionPolicy"] =>
        entityRegistry.getEntityTypeConfig(entityType).actionPolicy,
    });
  const profileKindRegistry =
    dependencies?.profileKindRegistry ??
    new ProfileKindRegistry(config.profileKind);
  const channelRegistry =
    dependencies?.channelRegistry ?? new ChannelRegistry();
  const inboxRegistry = dependencies?.inboxRegistry ?? new InboxRegistry();
  const inboxFollowUpRegistry =
    dependencies?.inboxFollowUpRegistry ?? new InboxFollowUpRegistry(logger);
  const operationalHealthRegistry =
    dependencies?.operationalHealthRegistry ?? new OperationalHealthRegistry();
  const accountSettingsRegistry =
    dependencies?.accountSettingsRegistry ?? new AccountSettingsRegistry();
  const studioWorkspaceRegistry =
    dependencies?.studioWorkspaceRegistry ?? new StudioWorkspaceRegistry();
  const authRegistry = new AuthRegistry();
  const atprotoProjectionRegistry = new AtprotoProjectionRegistry();
  const attachmentRegistry =
    dependencies?.attachmentRegistry ?? AttachmentRegistry.createFresh();
  const runtimeUploadRegistry =
    dependencies?.runtimeUploadRegistry ??
    RuntimeUploadRegistry.createFresh({ dataDir: config.dataDir, logger });
  const runtimeStateContext = lifecycle.buildLayer(
    createRuntimeStateServiceLayer({
      config: createDatabaseConfig(config.runtimeStateDatabase),
      logger,
      ...(dependencies?.runtimeStateService && {
        service: dependencies.runtimeStateService,
      }),
    }),
  );
  const runtimeStateService = Context.get(
    runtimeStateContext,
    RuntimeStateServiceTag,
  );
  const guard = createProviderKeyGuard({
    state: runtimeStateService,
    keys: config.ai.providerKeys,
    logger,
  });
  disposables.push(
    operationalHealthRegistry.register(
      "shell",
      "ai-credentials",
      guard.health,
      { onlyOnFailure: true },
    ),
    operationalHealthRegistry.register(
      "shell",
      "nightly-backup",
      nightlyBackupHealth(config.runtimeStateDatabase.url),
      { onlyOnFailure: true },
    ),
  );
  const embeddingService =
    dependencies?.embeddingService ??
    OnlineEmbeddingProvider.createFresh({
      providerKeys: config.ai.providerKeys,
      profile: resolveEmbeddingProfile(config.ai.embeddingModel),
      runtimeUrl: config.ai.modelRuntimeUrl,
      logger,
      usage: embeddingUsage,
      fetchFor: guard.fetchFor,
    });
  const aiService =
    dependencies?.aiService ??
    AIService.createFresh(
      createAIModelConfig(config),
      logger,
      generationUsage,
      guard.fetchFor,
    );
  const projectionRuntimeSupervisor =
    dependencies?.projectionRuntimeSupervisor ??
    ProjectionRuntimeSupervisor.createFresh(operationContext, {
      runtimeState: runtimeStateService,
    });

  const mcpService =
    dependencies?.mcpService ?? MCPService.createFresh(messageBus, logger);

  // entityService (and its projection-batch scope) is constructed below,
  // after job services, but the worker needs to reset that scope before
  // every job runs regardless of construction order. This box's `current`
  // is filled in once entityService exists; job processing only begins
  // once the whole shell has finished booting, well after that happens.
  const projectionBatchScopeBox: { current?: ResettableAmbientScope } = {};
  const lateProjectionBatchScope: ResettableAmbientScope = {
    runFreshBatchScope: (fn) =>
      projectionBatchScopeBox.current
        ? projectionBatchScopeBox.current.runFreshBatchScope(fn)
        : fn(),
  };

  const jobServices = initializeJobServices({
    dependencies,
    jobQueueConfig: {
      ...createDatabaseConfig(config.jobQueueDatabase),
      // Gates claims across a rolling deploy's overlapping brain versions.
      brainVersion: config.version,
    },
    workerConcurrency: config.jobQueue.workerConcurrency,
    jobSlots: config.jobQueue.slots,
    messageBus,
    operationContext,
    projectionBatchScope: lateProjectionBatchScope,
    projectionAdmission: projectionRuntimeSupervisor,
    handlerRegistrationMode: role.handlerRegistrationMode,
    progressMonitorMode: role.progressMonitorMode,
    logger,
  });
  const {
    batchJobManager,
    jobProgressMonitor,
    jobQueueService,
    jobQueueWorker,
  } = jobServices;
  lifecycle.addSyncFinalizer(() => jobServices.closeDatabase());
  lifecycle.addSyncFinalizer(() => jobServices.rollbackRuntime());

  const recurringCheckService =
    dependencies?.recurringCheckService ??
    new RecurringCheckService({
      brainId: config.siteBaseUrl ?? config.dataDir,
      scheduler: new BunSchedulerBackend(),
      runtimeState: runtimeStateService,
      clock: Effect.runSync(Clock.Clock),
      jobQueue: jobQueueService,
      logger,
      delivery: createRecurringCheckDelivery(messageBus),
      onInboxAlert: (): void => {
        void broadcastChannel(
          messageBus,
          inboxChangedChannel,
          { sourceId: "recurring-checks" },
          "shell.recurring-checks",
        ).catch(() => logger.warn("Recurring check Inbox signal unavailable"));
      },
    });
  lifecycle.addSyncFinalizer(() => recurringCheckService.abandon());
  inboxRegistry.registerSource(
    "shell.recurring-checks",
    createRecurringCheckInboxSource(recurringCheckService),
  );
  lifecycle.addSyncFinalizer(() =>
    inboxRegistry.unregisterPlugin("shell.recurring-checks"),
  );

  // Shell daemons serve requests, so only a serving process registers them.
  // Construction is synchronous and has not started a daemon; runtime
  // finalizers separately drain each before the databases it uses close.
  const registerShellDaemon = (
    name: string,
    daemon: Parameters<typeof daemonRegistry.register>[1],
  ): void => {
    if (!role.serves) return;
    daemonRegistry.register(name, daemon, "shell");
    lifecycle.addSyncFinalizer(() => daemonRegistry.abandon(name));
  };
  registerShellDaemon("shell:recurring-checks", {
    start: () => recurringCheckService.start(),
    stop: () => recurringCheckService.stop(),
  });

  const databaseLost = createFatalHandler(
    logger,
    "Entity database was taken for maintenance while this process stalled",
  );
  const entityContext = lifecycle.buildLayer(
    createEntityServiceLayer({
      embeddingService,
      embeddingsEnabled: config.embedding.enabled,
      entityRegistry,
      logger,
      jobQueueService,
      // The conversation layer below is ready before any cleanup runs.
      reserveChatArtifact: async (id) =>
        (await conversationService.reserveUnusedArtifact?.(id)) ?? null,
      messageBus,
      mutationAdmission: projectionRuntimeSupervisor,
      ...(dependencies?.projectionRuntime?.now && {
        projectionNow: dependencies.projectionRuntime.now,
      }),
      dbConfig: createDatabaseConfig(config.database),
      embeddingDbConfig: createDatabaseConfig(config.embeddingDatabase),
      onDatabaseLeaseLost: (conflict): void => databaseLost(conflict.message),
      ...(dependencies?.entityService && {
        service: dependencies.entityService,
      }),
    }),
  );
  const entityService = Context.get(entityContext, EntityServiceTag);
  projectionBatchScopeBox.current = entityService.getProjectionStore();

  const conversationContext = lifecycle.buildLayer(
    createConversationServiceLayer({
      dbConfig: createDatabaseConfig(config.conversationDatabase),
      logger,
      messageBus,
      ...(dependencies?.conversationService && {
        service: dependencies.conversationService,
      }),
    }),
  );
  const conversationService = Context.get(
    conversationContext,
    ConversationServiceTag,
  );
  // Only the process that serves the brain writes read grants; what the
  // worker writes reaches it as a relayed event.
  if (role.serves)
    disposables.push(
      followRecordGroups({
        messageBus,
        entityService,
        auth: authRegistry,
        logger: logger.child("RecordGroups"),
      }),
    );
  registerShellDaemon(
    "shell:generation-retention",
    createScheduledMaintenanceDaemon({
      intervalMs: 60 * 60 * 1000,
      logger,
      run: async (): Promise<void> => {
        await entityService.expireGenerationStubs(
          async (id) =>
            (await conversationService.mentionsArtifact?.(id)) ?? true,
        );
      },
    }),
  );
  registerShellDaemon(
    "shell:guest-retention",
    createScheduledMaintenanceDaemon({
      intervalMs: 60_000,
      logger,
      run: async (): Promise<void> => {
        await conversationService.deleteExpiredGuestConversations(100);
      },
    }),
  );

  lifecycle.addSyncFinalizer(() => {
    for (const dispose of disposables.splice(0)) {
      try {
        dispose();
      } catch (error) {
        logger.warn("Failed to dispose shell subscription", error);
      }
    }
  });

  // One requester authorizer: generation and package jobs share it.
  const callerAuthorizer = createCallerAuthorizer(
    permissionService,
    messageBus,
  );
  const contentService =
    dependencies?.contentService ??
    new ContentServiceClass({
      logger,
      entityService,
      aiService,
      templateRegistry,
      dataSourceRegistry,
      generationAuthorizer: new GenerationAuthorizer(
        permissionService,
        callerAuthorizer,
      ),
    });

  const {
    identityService,
    profileService,
    canonicalIdentityService,
    agentService,
  } = initializeIdentityAndAgentServices({
    config,
    entityService,
    embeddingService,
    embeddingUsage,
    ...(!dependencies?.aiService ? { generationUsage } : {}),
    entityRegistry,
    logger,
    messageBus,
    aiService,
    mcpService,
    conversationService,
    runtimeUploadRegistry,
    authRegistry,
    disposables,
    executionOnly: !role.serves,
  });

  return {
    logger,
    operationContext,
    projectionRuntimeSupervisor,
    disposables,
    entityRegistry,
    messageBus,
    renderService,
    daemonRegistry,
    pluginManager,
    templateRegistry,
    dataSourceRegistry,
    mcpService,
    embeddingService,
    entityService,
    aiService,
    conversationService,
    contentService,
    callerAuthorizer,
    jobQueueService,
    jobQueueWorker,
    batchJobManager,
    jobProgressMonitor,
    jobServicesLifecycle: jobServices,
    permissionService,
    identityService,
    profileService,
    canonicalIdentityService,
    profileKindRegistry,
    channelRegistry,
    inboxRegistry,
    inboxFollowUpRegistry,
    operationalHealthRegistry,
    accountSettingsRegistry,
    studioWorkspaceRegistry,
    authRegistry,
    atprotoProjectionRegistry,
    agentService,
    attachmentRegistry,
    runtimeUploadRegistry,
    runtimeStateService,
    recurringCheckService,
  };
}
