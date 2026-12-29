import type { CapacityReport } from "./capacity";
import {
  createEnqueueBatchFn,
  createEnqueueJobFn,
  createHasJobFn,
  createRegisterHandlerFn,
  type IJobsNamespace,
} from "@brains/job-queue";
import type { DefaultQueryResponse } from "@brains/contracts";
import type { BaseEntity } from "@brains/entity-service";
import type {
  AgentCapabilityRegistry,
  IAnalyticsRegistry,
  QueryContext,
} from "@brains/plugins";
import {
  createAttachmentsNamespace,
  readGrantedRecords,
  type RuntimeAppInfo,
  type RuntimeReadiness,
} from "@brains/plugins";
import type { ShellServices } from "./types/shell-types";
import {
  keptRecordsOf,
  memberGroupIds,
  memberGroupNames,
} from "./initialization/member-groups";
import { registerSystemCapabilities } from "./system/register";
import { searchBudgetFor } from "./system/search-excerpt";

export interface ShellSystemCapabilityOptions {
  services: ShellServices;
  jobs: IJobsNamespace;
  analytics: IAnalyticsRegistry;
  agentCapabilities: AgentCapabilityRegistry;
  query: (
    prompt: string,
    context?: QueryContext,
  ) => Promise<DefaultQueryResponse>;
  getAppInfo: () => Promise<RuntimeAppInfo>;
  getReadiness: () => Promise<RuntimeReadiness>;
  getCapacity: () => Promise<CapacityReport>;
  /** An entry's page on the brain's site, when it has one. */
  pageUrlOf: (entry: BaseEntity) => string | undefined;
}

export function registerShellSystemCapabilities(
  options: ShellSystemCapabilityOptions,
): void {
  const {
    services,
    jobs,
    analytics,
    query,
    getAppInfo,
    getReadiness,
    getCapacity,
    pageUrlOf,
  } = options;
  const jobQueueService = services.jobQueueService;
  const systemLogger = services.logger.child("system");

  const unsubscribe = registerSystemCapabilities(
    {
      entityService: services.entityService,
      entityRegistry: services.entityRegistry,
      jobs: {
        ...jobs,
        enqueue: createEnqueueJobFn(jobQueueService, "system", false),
        enqueueBatch: createEnqueueBatchFn(jobs, "system"),
        registerHandler: createRegisterHandlerFn(jobQueueService, "system"),
        has: createHasJobFn(jobQueueService),
      },
      conversationService: services.conversationService,
      runtimeUploads: services.runtimeUploadRegistry,
      attachments: createAttachmentsNamespace(services.attachmentRegistry),
      logger: systemLogger,
      groupRecords: async (groupId) => {
        const auth = services.authRegistry.get();
        return auth
          ? readGrantedRecords(
              {
                entityService: services.entityService,
                adapters: services.entityRegistry,
              },
              () => auth.entityReadGrants.forGroup(groupId),
            )
          : [];
      },
      keptRecords: (actor, askedAt, entityType) =>
        keptRecordsOf(services, actor, askedAt, entityType),
      memberGroupIds: (actor) => memberGroupIds(services, actor),
      memberGroupNames: (actor) => memberGroupNames(services, actor),
      query,
      getIdentity: () => services.identityService.getCharacter(),
      getProfile: () => services.profileService.getProfile(),
      getAppInfo,
      getReadiness,
      getCapacity,
      searchBudget: searchBudgetFor(services.aiService.getConfig().model),
      analytics,
      agentCapabilities: options.agentCapabilities,
      studioWorkspaces: services.studioWorkspaceRegistry,
      permissionService: services.permissionService,
      pageUrlOf,
    },
    services.mcpService,
    services.messageBus,
    systemLogger,
  );
  services.disposables.push(unsubscribe);
}
