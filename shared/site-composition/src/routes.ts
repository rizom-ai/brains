import { defineBusContract, type BusContract } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { languageTagSchema, routeTranslationSchema } from "@rizom/site";
export {
  entityDisplaySchema,
  languagePath,
  languageTagSchema,
  routeTranslationSchema,
  siteLayoutCopySchema,
  type SiteLayoutCopy,
} from "@rizom/site";
import type {
  NavigationItem,
  NavigationMetadata,
  NavigationMetadataInput,
  RouteDefinition,
  RouteDefinitionInput,
  RouteSectionDefinition as SectionDefinition,
  SectionDefinitionInput,
} from "@rizom/site";

export type {
  EntityDisplayEntry,
  NavigationItem,
  NavigationMetadata,
  NavigationMetadataInput,
  NavigationSlot,
  RouteDefinition,
  RouteDefinitionInput,
  RouteSectionDefinition as SectionDefinition,
  SectionDefinitionInput,
  RouteTranslation,
  SiteAlternate,
} from "@rizom/site";

/** Section definition schema for site routes. */
export const SectionDefinitionSchema: z.ZodObject<{
  id: z.ZodString;
  template: z.ZodString;
  content: z.ZodOptional<z.ZodUnknown>;
  dataQuery: z.ZodOptional<
    z.ZodObject<
      {
        entityType: z.ZodOptional<z.ZodString>;
        template: z.ZodOptional<z.ZodString>;
        query: z.ZodOptional<
          z.ZodObject<
            {
              id: z.ZodOptional<z.ZodString>;
              limit: z.ZodOptional<z.ZodNumber>;
              offset: z.ZodOptional<z.ZodNumber>;
            },
            z.core.$loose
          >
        >;
      },
      z.core.$loose
    >
  >;
  order: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  id: z.string(),
  template: z.string(),
  content: z.unknown().optional(),
  dataQuery: z
    .looseObject({
      entityType: z.string().optional(),
      template: z.string().optional(),
      query: z
        .looseObject({
          id: z.string().optional(),
          limit: z.number().optional(),
          offset: z.number().optional(),
        })
        .optional(),
    })
    .optional(),
  order: z.number().optional(),
});

/** Navigation slot types. */
export const NavigationSlots = ["primary", "secondary"] as const;

/** Navigation metadata schema for route definitions. */
export const NavigationMetadataSchema: z.ZodOptional<
  z.ZodObject<{
    show: z.ZodDefault<z.ZodBoolean>;
    label: z.ZodOptional<z.ZodString>;
    slot: z.ZodDefault<
      z.ZodEnum<{ primary: "primary"; secondary: "secondary" }>
    >;
    priority: z.ZodDefault<z.ZodNumber>;
  }>
> = z
  .object({
    show: z.boolean().default(false),
    label: z.string().optional(),
    slot: z.enum(NavigationSlots).default("primary"),
    priority: z.number().min(0).max(100).default(50),
  })
  .optional();

/** Route definition schema. */
export const RouteDefinitionSchema: z.ZodObject<{
  id: z.ZodString;
  path: z.ZodString;
  title: z.ZodDefault<z.ZodString>;
  pageLabel: z.ZodOptional<z.ZodString>;
  description: z.ZodDefault<z.ZodString>;
  sections: z.ZodDefault<z.ZodArray<typeof SectionDefinitionSchema>>;
  layout: z.ZodDefault<z.ZodString>;
  fullscreen: z.ZodOptional<z.ZodBoolean>;
  pluginId: z.ZodOptional<z.ZodString>;
  sourceEntityType: z.ZodOptional<z.ZodString>;
  sourceEntityId: z.ZodOptional<z.ZodString>;
  external: z.ZodOptional<z.ZodBoolean>;
  navigation: typeof NavigationMetadataSchema;
  translations: z.ZodOptional<
    z.ZodRecord<typeof languageTagSchema, typeof routeTranslationSchema>
  >;
  languages: z.ZodOptional<z.ZodArray<typeof languageTagSchema>>;
  copy: z.ZodOptional<z.ZodLiteral<"brain">>;
}> = z.object({
  id: z.string(),
  path: z.string(),
  title: z.string().default(""),
  /** Bare display label without any page-suffix. Used for visual headings on list pages. */
  pageLabel: z.string().optional(),
  description: z.string().default(""),
  sections: z.array(SectionDefinitionSchema).default([]),
  layout: z.string().default("default"),
  fullscreen: z.boolean().optional(),
  pluginId: z.string().optional(),
  sourceEntityType: z.string().optional(),
  /** The entry a detail page shows, for links to it by type and id. */
  sourceEntityId: z.string().optional(),
  external: z.boolean().optional(),
  navigation: NavigationMetadataSchema,
  translations: z.record(languageTagSchema, routeTranslationSchema).optional(),
  /**
   * Languages its plugin fills this page in per request, such as a form's
   * translations: built in each without saved copy, its sections as they
   * are. Other routes are translated by their saved copy.
   */
  languages: z.array(languageTagSchema).optional(),
  /**
   * Where the page's words live. `brain`: each section's default text is
   * written to the brain once and never shown after that.
   */
  copy: z.literal("brain").optional(),
});

/** Message payload schemas for route operations. */
export const RegisterRoutesPayloadSchema: z.ZodObject<{
  routes: z.ZodArray<typeof RouteDefinitionSchema>;
  pluginId: z.ZodString;
}> = z.object({
  routes: z.array(RouteDefinitionSchema),
  pluginId: z.string(),
});

export type RegisterRoutesPayload = z.output<
  typeof RegisterRoutesPayloadSchema
>;

/**
 * A plugin declares its site pages; the site builder registers them. Heard in
 * every process, as the site builds in the worker. Declared here, beside its
 * schema, because `@brains/contracts` sits below site composition.
 */
export const siteBuilderRouteRegisterContract: BusContract<
  typeof RegisterRoutesPayloadSchema,
  z.ZodVoid,
  "command"
> = defineBusContract({
  channel: "plugin:site-builder:route:register",
  request: RegisterRoutesPayloadSchema,
  response: z.void(),
  delivery: "command",
});

type SiteBuilderRoutesRequestSchema = z.ZodObject<
  Record<string, never>,
  z.core.$strict
>;

export const siteBuilderRoutesRequestSchema: SiteBuilderRoutesRequestSchema =
  z.strictObject({});

type SiteBuilderRoutesResponseSchema = z.ZodArray<typeof RouteDefinitionSchema>;

export const siteBuilderRoutesResponseSchema: SiteBuilderRoutesResponseSchema =
  z.array(RouteDefinitionSchema);

/** Every route the site builder knows, for plugins that fill them. */
export const siteBuilderRoutesContract: BusContract<
  SiteBuilderRoutesRequestSchema,
  SiteBuilderRoutesResponseSchema,
  "request"
> = defineBusContract({
  channel: "site-builder:routes:list",
  request: siteBuilderRoutesRequestSchema,
  response: siteBuilderRoutesResponseSchema,
  delivery: "request",
});

type SiteBuilderPagesRequestSchema = z.ZodObject<
  Record<string, never>,
  z.core.$strict
>;

export const siteBuilderPagesRequestSchema: SiteBuilderPagesRequestSchema =
  z.strictObject({});

type SiteBuilderPagesResponseSchema = z.ZodArray<typeof RouteDefinitionSchema>;

export const siteBuilderPagesResponseSchema: SiteBuilderPagesResponseSchema =
  z.array(RouteDefinitionSchema);

/**
 * Collected when a site builds: each plugin answers with the pages it adds
 * to this build, such as one per form defined in the brain's content. Asked
 * for at build time, like slots, because the worker that builds never hears
 * a registration made after it booted; answer in every process. A page
 * names its templates in full (`<pluginId>:<name>`) and never displaces a
 * registered route at the same path.
 */
export const siteBuilderPagesContract: BusContract<
  SiteBuilderPagesRequestSchema,
  SiteBuilderPagesResponseSchema,
  "collect"
> = defineBusContract({
  channel: "plugin:site-builder:pages",
  request: siteBuilderPagesRequestSchema,
  response: siteBuilderPagesResponseSchema,
  delivery: "collect",
});

/** Navigation item shape for extracted navigation data. */
export const NavigationItemSchema: z.ZodObject<{
  label: z.ZodString;
  href: z.ZodString;
  priority: z.ZodNumber;
}> = z.object({
  label: z.string(),
  href: z.string(),
  priority: z.number(),
});

// Parity with the @rizom/site route contracts this package re-exports: what
// the schemas parse to is what the published types promise, and what the
// published input types allow is what the schemas accept.
function expectSectionDefinition(
  value: z.output<typeof SectionDefinitionSchema>,
): SectionDefinition {
  return value;
}
function expectSectionDefinitionInput(
  value: SectionDefinitionInput,
): z.input<typeof SectionDefinitionSchema> {
  return value;
}
function expectNavigationMetadata(
  value: z.output<typeof NavigationMetadataSchema>,
): NavigationMetadata | undefined {
  return value;
}
function expectNavigationMetadataInput(
  value: NavigationMetadataInput | undefined,
): z.input<typeof NavigationMetadataSchema> {
  return value;
}
function expectRouteDefinition(
  value: z.output<typeof RouteDefinitionSchema>,
): RouteDefinition {
  return value;
}
function expectRouteDefinitionInput(
  value: RouteDefinitionInput,
): z.input<typeof RouteDefinitionSchema> {
  return value;
}
function expectNavigationItem(
  value: z.output<typeof NavigationItemSchema>,
): NavigationItem {
  return value;
}
void expectSectionDefinition;
void expectSectionDefinitionInput;
void expectNavigationMetadata;
void expectNavigationMetadataInput;
void expectRouteDefinition;
void expectRouteDefinitionInput;
void expectNavigationItem;
