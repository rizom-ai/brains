export type {
  LayoutTemplate,
  NonLayoutTemplate,
  Template,
  TemplateInput,
  ComponentType,
  FormatComponents,
  MediaFormat,
  RuntimeScript,
  TemplateDataSchema,
} from "@brains/template-definitions";
export {
  TemplateSchema,
  createTypedComponent,
  createTemplate,
  renderedLinkFields,
  templateRenderers,
  viewLinkFields,
} from "@brains/template-definitions";
export { InMemoryTemplateRegistry } from "./registry";
export type { TemplateRegistry } from "./registry";
export { TemplateCapabilities } from "./capabilities";

// Permission (merged from @brains/permission-service)
export {
  PermissionService,
  UserPermissionLevelSchema,
  EntityActionSchema,
  EntityActionRequiredLevelSchema,
  entityActionPolicyRuleSchema,
  entityActionPolicyConfigSchema,
  groupActionPolicyRuleSchema,
  groupActionPolicyConfigSchema,
  mergeGroupActions,
  normalizeGroupName,
  EntityActionPermissionError,
} from "./permission-service";
export type {
  UserPermissionLevel,
  EntityAction,
  EntityActionRequiredLevel,
  EntityActionPolicyRule,
  EntityActionPolicyRuleInput,
  EntityActionPolicyConfig,
  EntityActionPolicyConfigInput,
  EntityActionPolicyEntry,
  EntityActionPolicy,
  GroupActionPolicyRule,
  GroupActionPolicyConfig,
  GroupActionPolicyConfigInput,
  ConfiguredPrincipalSeeds,
  PermissionConfig,
  PermissionRule,
  PermissionRuleInput,
  PermissionLookupContext,
  PermissionServiceOptions,
  WithVisibility,
} from "./permission-service";
export { matchSpaceSelector } from "./space-selector";

// Render service (merged from @brains/render-service)
export { RenderService, toViewTemplate } from "./render-service";
export type {
  ViewTemplate,
  ViewTemplateRegistry,
  WebRenderer,
  ImageRenderer,
  PdfRenderer,
  MediaRenderer,
  Renderer,
  OutputFormat,
  SiteBuilder,
  SiteBuilderOptions,
  BuildResult,
  SiteContentEntityType,
} from "./render-types";
export {
  ViewTemplateSchema,
  OutputFormatSchema,
  SiteBuilderOptionsSchema,
  BuildResultSchema,
  SiteContentEntityTypeSchema,
} from "./render-types";
