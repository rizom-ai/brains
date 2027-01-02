// ============================================================================
// Plugin Framework Core
// ============================================================================

export {
  entityTypeClassificationSchema,
  isGroupingContributor,
  type EntityTypeClassification,
} from "@brains/entity-service";

export { computeProjectionInputFingerprint } from "./entity/projection-input-fingerprint";
export { findNearestEntity } from "./entity/nearest-entity";
export { waitForEmbeddingsToDrain } from "./entity/embedding-drain";
export type { EmbeddingDrainOptions } from "./entity/embedding-drain";
export type {
  NearestEntityDeps,
  NearestEntityQuery,
} from "./entity/nearest-entity";
export {
  ProjectionJsonObjectSchema,
  ProjectionJsonValueSchema,
  ProjectionWriteIntentSchema,
  defineProjectionRule,
  type ProjectionEntityReader,
  type ProjectionEntityWrite,
  type ProjectionExecutionContext,
  type ProjectionInputContext,
  type ProjectionJsonObject,
  type ProjectionJsonValue,
  type ProjectionRule,
  type ProjectionRuleDefinition,
  type ProjectionRuleEntitySource,
  type ProjectionWaveInput,
  type ProjectionWaveTrigger,
  type ProjectionWriteIntent,
} from "./entity/projection-rule";
export {
  type ProjectionEntitySource,
  type ProjectionEntityType,
  type ProjectionGraph,
  type ProjectionGraphEdge,
  type ProjectionUnknownSourceTypes,
  type RegisteredProjection,
} from "./entity/projection-registry";
export type {
  EntityPluginContext,
  IEntitiesNamespace,
  IEntityAINamespace,
  IPromptsNamespace,
} from "./entity/context";
export { createAINamespace, createEntityPluginContext } from "./entity/context";
export {
  resolvePrompt,
  readPromptOverride,
  materializePrompts,
} from "./entity/prompt-resolver";
export {
  entityDisplayTitle,
  type DisplayTitleAdapters,
} from "./entity/display-title";
export {
  createPendingEntity,
  type CreatePendingEntityRequest,
  type CreatePendingEntityResult,
  type PendingEntityMetadata,
  type PendingEntityService,
  type PendingIngestionStatus,
} from "./entity/pending-ingestion";
export { entityViewFields, type EntityViewFields } from "./entity/entity-view";
export {
  slugStatingFrontmatter,
  slugStatingMetadata,
  type SlugStating,
} from "./entity/slug-stating";
export { createUploadSaveHandler } from "./entity/upload-save";
export {
  isTextUploadMediaType,
  repeatsUploadFileName,
  uploadTitle,
} from "./entity/upload-title";

export {
  AccountSettingsRegistry,
  type AccountSettingsBackend,
  type AccountSettingsForm,
  type AccountSettingsFormField,
  type AccountSettingsRegistration,
  type AccountSettingsStorageIdentity,
  type AccountSettingsStoredValues,
  type ConfiguredAccountSettings,
  type RegisterAccountSettingsInput,
  type StoredAccountSettings,
} from "./operator/account-settings-registry";
export {
  ChannelRegistry,
  type ChannelDeliveryInput,
  type ChannelDeliveryProvider,
  type ChannelDeliveryResult,
  type ChannelDeliveryThreading,
  type ChannelDescriptor,
  type ChannelSubjectPattern,
  type IChannelRegistry,
} from "./channel-registry";
export { AuthRegistry } from "./auth-registry";
export type { ISealingNamespace, Sealer } from "./contracts/sealing";
export type { AuthBackend, IAuthNamespace } from "./contracts/auth";
export {
  InboxFollowUpRegistry,
  resolvedInboxFollowUpSchema,
  type IInboxFollowUpRegistry,
  type InboxFollowUpContext,
  type InboxFollowUpJson,
  type InboxFollowUpKindRegistration,
  type InboxFollowUpMode,
  type InboxFollowUpResolutionInput,
  type InboxFollowUpTargetInput,
  type RegisteredInboxFollowUpKind,
  type ResolvedInboxFollowUp,
} from "./inbox-follow-up-registry";
export {
  InboxRegistry,
  inboxActionSchema,
  inboxActorSchema,
  inboxContactSchema,
  inboxEntityRefSchema,
  inboxFacetDefinitionSchema,
  inboxFacetDefinitionsSchema,
  inboxFacetKeySchema,
  inboxFacetOptionSchema,
  inboxFacetsSchema,
  inboxFacetValueSchema,
  inboxIdSchema,
  inboxItemDetailSchema,
  inboxItemIdSchema,
  inboxItemListSchema,
  inboxItemSchema,
  inboxSourceDescriptorSchema,
  inboxSourceMetadataSchema,
  inboxUrgencySchema,
  type IInboxRegistry,
  type InboxAction,
  type InboxActor,
  type InboxContact,
  type InboxEntityRef,
  type InboxFacetDefinition,
  type InboxFacetOption,
  type InboxFacets,
  type InboxFollowUpDeclaration,
  type InboxItem,
  type InboxItemDetail,
  type InboxSource,
  type InboxSourceDescriptor,
  type InboxSourceMetadata,
} from "./inbox-registry";

export {
  SYSTEM_CHANNELS,
  entitiesRestatedChannel,
  entitiesRestatedSchema,
  type EntitiesRestated,
  identityChangedChannel,
  identityChangedSchema,
  initialSyncCompletedChannel,
  initialSyncOutcomeSchema,
  shellReadyChannel,
  shuttingDownChannel,
  startupContentSettledChannel,
  type IdentityChanged,
  type InitialSyncOutcome,
  type SystemChannelName,
  type SystemTimestamp,
} from "./system-channels";
export { defineChannel, type Channel } from "@brains/contracts";
export {
  createAdminListTool,
  type ListToolOutput,
} from "./utils/admin-list-tool";

// Plugin contexts (needed for plugin initialization)
export type {
  ServicePluginContext,
  ServiceEntityService,
  IServiceTemplatesNamespace,
} from "./service/context";
export type { IViewsNamespace } from "./entity/namespaces";
export {
  AttachmentRegistry,
  createAttachmentsNamespace,
  type AttachmentProvider,
  type AttachmentProviderMetadata,
  type AttachmentResolveRequest,
  type IAttachmentsNamespace,
} from "./service/attachment-registry";
export {
  RuntimeUploadRegistry,
  RuntimeUploadStore,
  RuntimeUploadStoreError,
  createRuntimeUploadsNamespace,
  normalizeRuntimeUploadDataDir,
  runtimeUploadIdPattern,
  sharedUploadScope,
  defaultRuntimeUploadRetentionMs,
  defaultRuntimeUploadMaxCount,
  type IRuntimeUploadsNamespace,
  type ScopedRuntimeUploadStore,
  type ResolvedRuntimeUpload,
  type RuntimeUploadRecord,
  type RuntimeUploadRef,
  type RuntimeUploadResponseBody,
  type RuntimeUploadScopeOptions,
  type RuntimeUploadStoreErrorCode,
  type RuntimeUploadStoreOptions,
  type SaveRuntimeUploadInput,
} from "./service/upload-registry";
export type {
  BasePluginContext,
  IMessagingNamespace,
  IIdentityNamespace,
  IConversationsNamespace,
  IEvalNamespace,
  IAnalyticsNamespace,
  IProfileKindsNamespace,
  IChannelsNamespace,
  IInboxNamespace,
  IInboxFollowUpsNamespace,
  IOperationalHealthNamespace,
  IMessageInterfaceChannelsNamespace,
  ISemanticNamespace,
} from "./base/context";
export type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
  RuntimeStateRecordValue,
  RuntimeStateListOptions,
  RuntimeStateScopeOptions,
} from "@brains/runtime-state";
export type {
  InterfacePluginContext,
  MessageInterfacePluginContext,
  IPermissionsNamespace,
  IDaemonsNamespace,
  IToolsNamespace,
  IWebRoutesNamespace,
  IPluginsNamespace,
  IInterfaceConversationsNamespace,
} from "./interface/context";

export { createServicePluginContext } from "./service/context";
export { createBasePluginContext } from "./base/context";
export {
  createInterfacePluginContext,
  createMessageInterfacePluginContext,
} from "./interface/context";

// ============================================================================
// Package definitions
// ============================================================================

export {
  assertIdentifier,
  bindPluginPackageMetadata,
  createPluginPackageDefinition,
  getPluginPackageMetadata,
  instantiatePluginPackageDefinition,
  isPackageDefinitionPlugin,
  isPluginPackageDefinition,
  type AnyPluginConfigSchema,
  type CreatePluginPackageDefinitionInput,
  type InstalledPluginPackageMetadata,
  type PluginPackageConfig,
  type PluginPackageConfigInput,
  type PluginPackageDefinition,
  type PluginPackageFamily,
  type PluginPackageInstantiationOptions,
} from "./package-definition";
// Runtime reads for a host that drives installed packages, such as the test
// brain: definition-typed entity reads, and a job's status as a service reads it.
export {
  readGrantedRecords,
  receivedText,
  type ReceivedRecord,
} from "./service/granted-records";
export {
  groupsOfMember,
  keptForMember,
  membershipsOf,
  type GroupMember,
  type HoldingGroup,
  type KeptForMember,
} from "./service/kept-targets";
export { followRecordGroups, nameGrantedGroups } from "./service/record-groups";
export { createEntityReader } from "./entity/entity-reader";
export { serviceJobStatus } from "./service/job-status";
export { matchesToolDefinition } from "./internal/tool-definition";
export {
  serviceOperationsOf,
  type BoundServiceOperation,
} from "./service/declarative-service-plugin";
export { actionCounts, actionPreview } from "./service/action-tool";
export type { ActionItemResult } from "./contracts/operation";
export {
  defineEntity,
  defineEntityAnalyticsReport,
  defineEntityJob,
  defineEntityPackage,
  defineProjection,
  type AnyEntityDefinition,
  type AnyEntityJobDeclaration,
  type EntityAgentContextProvider,
  type EntityEvalContext,
  type EntityEvalDeclaration,
  type EntityEvalFixtures,
  type EntityScheduledGenerationDeclaration,
  type EncodedEntityMarkdown,
  type EntityCreateAllocation,
  type EntityCreateDelegation,
  type EntityGenerationAI,
  type EntityGenerationContext,
  type EntityGenerationDeclaration,
  type EntityGenerationLink,
  type EntityGenerationRequest,
  type EntityGenerationResult,
  type EntityJobContext,
  type EntityJobHandleContext,
  type EntityJobDeclaration,
  type EntityJobMessaging,
  type EntityJobProgress,
  type EntityAttachmentDeclaration,
  type EntityReadTextDeclaration,
  type EntityCreateAttachment,
  type EntityCreateCheck,
  type EntityCreateContext,
  type EntityCreateResolution,
  type EntityCreateRoute,
  type EntityCreateRouting,
  type EntityCreateUploadReader,
  type MediaAttachmentContext,
  type MediaEntityListRequest,
  type MediaEntityReads,
  type MediaEntityRequest,
  type EntityAnalyticsReportContext,
  type EntityDashboardBindingContext,
  type EntityDashboardWidget,
  type EntityInboxActionContext,
  type EntityInboxChange,
  type EntityInboxDeclaration,
  type EntityInboxDetailContext,
  type EntityInboxEdits,
  type EntityInboxListContext,
  type EntityRecordReader,
  type EntityCheckAlert,
  type EntityCheckCadence,
  type EntityCheckContext,
  type EntityCheckDeclaration,
  type EntityCheckResult,
  type EntityAnalyticsReportDeclaration,
  type EntityAtprotoProjection,
  type EntityAtprotoPublishConfig,
  type EntityAtprotoRecordInput,
  type EntityDefinition,
  type EntityDefinitionConfig,
  type EntityFeedBuild,
  type EntityFeedDeclaration,
  type EntityMarkdownCodec,
  type EntityMarkdownDocument,
  type EntityOf,
  type EntityPackageConfigSchema,
  type EntityPackageConfiguration,
  type EntityPackageDefinition,
  type EntitySlotBinding,
  type EntityPublishAssetDeclaration,
  type EntityPublishDeclaration,
  type EntitySeedDefinition,
  type EntitySeedTrigger,
  type EntityVisibility,
  type EntityWriteInput,
  type ProjectionDefinition,
  type ProjectionTarget,
} from "./public/entity-definition";
export {
  defineDataSource,
  type AnyDataSourceDeclaration,
  type AnyEntityDataSourceDefinition,
  type DataSourceDefinition,
  type EntityBytes,
  type EntityReader,
  type DataSourceListOptions,
  type DataSourceQuery,
  type DataSourceReadContext,
  type DataSourceSortField,
  type SharedStateReader,
  type EntityDataSourceDefinition,
  type EntityDataSourceInput,
  type EntityDetailContext,
  type EntityListContext,
} from "./public/entity-data-source";
export { defineSharedState, type SharedState } from "./public/shared-state";
// A first-party site's runtime, and how the brain registers it.
export {
  registerSiteRuntime,
  siteDataSourceRuntime,
  withSiteRuntime,
  withSiteRuntimeDefaults,
  type SiteDataSourceRuntime,
  type SiteRuntimeDeclaration,
} from "./site/site-runtime";
// For the runtime, which binds a site's declared data sources.
export {
  createDeclaredDataSource,
  isFetchingDataSourceDeclaration,
  type DataSourceBindings,
} from "./public/entity-data-source";
export {
  entityLifecycleSchema,
  lifecycleStateOf,
  lifecycleStepsFrom,
  type EntityLifecycle,
  type EntityLifecycleInput,
  type EntityLifecycleState,
  type EntityLifecycleStep,
} from "./operator/entity-lifecycle";
export {
  defineAccountSettings,
  defineStudioWorkspace,
  defineDashboardWidget,
  defineBusContract,
  defineEntityCatalog,
  defineJob,
  defineServicePlugin,
  defineTool,
  defineWorkspaceAction,
  defineRead,
  defineAction,
  workspaceActionOf,
  workspaceAskOf,
  type ActionDefinition,
  type ReadDefinition,
  type AccountSettingsDefinition,
  type AccountSettingsFieldDefinition,
  type AccountSettingsSecret,
  type AccountSettingsValue,
  type AnyServiceJobDefinition,
  type AnyServiceToolDefinition,
  type ServiceToolDefinition,
  type StudioWorkspaceAsk,
  type StudioWorkspaceDefinition,
  type StudioWorkspaceView,
  type StudioWorkspaceViewBlock,
  type DashboardDigest,
  type DashboardOperatorView,
  type DashboardOperatorViewBlock,
  type DashboardWidgetDefinition,
  type OperatorCaller,
  type OperatorConversation,
  type OperatorCapabilityDefinition,
  type OperatorEntityCatalogDefinition,
  type OperatorQueryReader,
  type OperatorReading,
  type OperatorView,
  type OperatorCardBlock,
  type OperatorColumnsBlock,
  type OperatorRegionBlock,
  type OperatorViewStatus,
  type OperatorViewBlock,
  type WorkspaceActionFormControl,
  type WorkspaceActionFormDefinition,
  type WorkspaceActionFormFieldDefinition,
  type WorkspaceActionFormFieldMap,
  type WorkspaceActionFormOption,
  type WorkspaceActionResultDefinition,
  type WorkspaceActionResultFieldDefinition,
  type WorkspaceActionResultFieldMap,
  type ServiceContentGeneration,
  type ServiceContentGenerationContext,
  type ServiceContentGenerationItem,
  type ServiceContentGenerationResult,
  contentGenerationResultSchema,
  type ServiceContentGenerationSkipReason,
  type ServiceContentGenerationTarget,
  type ServiceContentGenerationTargetInput,
  type ServiceEntityIdPath,
  type ServiceJobDefinition,
  type ServiceJobReference,
  type ServiceJobStatus,
  type OwnedEntityWriter,
  type ServicePackageDefinition,
  type ServiceTemplateGenerationDefinition,
  type WorkspaceActionConfirmation,
  type WorkspaceActionDefinition,
  type WorkspacePreparedConfirmation,
} from "./public/service-definition";
export {
  defineDaemon,
  defineInterface,
  defineMessageInterface,
  defineMessageInterfacePackage,
  defineRoute,
  protocol,
  type AccountInterfaceDaemonDefinition,
  type InterfaceDaemonDefinition,
  type InterfaceRouteDefinition,
  type ProtocolSecurityDefinition,
  type ReturnToRouteDefinition,
} from "./public/interface-definition";

// ============================================================================
// Essential Plugin Interfaces & Types
// ============================================================================

export type {
  Plugin,
  ProtocolPluginProvider,
  PluginRegistrationContext,
  PluginCapabilities,
  Tool,
  Resource,
  ResourceTemplate,
  Prompt,
  ToolContext,
  ToolResponse,
  DirectMcpExposure,
  ToolConfirmation,
  ToolVisibility,
  RuntimeAppInfo,
  BackgroundWorkInfo,
  EndpointInfo,
  EndpointInfoInput,
  EntityCount,
  InteractionInfo,
  InteractionInfoInput,
  // Types needed by test harness and shell packages
  IShell,
  QueryContext,
  JudgeInput,
  IMCPTransport,
  ToolInfo,
  EvalHandler,
  ContentGenerationConfig,
  GenerationStyleGuide,
  IEvalHandlerRegistry,
} from "./interfaces";

export {
  appInfoSchema,
  backgroundWorkInfoSchema,
  endpointInfoSchema,
  interactionInfoSchema,
  interactionKindSchema,
  interactionStatusSchema,
  pluginMetadataSchema,
  toolResponseSchema,
} from "./interfaces";

// ============================================================================
// Entity System (Core Plugin Infrastructure)
// ============================================================================

// Core entity types
export type {
  BaseEntity,
  CreateCoverImageInput,
  CreateFromAttachmentInput,
  CreateFromInput,
  CreateFromUploadInput,
  CreateInput,
  CreateExecutionContext,
  CreateResult,
  CreateQuestion,
  CreateCheck,
  CreateCheckResult,
  CreateInterceptionResult,
  CreateInterceptor,
  UploadSaveInput,
  UploadSaveHandler,
  UploadSaveHandlerRegistration,
  ContentVisibility,
  EntityAdapter,
  EntityInput,
  EntitySchema,
  EntitySearchRequest,
  GetEntityRequest,
  ListEntitiesRequest,
  EntityIdPath,
  EntityIdPathInput,
  BaseEntityFrontmatterSchema,
  EntityMutationResult,
  EntityTypeConfig,
  ProjectionSourceRole,
  ICoreEntityService,
  IEntityService,
  EntityServiceClient,
  EntityGrouping,
  EntityGroupingCatalog,
  EntityGroupingUsage,
  QueryGroupingUsageRequest,
  EntityGroupingMembers,
  GroupingSort,
  QueryGroupingCatalogRequest,
  QueryGroupingMembersRequest,
  DurableBulkMutationCoordinator,
  NearestEntity,
  NearestToEntityRequest,
  ProjectSemanticSpaceRequest,
  SemanticEntityReference,
  SemanticSpaceDistanceRange,
  SemanticSpaceNeighbor,
  SemanticSpaceOrigin,
  SemanticSpacePoint,
  SemanticSpaceProjection,
  SearchResult,
} from "@brains/entity-service";
export {
  applyVisibilityToMarkdown,
  extractFromBrainsFromMarkdown,
  extractGroupsFromMarkdown,
  extractVisibilityFromMarkdown,
  BaseEntityAdapter,
  parseTypedFrontmatter,
  baseEntityParserSchema,
  baseEntitySchema,
  embeddingReadyChannel,
  embeddingReadyPayloadSchema,
  entityChangePayloadSchema,
  entityCreatedChannel,
  entityDeletedChannel,
  entityRenamedChannel,
  entityUpdatedChannel,
  fileTextReadChannel,
  type EmbeddingReadyPayload,
  type EntityChangePayload,
  type FileTextReadPayload,
  entityIdPathSchema,
  entityGroupingSchema,
  groupingSortSchema,
  groupingKeySchema,
  queryGroupingUsageSchema,
  groupingValueSchema,
  groupingSearchSchema,
  GROUPING_PAGE_LIMIT,
  GROUPING_MAX_PAGE_LIMIT,
  EntityWriteConflictError,
  canWriteVisibility,
  contentVisibilitySchema,
  emptyFrontmatterSchema,
  ENTITY_SYSTEM_FIELDS,
  internalFullScope,
  isVisibleWithinScope,
  permissionToVisibilityScope,
  scopedDerivedId,
  findEntityByIdentifier,
  resolveEntityOrError,
  generateMarkdownWithFrontmatter,
  isUnreadField,
  preserveSourceFrontmatter,
  getPublishBoundaryState,
  makesPublic,
  startingVisibility,
  startingVisibilityFrom,
  makingPublicRefusal,
  requiredUpdateActions,
  parseMarkdownWithFrontmatter,
  EntityValidationError,
  SemanticIndexingDisabledError,
  hasValidationIssues,
  isEntityValidationError,
  toEntityValidationError,
} from "@brains/entity-service";

// Data source infrastructure
export type {
  DataSource,
  DataSourceSchema,
  BaseDataSourceContext,
  PaginationInfo,
} from "@brains/entity-service";
export {
  findRelatedEntities,
  type RelatedEntitiesQuery,
  type RelatedEntity,
  type RelatedEntityReader,
} from "./service/related-entities";
export { paginationInfoSchema } from "@brains/entity-service";
export {
  notePeerContent,
  outsidePeerContent,
  peerContentRead,
  trackPeerContent,
} from "@brains/operation-context";
export { brainsBehind, readAsPeerBrain } from "@brains/entity-service";
// How first-party types store their files (docs/external-plugin-authoring.md, The stored format).
export {
  contentOfYamlFile,
  storedFileExtension,
  yamlFileOf,
  type StorageFormat,
} from "@brains/entity-service";

// Durable binary assets
export {
  assetRefSchema,
  base64AssetSource,
  computeAssetDigest,
  createAssetRef,
  getAssetDigest,
  parseAssetRef,
  readAssetBytes,
  type AssetOpener,
  type AssetRef,
  type AssetSource,
  type AssetStat,
  type StageAssetOptions,
  type StagedAsset,
} from "@brains/entity-service";

// ============================================================================
// Job System & Generation
// ============================================================================

export {
  BaseJobHandler,
  JobProgressEventSchema,
  jobProgressChannel,
} from "@brains/job-queue";
export type { JobHandler } from "@brains/job-queue";
export {
  BaseGenerationJobHandler,
  type GenerationJobHandlerConfig,
  type GeneratedContent,
  type GenericCoverImageRequest,
} from "./service/base-generation-job-handler";

export type {
  Batch,
  BatchOperation,
  BatchJobStatus,
  EnqueueJobRequest,
  JobContext,
  JobInfo,
  JobOptions,
  JobProgressEvent,
} from "@brains/job-queue";

// ============================================================================
// Templates & Content Generation
// ============================================================================

export type {
  Template,
  ComponentType,
  ViewTemplate,
  OutputFormat,
  MediaFormat,
  FormatComponents,
  UserPermissionLevel,
  PermissionLookupContext,
} from "@brains/templates";
export {
  createTemplate,
  toViewTemplate,
  OutputFormatSchema,
  PermissionService,
  UserPermissionLevelSchema,
  matchSpaceSelector,
} from "@brains/templates";

export type { ResolutionOptions } from "@brains/content-service";

// ============================================================================
// Communication & Messaging
// ============================================================================

export {
  AgentResponseSchema,
  ChatAttachmentSchema,
  ChatAttachmentSourceSchema,
  ChatContextSchema,
  PendingConfirmationSchema,
  TextChatAttachmentSchema,
  ActionsCardSchema,
  AttachmentCardDataSchema,
  AttachmentCardSchema,
  AttachmentCardSourceSchema,
  ChatActionSchema,
  EventChatActionSchema,
  PromptChatActionSchema,
  SourceCitationSchema,
  SourcesCardSchema,
  StructuredChatCardSchema,
  ToolApprovalCardSchema,
  ToolApprovalCardStateSchema,
  ToolResultDataSchema,
  type AgentResponse,
  type ChatAttachment,
  type ChatContext,
  type AgentNamespace,
  type ActionsCard,
  type AttachmentCard,
  type ChatAction,
  type EventChatAction,
  type PendingConfirmation,
  type PromptChatAction,
  type SourceCitation,
  type SourcesCard,
  type StructuredChatCard,
  type ToolApprovalCard,
  type ToolResultData,
} from "./contracts/agent";
export { AppInfoSchema, type AppInfo } from "./contracts/app-info";
export { toPublicAppInfo } from "./base/public-app-info";
export {
  publicHealthInfoSchema,
  toOperatorHealthInfo,
  toOperatorRuntimeReadiness,
  toPublicHealthInfo,
  toPublicOperationalStatus,
  toPublicRuntimeReadiness,
  type HealthCheckStatus,
  type OperatorDaemonHealth,
  type OperatorHealthInfo,
  type OperatorProjectionCircuitSignal,
  type OperatorRuntimeReadiness,
  type PublicHealthInfo,
  type PublicOperationalStatus,
  type PublicRuntimeReadiness,
} from "./contracts/public-health";
export {
  OperationalHealthRegistry,
  type IOperationalHealthRegistry,
  type OperationalHealthProvider,
} from "./operational-health-registry";
export {
  RuntimeHealthCheckSchema,
  RuntimeQueueSignalsSchema,
  RuntimeReadinessSchema,
  RuntimeResourceSignalsSchema,
  type RuntimeHealthCheck,
  type RuntimeProjectionCircuitSignal,
  type RuntimeProjectionSignals,
  type RuntimeQueueSignals,
  type RuntimeReadiness,
  type RuntimeResourceSignals,
  type RuntimeWorkerSignals,
} from "./contracts/runtime-health";
export {
  ConversationSchema,
  MessageSchema,
  type Conversation,
  type Message,
} from "./contracts/conversations";
export {
  AnchorProfileSchema,
  BrainCharacterSchema,
  type AnchorProfile,
  type BrainCharacter,
} from "./contracts/identity";
export {
  BaseMessageSchema,
  MessageResponseSchema,
  type BaseMessage,
  type MessageContext,
  type MessageResponse,
  type MessageWithPayload,
} from "./contracts/messaging";
export type {
  GetMessagesOptions,
  IConversationService,
} from "@brains/conversation-service";
export {
  CONVERSATION_GUEST_MESSAGE_ADDED_CHANNEL,
  CONVERSATION_MESSAGE_ADDED_CHANNEL,
  CONVERSATION_SOURCE_KIND,
  ANSWER_LEVEL_METADATA_KEY,
  GROUP_RECORDS_METADATA_KEY,
  coerceConversationMetadata,
  groupHeldMessageIds,
  groupRecordsOf,
  heldMessageIds,
  isFromSharedCopy,
  sharedContentBrains,
  sharedContentMetadata,
  isTeamReadableAnswer,
  conversationMessageActorSchema,
  conversationMessageMetadataSchema,
  conversationMessageSourceSchema,
  conversationGuestMessageAddedChannel,
  conversationMessageAddedChannel,
} from "@brains/conversation-service";
export type {
  ConversationGuestMessageAddedPayload,
  ConversationMessageActor,
  ConversationMessageAddedPayload,
} from "@brains/conversation-service";

export type {
  IAgentService,
  ToolCompletionEvent,
  ToolFailureEvent,
  ToolInvocationEvent,
} from "@brains/ai-service";
export {
  resolveTextProvider,
  toolCompletedChannel,
  toolFailedChannel,
  toolInvokingChannel,
} from "@brains/ai-service";

export type { IMessageBus } from "@brains/messaging-service";

export type { ContentFormatter } from "@brains/content-formatters";
export type { ProgressCallback } from "@brains/utils/progress";

// Message interface plugin (for CLI, Matrix, etc.)
export {
  MessageUploadContinuity,
  buildCoalescedInput,
  buildConfirmationResponseParts,
  buildMessageActorMetadata,
  buildMessageSourceMetadata,
  canReceiveNativeArtifactFile,
  collectDeniedArtifactCardIds,
  type CoalescedInputMessage,
  type CoalescedInputMetadata,
  type CoalescedInputResult,
  type EditMessageRequest,
  type MessageInterfaceOutput,
  type MessageActorInput,
  type MessageArtifactAccessInput,
  type MessageArtifactAccessResult,
  type MessageArtifactEntity,
  type MessageProgressDisplay,
  type MessageSourceInput,
  type MessageUploadAttachmentRestorer,
  type MessageUploadContinuityOptions,
  type MessageUploadConversationLoader,
  type SendMessageToChannelRequest,
  type SendMessageWithIdRequest,
  PendingApprovalTracker,
  parseConfirmationIntent,
  parseConfirmationResponse,
  routeConfirmationResponse,
  artifactStatusLabel,
  buildApprovalResultView,
  formatApprovalRequestText,
  getPendingApprovalCards,
  getResolvedApprovalCard,
  collectPendingApprovalIdsFromStoredMessages,
  collectUploadIdsFromStoredMessages,
  defaultMessageUploadFilename,
  formatArtifactDisplay,
  formatMessageProgressDisplay,
  formatByteSize,
  getArtifactEntityFilename,
  getConfirmationResultTitle,
  parseArtifactDataUrl,
  readArtifactContent,
  createArtifactResponse,
  type ArtifactContent,
  type StoredArtifact,
  resolveArtifactEntityRefFromCard,
  resolveArtifactEntityRefFromUrl,
  formatConfirmationResult,
  formatContentDispositionHeader,
  userContentResponseHeaders,
  formatToolStatusLabel,
  formatPendingConfirmationHelp,
  formatPendingConfirmationsFallback,
  formatStructuredCardFallback,
  formatStructuredOutputSummary,
  buildResponsePlan,
  getArtifactCardState,
  chatAttachmentFromUpload,
  getMessageUploadKind,
  type ResponsePlan,
  type ResponseRenderDirective,
  type AttachmentChatCard,
  type SupplementalChatCard,
  type ToolApprovalChatCard,
  getToolStatusDisplay,
  getToolStatusKey,
  getStoredAttachmentCards,
  getStoredMessageAttachments,
  getStoredMessageCards,
  isLikelyUtf8Text,
  narrowArtifactJobStatus,
  isMessageUploadDeclaredSizeAllowed,
  isMessageUploadSizeAllowed,
  isTextUploadSizeAllowed,
  isUploadableBinaryFile,
  isUploadableTextFile,
  messageBinaryUploadAccept,
  messageTextUploadAccept,
  messageTextUploadMaxBytes,
  messageUploadAccept,
  messageUploadLargestMaxBytes,
  messageUploadMaxBytes,
  messageUploadMaxBytesFor,
  messageVideoUploadMaxBytes,
  normalizeMessageUploadMediaType,
  normalizeTextUploadMediaType,
  parseStoredMessageMetadata,
  redactUploadRefs,
  redactUploadRefsInRecord,
  redactUploadRefsInStructuredCard,
  resolveMessageArtifactAccess,
  sanitizeUploadFilename,
  urlCaptureConfigSchema,
  captureUrlViaAgent,
  extractCaptureableUrls,
  type LinkCaptureHost,
  channelActorRef,
  resolveChannelIdentity,
  type ChannelIdentity,
  type ChannelIdentityAccess,
  type ChannelPermissionLookup,
  validateMessageUpload,
  validateTextUpload,
  type ArtifactCardState,
  type ArtifactDisplay,
  type ArtifactEntityRef,
  type ArtifactEntityType,
  type ArtifactJobStatus,
  type ApprovalResolution,
  type ApprovalResultView,
  type ConfirmationDecision,
  type ConfirmationResultDisplay,
  type ConfirmationResultInput,
  type ConfirmationResultVariant,
  type ConfirmationRouteInput,
  type ConfirmationRouteResult,
  type ConfirmationResponseParts,
  type ConfirmationResponsePartsInput,
  type ContentDispositionInput,
  type ContentDispositionType,
  type InvalidUpload,
  type MessageUploadPolicyErrorCode,
  type MessageUploadValidationResult,
  type PendingApprovalMessageLoader,
  type PendingApprovalTrackerOptions,
  type ParsedArtifactDataUrl,
  type SelectPriorUploadsInput,
  type StoredMessageAttachment,
  type StructuredCardFallbackOptions,
  type TextUploadValidationResult,
  type ValidatedFileUpload,
  type ValidatedMessageUpload,
  type ValidatedTextUpload,
  type ValidateUploadInput,
  type ToolActivityEvent,
  type ToolActivityEventType,
  type ToolStatusDisplay,
  type ToolStatusState,
  type ToolStatusUpdate,
} from "./message-interface";

// ============================================================================
// Tools & Utilities
// ============================================================================

export {
  createTool,
  createResource,
  toolSuccess,
  toolError,
  toolResultSchema,
  type ToolResult,
  type ToolErrorResult,
} from "@brains/mcp-service";

export { ensureUniqueTitle } from "./service/create-entity-with-unique-title";
export {
  readSourceMaterial,
  type SourceMaterial,
  type SourceMaterialRequest,
} from "./entity/source-material";
export {
  checkEntityText,
  continueWithEntityText,
  entityTextError,
  entityTextRefusal,
  readEntityText,
  statedDateSchema,
  type EntityText,
  type EntityTextQuestion,
  type EntityTextResult,
  type ReadEntityTextOptions,
} from "./entity/create-from-text";
// First-party entity callbacks reach their call's internal runtime here;
// the public contexts never name it.
export {
  entityRuntime,
  uniqueTitleContext,
  type AnyEntityReads,
  type EntityRuntime,
  type EntityRuntimeAttachments,
  type EntityRuntimeAssets,
  type EntityRuntimeIdentity,
  type EntityRuntimeImages,
  type EntityCreateCaller,
  type EvalGenerationOptions,
  type EvalGenerationProgress,
  type EvalGenerationResult,
} from "./entity/entity-runtime";
export {
  type OrdinaryCreateDocument,
  type OrdinaryCreateOptions,
  type QueuedCreate,
  type QueuedAttribution,
  type QueuedPlaceholder,
  type StoredCreate,
} from "./entity/entity-create-resolutions";
export {
  contractJob,
  answering,
  entityAnswer,
  type EntityAnswerContext,
  type EntityAnswerDeclaration,
} from "./entity/entity-contract-answers";
export {
  restatingMetadata,
  withBodyTemplate,
  withFolderTitles,
  withDisplayTitle,
  withPersistValidator,
  type RecordPersistValidator,
  withPublishedStatuses,
  withUnpublishedStatuses,
  withUnpublishedDashboardReads,
  type RecordDisplayTitle,
  withUrlRoute,
  withFrontmatterSchema,
  type RestateMetadata,
  type FolderTitles,
} from "./entity/entity-definition-marks";
export {
  storedDocumentCodec,
  readingStoredDocument,
  bodyUnderHeader,
  type StoredDocument,
  storedFormCodec,
  bodyFieldsCodec,
  leadAndSections,
} from "./entity/stored-document-codecs";
export {
  afterGeneration,
  type GenerationOutcome,
  type GenerationOutcomeContext,
  type GenerationStep,
} from "./entity/generation-outcome";
export {
  loggedProvider,
  type PublishProviderRuntime,
} from "./entity/logged-provider";
// First-party services converted from a class reach what the public
// service contract does not offer here.
export { withOwnedDataSources } from "./public/service-definition";
export {
  firstPartyJobHandler,
  withAuthAuthority,
  withJobHandlers,
  withStartupImport,
  withStaticSiteOutput,
  withApiRoutes,
  type FirstPartyJobCall,
  type FirstPartyJobHandler,
} from "./service/first-party-service";
export { firstPartyTool } from "./service/first-party-tool";
export {
  hasPermission,
  serviceRuntime,
  type ServiceListenHandler,
  type ServiceListenMode,
  type ServiceListenOptions,
  type ServiceRuntime,
} from "./service/service-runtime";
export { type ClaimedSystemType } from "./service/claimed-system-types";
export {
  type ClassRuntimeState,
  type ClassRuntimeStateStore,
  type ServiceConversations,
  type ServiceEntityMutations,
  type ServiceCorpusReads,
  type ServiceDashboardWidget,
  type ServiceInteraction,
  type ServiceAI,
  type ServiceStudio,
  type ServiceToolCall,
  type ServiceDataSourceDeclaration,
  type ServiceDataSourceOptions,
  type ServiceEntityReads,
  type ServiceClassJobs,
  type ServiceClassMessaging,
  type ServicePermissions,
  type ServiceAttachments,
  type ServiceAtprotoProjections,
  type ServiceTemplateOptions,
  type ServiceViews,
  type ServiceEntityWrites,
  type ServiceGitBroker,
  type ServiceGroupings,
  type ServiceGroupingReads,
  type ServiceAccountSettingsRegistry,
  type ServiceIdentity,
} from "./service/service-runtime-namespaces";
export {
  type ServiceEntityShapes,
  type StoredBodyFields,
  type TemplateFields,
} from "./service/service-entity-shapes";
export {
  classEntityServiceOf,
  type ServiceClassEntityService,
} from "./service/class-entity-service";
export { viewerEntityReads } from "./operator/viewer-entity-reads";
export type {
  ServiceEntityMirror,
  ServiceEntityMirrorClient,
} from "./service/entity-mirror";
// First-party interfaces converted from a class reach what the public
// interface contract does not offer here.
export {
  interfaceRuntime,
  type InterfaceMessages,
  type InterfaceRuntime,
} from "./interface/interface-runtime";
export {
  withAnswers,
  withChannels,
  withDaemon,
  withMessageTransport,
  withProtocolPlugin,
  withTools,
  withWebRoutes,
  type FirstPartyChannel,
  type FirstPartyChannelsContext,
  type FirstPartyDaemon,
  type FirstPartySlotContext,
  type MessageTransport,
  type MessageTransportEdit,
  type MessageTransportSend,
} from "./interface/first-party-interface";

export { SerialQueue } from "./service/serial-queue";
export { SerializedStatusStore } from "./service/serialized-status-store";
export type { SerializedStatusStoreOptions } from "./service/serialized-status-store";

export { createId } from "@brains/utils/id";

// ============================================================================
// Routing & Navigation (Site Builder)
// ============================================================================

export type {
  RouteDefinition,
  RouteDefinitionInput,
  SectionDefinition,
  NavigationItem,
  NavigationSlot,
  EntityDisplayEntry,
  FeedItem,
} from "@brains/site-composition";
export type { AtprotoBlobRef, AtprotoLexicon } from "@brains/atproto-contracts";
export type {
  WebRouteDefinition,
  RegisteredWebRoute,
  WebRouteMethod,
  WebRouteHandler,
  WebRouteTransportContext,
  WebRouteMatch,
  JsonResponseInit,
} from "./types/web-routes";
export {
  jsonResponse,
  SitePageResponse,
  SITE_SLOT_ATTRIBUTE,
  findRouteByRole,
  type SitePageSlot,
} from "./types/web-routes";
export {
  DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
  assertStudioWorkspaceAdmin,
  type StudioAttentionItem,
  type StudioPaletteAction,
  type StudioWorkspaceActor,
  type StudioWorkspaceAttentionProvider,
  type StudioWorkspaceAlias,
  type StudioWorkspaceOpens,
  type StudioWorkspaceDescriptor,
  type StudioWorkspaceRegistration,
  type StudioWorkspaceRegistrationResult,
  type StudioWorkspaceRendererName,
  type StudioWorkspaceUnregistration,
  STUDIO_SECTIONS,
  type StudioSection,
} from "./types/studio-workspace";
export {
  dashboardDigestLineSchema,
  dashboardWidgetRegisterContract,
  dashboardWidgetUnregisterContract,
} from "./contracts/dashboard-widget-contracts";
export {
  studioOverviewContributionSchema,
  studioOverviewContributionRegisterContract,
  studioOverviewContributionUnregisterContract,
} from "./contracts/studio-overview-contracts";
export {
  studioAttentionItemSchema,
  studioPaletteActionSchema,
  studioWorkspaceRegistrationSchema,
  type StudioWorkspaceAgentAction,
  type StudioWorkspaceAgentConfirmation,
  type StudioWorkspaceAgentSurface,
} from "./contracts/studio-workspace-contracts";
export {
  DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
  type DashboardDigestLine,
  type DashboardWidgetProviderContext,
  type DashboardWidgetRegistration,
  type DashboardWidgetRenderer,
  type StudioOverviewContributionRegistration,
  type StudioOverviewContributionUnregistration,
  type IDashboardNamespace,
} from "./base/dashboard-namespace";
export { createBuiltInStudioWorkspaceRegistration } from "./operator/built-in-studio-workspace";
export {
  StudioWorkspaceRegistry,
  type StoredStudioWorkspace,
  type StudioPaletteWorkspaceAction,
  type StudioWorkspaceAttention,
  type StudioWorkspaceHost,
} from "./operator/studio-workspace-registry";
export { registerBuiltInDashboardWidget } from "./operator/dashboard-widget-runtime";
export {
  safeParseRuntimeStudioOperatorView,
  safeParseRuntimeDashboardWidgetData,
  type RuntimeStudioOperatorBlock,
  type RuntimeStudioOperatorRegionBlock,
  type RuntimeStudioOperatorCardBlock,
  type RuntimeStudioOperatorColumnsBlock,
  type RuntimeStudioOperatorViewStatus,
  type RuntimeStudioOperatorViewFact,
  type RuntimeStudioOperatorDetailBlock,
  type RuntimeStudioOperatorPanelBlock,
  type RuntimeStudioOperatorView,
  type RuntimeStudioWorkspaceData,
  type RuntimeDashboardOperatorPanelBlock,
  type RuntimeDashboardOperatorView,
  type RuntimeDashboardWidgetData,
  type RuntimeOperatorActionControl,
  type RuntimeWorkspaceActionForm,
  type RuntimeWorkspaceActionFormField,
  type RuntimeWorkspaceActionResult,
  type RuntimeWorkspaceActionResultField,
  type RuntimeOperatorLaunchIntent,
  type RuntimeOperatorLinkTarget,
  type RuntimeOperatorScalar,
  type RuntimePreparedConfirmation,
} from "./operator/operator-view-runtime";
export {
  RouteDefinitionSchema,
  NavigationSlots,
  RegisterRoutesPayloadSchema,
} from "@brains/site-composition";

export type {
  ApiRouteDefinition,
  RegisteredApiRoute,
} from "./types/api-routes";
// ============================================================================
// Identity & Configuration
// ============================================================================

export {
  basePluginConfigSchema,
  isPluginConfigValidationError,
  isMissingPluginConfig,
  PluginConfigValidationError,
  type PluginConfig,
  type PluginConfigInput,
  type PluginConfigSchema,
  type PluginConfigValidationIssue,
} from "./config";

export type {
  AnchorProfileKind,
  IAnchorProfileService,
  ProfileCategory,
  ProfileKindDefinition,
  ProfileKindLabels,
  ResolvedProfileKind,
  ResolvedProfileSelection,
} from "@brains/identity-service";
export {
  AnchorProfileService,
  anchorProfileBodySchema,
  anchorProfileKindSchema,
  brainCharacterBodySchema,
  readAnchorProfileDocument,
  readBrainCharacterDocument,
} from "@brains/identity-service";

// ============================================================================
// A2A Agent Card Schema
// ============================================================================
export {
  ANCHOR_EXTENSION_URI,
  agentCardSchema,
  agentCardSkillSchema,
  anchorExtensionParamsSchema,
  parseAgentCard,
  type AnchorExtensionProfile,
  type ParsedAgentCard,
} from "./a2a/agent-card-schema";
export {
  DEFAULT_AGENT_CARD_TIMEOUT_MS,
  fetchVerifiedAgentCard,
  isEndpointRefusal,
  type AgentCardRefusalReason,
  type FetchVerifiedAgentCardOptions,
  type VerifiedAgentCard,
} from "./a2a/fetch-verified-agent-card";
export { skillDataSchema, type SkillData } from "./a2a/skill-data-schema";
export {
  agentBodySchema,
  agentBodySkillSchema,
  formatAgentBody,
  parseAgentBody,
  type AgentBody,
  type AgentBodySkill,
} from "./a2a/agent-body";
export {
  listSharedCardSkills,
  type IPublicSkillsNamespace,
  type PublicSkill,
} from "./a2a/public-skills";

// ============================================================================
// System Integration (Daemons, Interface Plugins)
// ============================================================================

export type {
  Daemon,
  DaemonHealth,
  DaemonInfo,
  DaemonStatusInfo,
  IDaemonRegistry,
} from "./manager/daemon-types";

// ============================================================================
// Plugin Management (for shell core)
// ============================================================================

export { PluginManager } from "./manager";

// Error handling
export { FatalPluginConfigurationError, PluginError } from "./errors";
export {
  deriveConsoleSurfaces,
  type ConsoleSurface,
  type SurfacePermissionLevel,
} from "./console-surfaces";

export {
  AgentCapabilityRegistry,
  type AgentCapabilityEntry,
} from "./agent-capability-registry";
export { createAgentCapabilityTools } from "./service/agent-capability-tools";
export {
  defineAgentCapability,
  type AgentCapability,
  analytics,
  connections,
  transition,
  capacityDetail,
} from "./operator/agent-capability";
export { AnalyticsRegistry } from "./analytics-registry";
export type {
  IAnalyticsRegistry,
  RunAnalyticsReportRequest,
} from "./analytics-registry";
export { defineAnalyticsReport } from "./contracts/analytics";
export type {
  AnalyticsReportContext,
  AnalyticsReportDefinition,
} from "./contracts/analytics";

// ============================================================================
export {
  ConnectionRefusedError,
  OwnerConnection,
  ownerRoutes,
} from "./internal/owner-connection";
export {
  ownerCapability,
  type OwnerCapability,
} from "./internal/owner-capability";

// HTTP: the brain's origin and same-origin guards for browser routes
// ============================================================================
export {
  isLoopbackIssuer,
  isSameOriginRequest,
  issuerFromRequest,
  normalizeIssuer,
  requireSameOriginJson,
  requireSameOriginRequest,
} from "./http/same-origin";
export { normalizeSameOriginPath } from "./http/same-origin-path";

// Entity id paths, link fields and tool confirmations plugins build with.
export { decodeEntityIdPath, encodeEntityIdPath } from "@brains/entity-service";
export { renderedLinkFields, viewLinkFields } from "@brains/templates";
export {
  ConfirmationArgsStore,
  ToolVisibilitySchema,
  createConfirmationGate,
  type ConfirmationGate,
  type ToolExecuteRequest,
} from "@brains/mcp-service";
