import type {
  BaseEntity,
  IEntityService,
  IEntityRegistry,
} from "@brains/entity-service";
import type { JobsNamespace } from "@brains/job-queue";
import type { IConversationService } from "@brains/conversation-service";
import type { BrainCharacter, AnchorProfile } from "@brains/identity-service";
import type { ActorRef, DefaultQueryResponse } from "@brains/contracts";
import type { Logger } from "@brains/utils/logger";
import type {
  IAttachmentsNamespace,
  IRuntimeUploadsNamespace,
  KeptForMember,
  ReceivedRecord,
  RuntimeAppInfo,
  RuntimeReadiness,
} from "@brains/plugins";
import type {
  AgentCapabilityRegistry,
  IAnalyticsRegistry,
  StudioWorkspaceRegistry,
} from "@brains/plugins";
import type { PermissionService, UserPermissionLevel } from "@brains/templates";
import type { SearchBudget } from "./search-excerpt";
import type { CapacityReport } from "../capacity";

/**
 * Services required by system tools.
 * Direct service references — no plugin instance needed.
 */
export interface SystemServices {
  entityService: IEntityService;
  entityRegistry: IEntityRegistry;
  jobs: JobsNamespace;
  conversationService: IConversationService;
  runtimeUploads: IRuntimeUploadsNamespace;
  attachments: IAttachmentsNamespace;
  logger: Logger;

  /** What is shared with a people group, as its members read it. */
  groupRecords: (groupId: string) => Promise<ReceivedRecord[]>;
  /**
   * What is kept for the groups someone is in now, where they ask at their
   * account's own level: Trusted, or a guest's Public. An Admin has none.
   */
  keptRecords: (
    actor: ActorRef,
    askedAt: UserPermissionLevel,
    entityType?: string,
  ) => Promise<KeptForMember[]>;
  /** The people groups someone is in now; every one for an Admin. */
  memberGroupIds: (actor: ActorRef) => Promise<readonly string[]>;
  /**
   * The names of the groups someone is a member of now, an Admin's own too;
   * none, unasked, while the brain grants no group an action.
   */
  memberGroupNames: (actor: ActorRef) => Promise<readonly string[]>;

  /** AI query — direct service call */
  query: (
    prompt: string,
    context?: Record<string, unknown>,
  ) => Promise<DefaultQueryResponse>;

  /** Identity accessors */
  getIdentity: () => BrainCharacter;
  getProfile: () => AnchorProfile;
  getAppInfo: () => Promise<RuntimeAppInfo>;
  getReadiness: () => Promise<RuntimeReadiness>;
  /** Every limit the brain runs under, the shell's and each plugin's */
  getCapacity: () => Promise<CapacityReport>;

  /** How many search hits, and how long, the model receives */
  searchBudget: SearchBudget;

  /** The system_analytics reports, core's and plugins' */
  analytics: IAnalyticsRegistry;
  agentCapabilities?: AgentCapabilityRegistry;

  /** The brain's Studio workspaces, which workspace_read and workspace_run reach. */
  studioWorkspaces: StudioWorkspaceRegistry;

  /** Permission checks for entity mutations */
  permissionService: PermissionService;

  /** An entry's page on the brain's site, if its site gives the type one. */
  pageUrlOf: (entry: BaseEntity) => string | undefined;
}
