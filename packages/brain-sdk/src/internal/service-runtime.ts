/**
 * Internal, first-party only: what a first-party service converted from a
 * class needs and the public service contract does not offer, reached with
 * `serviceRuntime(context)` on a slot context the brain built, tools that
 * keep snake-case names, the system, entity and conversation channels such a
 * service hears, and the shapes of what its runtime reads and composes: the
 * runtime state its class stored, the shell's identity records and profile
 * kinds, the Inbox sources and their items, a list tool's output and a
 * Studio workspace it composes, and what its class declared beside the
 * definition, as written (`withTools`, `withJobHandlers`,
 * `withStaticSiteOutput`, `withApiRoutes`). No public entry exports this
 * module.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-service-runtime).
 */

export {
  firstPartyTool,
  serviceRuntime,
  type ClaimedSystemType,
  type ClassRuntimeState,
  type ClassRuntimeStateStore,
  type ServiceConversations,
  type ServiceEntityMutations,
  type ServiceCorpusReads,
  type ServiceAI,
  type ServiceClassJobs,
  type ServiceClassMessaging,
  type ServicePermissions,
  type ServiceAttachments,
  type ServiceAtprotoProjections,
  type ServiceStudio,
  type ServiceDataSourceDeclaration,
  type ServiceEntityReads,
  type ServiceEntityShapes,
  type StoredBodyFields,
  type TemplateFields,
  type ServiceEntityWrites,
  type ServiceGroupings,
  type ServiceGroupingReads,
  type ServiceAccountSettingsRegistry,
  type AccountSettingsRegistration,
  type ServiceIdentity,
  type ServiceRuntime,
  classEntityServiceOf,
  type ServiceClassEntityService,
  viewerEntityReads,
  type ServiceEntityMirror,
  type ServiceEntityMirrorClient,
} from "@brains/plugins";
export {
  firstPartyJobHandler,
  withJobHandlers,
  withStartupImport,
  withOwnedDataSources,
  withStaticSiteOutput,
  withApiRoutes,
  withWebRoutes,
  withTools,
  type FirstPartyJobHandler,
} from "@brains/plugins";
export {
  internalFullScope,
  ConnectionRefusedError,
  OwnerConnection,
  ownerRoutes,
  ownerCapability,
  type OwnerCapability,
} from "@brains/plugins";
// Durable binary assets: a service serves or stages bytes only for a record
// it read at the caller's scope, never for a bare reference.
export {
  assetRefSchema,
  base64AssetSource,
  computeAssetDigest,
  getAssetDigest,
  parseAssetRef,
  readAssetBytes,
  type AssetOpener,
  type AssetRef,
  type AssetSource,
  type StageAssetOptions,
  type StagedAsset,
} from "@brains/plugins";
export type { AuthBackend, ContentVisibility, Sealer } from "@brains/plugins";
export {
  SYSTEM_CHANNELS,
  entitiesRestatedChannel,
  type EntitiesRestated,
  entityCreatedChannel,
  entityDeletedChannel,
  entityRenamedChannel,
  entityUpdatedChannel,
  fileTextReadChannel,
  type FileTextReadPayload,
  initialSyncCompletedChannel,
  conversationMessageAddedChannel,
  type ConversationMessageAddedPayload,
  type EntityChangePayload,
} from "@brains/plugins";
export {
  anchorProfileBodySchema,
  brainCharacterBodySchema,
  readAnchorProfileDocument,
  readBrainCharacterDocument,
  type BrainCharacter,
  type ProfileCategory,
  type ProfileKindDefinition,
} from "@brains/plugins";
export {
  inboxContactSchema,
  inboxFacetsSchema,
  inboxIdSchema,
  inboxItemDetailSchema,
  inboxItemIdSchema,
  inboxItemSchema,
  inboxSourceDescriptorSchema,
  inboxSourceMetadataSchema,
  inboxUrgencySchema,
  resolvedInboxFollowUpSchema,
  type InboxFacets,
  type InboxSource,
  type InboxSourceMetadata,
} from "@brains/plugins";
export { normalizeSameOriginPath } from "@brains/plugins";
export {
  DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
  type RuntimeOperatorActionControl,
  type RuntimeStudioOperatorBlock,
  type RuntimeStudioOperatorPanelBlock,
  type RuntimeStudioOperatorRegionBlock,
  type RuntimeStudioWorkspaceData,
  type StudioWorkspaceActor,
  type StudioWorkspaceAgentAction,
  type StudioWorkspaceAgentConfirmation,
  type StudioWorkspaceAgentSurface,
} from "@brains/plugins";
export {
  StudioWorkspaceRegistry,
  type StoredStudioWorkspace,
  type StudioPaletteWorkspaceAction,
  type StudioWorkspaceAttention,
  type StudioWorkspaceHost,
} from "@brains/plugins";
export {
  assertStudioWorkspaceAdmin,
  studioAttentionItemSchema,
  studioWorkspaceRegistrationSchema,
  studioOverviewContributionRegisterContract,
  studioOverviewContributionSchema,
  studioOverviewContributionUnregisterContract,
  type StudioAttentionItem,
  type StudioWorkspaceAttentionProvider,
  type StudioWorkspaceDescriptor,
  type StudioWorkspaceRegistration,
  type StudioOverviewContributionRegistration,
  type StudioOverviewContributionUnregistration,
} from "@brains/plugins";
export {
  DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
  dashboardDigestLineSchema,
  dashboardWidgetRegisterContract,
  dashboardWidgetUnregisterContract,
  safeParseRuntimeDashboardWidgetData,
  type DashboardDigestLine,
  type DashboardWidgetProviderContext,
  type DashboardWidgetRenderer,
  type RuntimeDashboardOperatorPanelBlock,
  type RuntimeDashboardOperatorView,
  type RuntimeDashboardWidgetData,
  type RuntimeOperatorLaunchIntent,
  type RuntimeOperatorLinkTarget,
  type RuntimeStudioOperatorCardBlock,
  type RuntimeStudioOperatorView,
  type RuntimeStudioOperatorViewFact,
  type RuntimeStudioOperatorViewStatus,
} from "@brains/plugins";
export {
  defineAnalyticsReport,
  type AnalyticsReportContext,
  type AnalyticsReportDefinition,
} from "@brains/plugins";
export {
  inboxActorSchema,
  inboxItemListSchema,
  type ChannelDeliveryProvider,
  type MessageResponse,
} from "@brains/plugins";
export type {
  AppInfo,
  EntityCount,
  InitialSyncOutcome,
  InteractionInfo,
  RuntimeHealthCheck,
} from "@brains/plugins";
export type {
  ApiRouteDefinition,
  BatchOperation,
  EnqueueJobRequest,
  JobInfo,
} from "@brains/plugins";
export {
  createTool,
  toolError,
  toolSuccess,
  type Tool,
  type ToolContext,
  type ToolResponse,
  type ToolResult,
} from "@brains/plugins";
export {
  DEFAULT_AGENT_CARD_TIMEOUT_MS,
  anchorProfileKindSchema,
  fetchVerifiedAgentCard,
  formatAgentBody,
  isEndpointRefusal,
  parseAgentBody,
  type AnchorProfileKind,
  type ParsedAgentCard,
  type SemanticSpaceNeighbor,
  type SemanticSpacePoint,
} from "@brains/plugins";
export {
  skillDataSchema,
  type AgentBody,
  type SkillData,
} from "@brains/plugins";
export {
  conversationMessageMetadataSchema,
  groupHeldMessageIds,
  isFromSharedCopy,
  jobProgressChannel,
  matchSpaceSelector,
  brainsBehind,
  notePeerContent,
  outsidePeerContent,
  trackPeerContent,
  permissionToVisibilityScope,
  type Conversation,
  type ConversationMessageActor,
  type JobProgressEvent,
} from "@brains/plugins";
export {
  SemanticIndexingDisabledError,
  isVisibleWithinScope,
  scopedDerivedId,
  type ListEntitiesRequest,
  type ProjectionSourceRole,
  type SearchResult,
} from "@brains/plugins";
export {
  UserPermissionLevelSchema,
  conversationGuestMessageAddedChannel,
  embeddingReadyChannel,
  findNearestEntity,
  waitForEmbeddingsToDrain,
  type InboxAction,
  type InboxActor,
  type InboxItem,
  type InboxItemDetail,
  type Message,
} from "@brains/plugins";
export { findRelatedEntities } from "@brains/plugins";
export {
  ConfirmationArgsStore,
  PluginConfigValidationError,
  createConfirmationGate,
  type ConfirmationGate,
  SerialQueue,
  SerializedStatusStore,
  createAdminListTool,
  type ListToolOutput,
  hasPermission,
} from "@brains/plugins";
// The runtime state a shared library's own stores are kept in.
export type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/plugins";
// The operator surfaces' remaining shapes, as the shared React views draw them.
export type {
  RuntimeOperatorScalar,
  RuntimePreparedConfirmation,
} from "@brains/plugins";
// What a shared site library's data sources read the build and routes by.
export type {
  BaseDataSourceContext,
  IWebRoutesNamespace,
} from "@brains/plugins";
// The scheduler a content pipeline runs its publish and generation schedules on.
export {
  BunSchedulerBackend,
  type ScheduledJob,
  type SchedulerBackend,
} from "@brains/scheduler";
