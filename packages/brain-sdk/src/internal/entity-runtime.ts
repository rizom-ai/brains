/**
 * Internal, first-party only: runtime capabilities a first-party entity
 * definition reaches from the callback context it was handed, through
 * `entityRuntime(context)`, the entity-text helpers its create routes
 * read a writer's text with, and the stored record, its parser schema, the
 * markdown frontmatter codec and the validation error its codecs and
 * imports read and write it with. No public entry exports this module; the
 * public context types never name what it reaches.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-entity-runtime).
 */

export { EntityActionPermissionError } from "@brains/templates";
export {
  answering,
  contractJob,
  entityAnswer,
  ensureUniqueTitle,
  readSourceMaterial,
  entityRuntime,
  uniqueTitleContext,
  restatingMetadata,
  withBodyTemplate,
  withFolderTitles,
  withDisplayTitle,
  withPersistValidator,
  withPublishedStatuses,
  withUnpublishedStatuses,
  withUnpublishedDashboardReads,
  withUrlRoute,
  storedDocumentCodec,
  readingStoredDocument,
  slugStatingFrontmatter,
  slugStatingMetadata,
  bodyUnderHeader,
  type StoredDocument,
  withFrontmatterSchema,
  storedFormCodec,
  bodyFieldsCodec,
  leadAndSections,
  contentOfYamlFile,
  yamlFileOf,
  afterGeneration,
  loggedProvider,
  type PublishProviderRuntime,
  type AnyEntityReads,
  type SourceMaterial,
  type SourceMaterialRequest,
  type EntityRuntime,
  type EntityRuntimeAttachments,
  type EntityRuntimeAssets,
  type EntityRuntimeIdentity,
  type EntityRuntimeImages,
  type OrdinaryCreateDocument,
  type OrdinaryCreateOptions,
  type QueuedCreate,
  type GenerationOutcome,
  type GenerationOutcomeContext,
  type EntityCreateCaller,
  type QueuedPlaceholder,
} from "@brains/plugins";
export {
  checkEntityText,
  entityTextError,
  entityTextRefusal,
  readEntityText,
  statedDateSchema,
  uploadTitle,
  type EntityTextResult,
} from "@brains/plugins";
export {
  EntityValidationError,
  baseEntityParserSchema,
  generateMarkdownWithFrontmatter,
  isTextUploadMediaType,
  parseMarkdownWithFrontmatter,
  parseTypedFrontmatter,
  type BaseEntity,
  type ResolvedRuntimeUpload,
} from "@brains/plugins";
export {
  baseEntitySchema,
  canWriteVisibility,
  extractFromBrainsFromMarkdown,
  extractGroupsFromMarkdown,
  isVisibleWithinScope,
  decodeEntityIdPath,
  encodeEntityIdPath,
  entityIdPathSchema,
  entityTypeClassificationSchema,
  findEntityByIdentifier,
  getPublishBoundaryState,
  makesPublic,
  startingVisibility,
  startingVisibilityFrom,
  makingPublicRefusal,
  requiredUpdateActions,
  isEntityValidationError,
  isUnreadField,
  preserveSourceFrontmatter,
  EntityWriteConflictError,
  type EntityIdPath,
  type EntityIdPathInput,
  type EntitySchema,
  type GetEntityRequest,
} from "@brains/plugins";
export {
  GROUPING_MAX_PAGE_LIMIT,
  GROUPING_PAGE_LIMIT,
  entityGroupingSchema,
  groupingKeySchema,
  groupingSearchSchema,
  groupingSortSchema,
  groupingValueSchema,
  isGroupingContributor,
  queryGroupingUsageSchema,
  type EntityGrouping,
  type EntityGroupingUsage,
} from "@brains/plugins";
// What a shared library's own adapter and writes are built with.
export {
  ENTITY_SYSTEM_FIELDS,
  type EntityAdapter,
  type ICoreEntityService,
  type IEntityService,
} from "@brains/plugins";
// The asset-backed record's bytes, as `entityRuntime(context).assets` stages and reads them.
export type {
  AssetRef,
  AssetSource,
  StageAssetOptions,
  StagedAsset,
} from "@brains/plugins";
export {
  editableFieldsOf,
  entityTitle,
  generateFrontmatter,
  generationMachine,
  generationState,
  heldFromPublic,
} from "@brains/entity-service";
// The people groups a record is kept for, and who may change them.
export {
  canWriteGroups,
  entityGroupsSchema,
  groupsAtVisibility,
  readFromBrains,
  sameBrains,
  sameGroups,
} from "@brains/contracts";
// Whether a write hands in a body or the whole document.
export { supersessionFields, type EntityContentForm } from "@brains/contracts";
