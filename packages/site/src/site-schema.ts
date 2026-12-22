import { z } from "zod/v4";
import {
  NavigationSlots,
  type ComponentType,
  type JsonObject,
  type RouteDefinitionInput,
  type SiteContent,
  type SiteLayoutProps,
  type SiteSectionGroup,
} from "./site-types.js";

/**
 * A data source a site declares, as `defineDataSource` from
 * `@rizom/brain/entities` returns one in its fetching form. Structural, so
 * this package needs no brain to describe it; the brain binds it.
 */
interface SiteDataSource {
  readonly kind: "rizom-data-source";
  readonly id: string;
  readonly name: string;
  readonly description: string;
  fetch(query: never, entities: never, context: never): Promise<unknown>;
}

/** Declarative site-package shape authored by public site packages. */
export interface SiteDefinition {
  /** Layout components keyed by name — a `default` layout is required. */
  layouts: Record<string, ComponentType<SiteLayoutProps>>;
  /** Hand-written route definitions (home, about, etc.). */
  routes: RouteDefinitionInput[];
  /** Optional initial content validated by the corresponding section schema. */
  content?: SiteContent | undefined;
  /** Optional schema-first section groups. */
  sections?: SiteSectionGroup | SiteSectionGroup[] | undefined;
  /** Optional additive CSS owned by the site package. */
  themeOverride?: string | undefined;
  /** Global head scripts to inject into every rendered page. */
  headScripts?: string[] | undefined;
  /** Exact retired HTTPS links and their replacements in generated visitor answers. */
  guestLinkReplacements?: Record<string, string> | undefined;
  /** Display metadata per entity type. */
  entityDisplay: Record<string, EntityDisplayEntry>;
  /** Static assets to write into the site output directory at build time. */
  staticAssets?: Record<string, string> | undefined;
  /**
   * The languages the site is built in, as language tags (`en`, `zh-TW`).
   * The first is the default and keeps the routes' own paths; every other
   * language is built under its lowercased tag (`/zh-tw/about`) from copy
   * saved for it. Without it the site is built once, in English.
   */
  languages?: string[] | undefined;
  /**
   * The layout's own words, kept in the brain per language and handed to the
   * layout as `copy`; without it a layout keeps its words in code.
   */
  layoutCopy?: SiteLayoutCopy | undefined;
  /**
   * The data the site's sections are drawn from: fetching sources declared
   * with `defineDataSource`, registered under the site package's name and
   * named by a section's `dataSource`.
   */
  dataSources?: readonly SiteDataSource[] | undefined;
}

/** Partial site definition for a local `src/site.tsx`, merged over its base site. */
export type SiteDefinitionOverrides = {
  [K in keyof SiteDefinition]?: SiteDefinition[K] | undefined;
};

type Strict<Shape extends z.ZodRawShape> = z.ZodObject<Shape, z.core.$strict>;

const componentSchema: z.ZodCustom<
  ComponentType<SiteLayoutProps>,
  ComponentType<SiteLayoutProps>
> = z.custom<ComponentType<SiteLayoutProps>>(
  (value) => typeof value === "function",
  "Expected a React component",
);

const navigationInputSchema: Strict<{
  show: z.ZodOptional<z.ZodBoolean>;
  label: z.ZodOptional<z.ZodString>;
  slot: z.ZodOptional<
    z.ZodEnum<{ primary: "primary"; secondary: "secondary" }>
  >;
  priority: z.ZodOptional<z.ZodNumber>;
}> = z.strictObject({
  show: z.boolean().optional(),
  label: z.string().min(1).optional(),
  slot: z.enum(NavigationSlots).optional(),
  priority: z.number().optional(),
});

const routeSectionSchema: Strict<{
  id: z.ZodString;
  template: z.ZodString;
  content: z.ZodOptional<z.ZodUnknown>;
  dataQuery: z.ZodOptional<
    z.ZodObject<
      {
        entityType: z.ZodOptional<z.ZodString>;
        template: z.ZodOptional<z.ZodString>;
        query: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
      },
      z.core.$loose
    >
  >;
  order: z.ZodOptional<z.ZodNumber>;
}> = z.strictObject({
  id: z.string().min(1),
  template: z.string().min(1),
  content: z.unknown().optional(),
  dataQuery: z
    .looseObject({
      entityType: z.string().optional(),
      template: z.string().optional(),
      query: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
  order: z.number().optional(),
});

/** A language tag such as `en` or `zh-TW`. */
export const languageTagSchema: z.ZodString = z
  .string()
  .regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, {
    message: "must be a language tag such as en or zh-TW",
  });

/**
 * The layout's own words, such as its menu's and footer's: one text in the
 * brain per language, written in a section template of the site's, started
 * once from these defaults like a page's section.
 */
export const siteLayoutCopySchema: Strict<{
  template: z.ZodString;
  content: z.ZodRecord<z.ZodString, ReturnType<typeof z.json>>;
  translations: z.ZodOptional<
    z.ZodRecord<
      z.ZodString,
      z.ZodRecord<z.ZodString, ReturnType<typeof z.json>>
    >
  >;
}> = z.strictObject({
  /** The section template the text is written in, `<namespace>:<id>`. */
  template: z.string().min(1),
  /** The words in the site's default language. */
  content: z.record(z.string(), z.json()),
  /** The words in each other language, keyed by its language tag. */
  translations: z
    .record(languageTagSchema, z.record(z.string(), z.json()))
    .optional(),
});

export type SiteLayoutCopy = z.output<typeof siteLayoutCopySchema>;

/** Translated page head and navigation label. */
export const routeTranslationSchema: Strict<{
  title: z.ZodOptional<z.ZodString>;
  description: z.ZodOptional<z.ZodString>;
  navigationLabel: z.ZodOptional<z.ZodString>;
}> = z.strictObject({
  title: z.string().optional(),
  description: z.string().optional(),
  navigationLabel: z.string().optional(),
});

const routeInputSchema: Strict<{
  id: z.ZodString;
  path: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  pageLabel: z.ZodOptional<z.ZodString>;
  description: z.ZodOptional<z.ZodString>;
  sections: z.ZodOptional<z.ZodArray<typeof routeSectionSchema>>;
  layout: z.ZodOptional<z.ZodString>;
  fullscreen: z.ZodOptional<z.ZodBoolean>;
  pluginId: z.ZodOptional<z.ZodString>;
  sourceEntityType: z.ZodOptional<z.ZodString>;
  sourceEntityId: z.ZodOptional<z.ZodString>;
  external: z.ZodOptional<z.ZodBoolean>;
  navigation: z.ZodOptional<typeof navigationInputSchema>;
  translations: z.ZodOptional<
    z.ZodRecord<typeof languageTagSchema, typeof routeTranslationSchema>
  >;
  copy: z.ZodOptional<z.ZodLiteral<"brain">>;
}> = z.strictObject({
  id: z.string().min(1),
  path: z.string().startsWith("/"),
  title: z.string().optional(),
  pageLabel: z.string().optional(),
  description: z.string().optional(),
  sections: z.array(routeSectionSchema).optional(),
  layout: z.string().min(1).optional(),
  fullscreen: z.boolean().optional(),
  pluginId: z.string().optional(),
  sourceEntityType: z.string().optional(),
  sourceEntityId: z.string().optional(),
  external: z.boolean().optional(),
  navigation: navigationInputSchema.optional(),
  translations: z.record(languageTagSchema, routeTranslationSchema).optional(),
  // Legacy: accepted and ignored for site versions that still opt in;
  // removed with route-copy-option (docs/legacy-code-inventory.json).
  copy: z.literal("brain").optional(),
});

const citationPageSchema: Strict<{ title: z.ZodString; path: z.ZodString }> =
  z.strictObject({
    title: z.string().trim().min(1),
    path: z.string().regex(/^\/(?!\/)[^\\\s]*$/),
  });

/**
 * Display and behavior metadata for an entity type, as a site declares it.
 * The one definition: the site-builder takes it as it is.
 */
export const entityDisplaySchema: Strict<{
  label: z.ZodString;
  pluralName: z.ZodOptional<z.ZodString>;
  layout: z.ZodOptional<z.ZodString>;
  detailTemplate: z.ZodOptional<z.ZodString>;
  paginate: z.ZodOptional<z.ZodBoolean>;
  pageSize: z.ZodOptional<z.ZodNumber>;
  citable: z.ZodOptional<z.ZodBoolean>;
  citationPages: z.ZodOptional<
    z.ZodRecord<z.ZodString, typeof citationPageSchema>
  >;
  pages: z.ZodOptional<z.ZodBoolean>;
  index: z.ZodOptional<
    Strict<{
      title: z.ZodOptional<z.ZodString>;
      description: z.ZodOptional<z.ZodString>;
    }>
  >;
  navigation: z.ZodOptional<typeof navigationInputSchema>;
}> = z.strictObject({
  label: z.string().min(1),
  pluralName: z.string().min(1).optional(),
  /** Layout name for this entity type's generated routes (defaults to "default"). */
  layout: z.string().min(1).optional(),
  /**
   * Template that renders this entity type's detail pages, in place of the
   * plugin's own `<type>-detail` template (e.g. "book:theme" for topics).
   */
  detailTemplate: z.string().min(1).optional(),
  /** Enable pagination for list pages. */
  paginate: z.boolean().optional(),
  /** Items per page (default: 10). */
  pageSize: z.number().int().positive().optional(),
  /**
   * A piece of work a visitor's answer may cite as a source. False always
   * excludes a type. If any type is true, only true entries are candidates;
   * otherwise entries with pages are candidates unless explicitly false.
   * This selects citations, not access permissions.
   */
  citable: z.boolean().optional(),
  /** Exact entity ids shown inside public pages instead of generated detail
   * pages. When set, only these ids can be cited for the type. */
  citationPages: z.record(z.string().min(1), citationPageSchema).optional(),
  /**
   * Whether the site publishes the type's pages (default: true). False
   * keeps the type in the brain with no index, no entry pages and nothing in
   * the sitemap, for a site that has no place for it.
   */
  pages: z.boolean().optional(),
  /**
   * The type's index page as the site names it: its title (default: the
   * plural of `label`) and its description (default: "Browse all …").
   */
  index: z
    .strictObject({
      title: z.string().min(1).optional(),
      description: z.string().min(1).optional(),
    })
    .optional(),
  /**
   * The type's index in the site's menu, as a route's navigation: `label`
   * names it there (default: the plural of `label`).
   */
  navigation: navigationInputSchema.optional(),
});
/** Display and behavior metadata for an entity type. */
export type EntityDisplayEntry = z.output<typeof entityDisplaySchema>;

const sectionDefinitionSchema: Strict<{
  schema: z.ZodCustom<z.ZodType<JsonObject>, z.ZodType<JsonObject>>;
  component: z.ZodCustom<ComponentType<unknown>, ComponentType<unknown>>;
  title: z.ZodString;
  description: z.ZodString;
  requiredPermission: z.ZodOptional<
    z.ZodEnum<{ admin: "admin"; trusted: "trusted"; public: "public" }>
  >;
  fullscreen: z.ZodOptional<z.ZodBoolean>;
  dataSource: z.ZodOptional<z.ZodString>;
  components: z.ZodOptional<
    z.ZodRecord<
      typeof languageTagSchema,
      z.ZodCustom<ComponentType<unknown>, ComponentType<unknown>>
    >
  >;
}> = z.strictObject({
  // defineSection has already proved JSON output via JsonObjectOutputGuard;
  // this runtime check confirms it is a zod schema, and the declared type
  // carries that proof forward instead of erasing it to unknown.
  schema: z.custom<z.ZodType<JsonObject>>(
    (value) => value instanceof z.ZodType,
    "Expected a Zod schema",
  ),
  component: z.custom<ComponentType<unknown>>(
    (value) => typeof value === "function",
    "Expected a React component",
  ),
  title: z.string().min(1),
  description: z.string(),
  requiredPermission: z.enum(["admin", "trusted", "public"]).optional(),
  fullscreen: z.boolean().optional(),
  dataSource: z.string().min(1).optional(),
  // The section's drawings in other languages, as defineSection keeps them.
  components: z
    .record(
      languageTagSchema,
      z.custom<ComponentType<unknown>>(
        (value) => typeof value === "function",
        "Expected a React component",
      ),
    )
    .optional(),
});

const siteDataSourceSchema: z.ZodCustom<SiteDataSource, SiteDataSource> =
  z.custom<SiteDataSource>(
    (value) =>
      typeof value === "object" &&
      value !== null &&
      Reflect.get(value, "kind") === "rizom-data-source" &&
      typeof Reflect.get(value, "id") === "string" &&
      typeof Reflect.get(value, "fetch") === "function",
    "Expected a fetching data source declared with defineDataSource",
  );

const sectionGroupSchema: Strict<{
  namespace: z.ZodString;
  sections: z.ZodRecord<z.ZodString, typeof sectionDefinitionSchema>;
}> = z.strictObject({
  namespace: z.string().min(1),
  sections: z.record(z.string(), sectionDefinitionSchema),
});

const jsonObjectSchema: z.ZodRecord<
  z.ZodString,
  ReturnType<typeof z.json>
> = z.record(z.string(), z.json());
const siteContentSchema: z.ZodRecord<
  z.ZodString,
  z.ZodRecord<z.ZodString, typeof jsonObjectSchema>
> = z.record(z.string(), z.record(z.string(), jsonObjectSchema));

// Replacements go verbatim into Markdown destinations, not into HTML.
const guestPage = z
  .string()
  .max(2048)
  .refine((value) => {
    if (/[\s<>\\()]/u.test(value) || !URL.canParse(value)) return false;
    const page = new URL(value);
    return (
      page.protocol === "https:" &&
      !page.username &&
      !page.password &&
      page.href === value
    );
  }, "Expected a canonical HTTPS page without credentials");

/**
 * The fields a site definition may carry. Extracted so overrides can be
 * validated as a partial of the same shape rather than asserted into it.
 */
const siteDefinitionShape: {
  layouts: z.ZodRecord<z.ZodString, typeof componentSchema>;
  routes: z.ZodArray<typeof routeInputSchema>;
  content: z.ZodOptional<typeof siteContentSchema>;
  sections: z.ZodOptional<
    z.ZodUnion<
      readonly [
        typeof sectionGroupSchema,
        z.ZodArray<typeof sectionGroupSchema>,
      ]
    >
  >;
  themeOverride: z.ZodOptional<z.ZodString>;
  headScripts: z.ZodOptional<z.ZodArray<z.ZodString>>;
  guestLinkReplacements: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
  entityDisplay: z.ZodRecord<z.ZodString, typeof entityDisplaySchema>;
  staticAssets: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
  languages: z.ZodOptional<z.ZodArray<typeof languageTagSchema>>;
  layoutCopy: z.ZodOptional<typeof siteLayoutCopySchema>;
  dataSources: z.ZodOptional<
    z.ZodReadonly<z.ZodArray<typeof siteDataSourceSchema>>
  >;
} = {
  layouts: z
    .record(z.string(), componentSchema)
    .refine((layouts) => typeof layouts["default"] === "function", {
      message: 'Site layouts must include a "default" component',
    }),
  routes: z.array(routeInputSchema),
  content: siteContentSchema.optional(),
  sections: z
    .union([sectionGroupSchema, z.array(sectionGroupSchema)])
    .optional(),
  themeOverride: z.string().optional(),
  headScripts: z.array(z.string()).optional(),
  guestLinkReplacements: z.record(guestPage, guestPage).optional(),
  entityDisplay: z.record(z.string(), entityDisplaySchema),
  staticAssets: z.record(z.string(), z.string()).optional(),
  languages: z.array(languageTagSchema).min(1).optional(),
  layoutCopy: siteLayoutCopySchema.optional(),
  dataSources: z.array(siteDataSourceSchema).readonly().optional(),
};

type SiteDefinitionShape = typeof siteDefinitionShape;

/**
 * Validator for a partial site definition — what a conventional `src/site.tsx`
 * exports to extend a base package. Whole-definition invariants (route/layout
 * cross-checks) are deliberately not applied here: they can only be judged
 * once the override has been merged over its base.
 */
export const siteDefinitionOverridesSchema: Strict<{
  [K in keyof SiteDefinitionShape]: z.ZodOptional<SiteDefinitionShape[K]>;
}> = z.strictObject(siteDefinitionShape).partial();

function expectSiteDefinitionOverrides(
  value: z.output<typeof siteDefinitionOverridesSchema>,
): SiteDefinitionOverrides {
  return value;
}
void expectSiteDefinitionOverrides;

/** Runtime validator. Author sites with defineSite(). */
export const siteDefinitionSchema: Strict<SiteDefinitionShape> = z
  .strictObject(siteDefinitionShape)
  .superRefine((site, context) => {
    const languages = site.languages ?? [];
    const seenLanguages = new Set<string>();
    for (const [index, language] of languages.entries()) {
      const key = language.toLowerCase();
      if (seenLanguages.has(key)) {
        context.addIssue({
          code: "custom",
          path: ["languages", index],
          message: `Language "${language}" is declared twice`,
        });
      }
      seenLanguages.add(key);
    }
    const translatedPrefixes = languages
      .slice(1)
      .map((language) => `/${language.toLowerCase()}`);

    const groups = Array.isArray(site.sections)
      ? site.sections
      : site.sections
        ? [site.sections]
        : [];
    const groupsByNamespace = new Map(
      groups.map((group) => [group.namespace, group] as const),
    );
    const routeIds = new Set<string>();
    for (const [index, route] of site.routes.entries()) {
      if (routeIds.has(route.id)) {
        context.addIssue({
          code: "custom",
          path: ["routes", index, "id"],
          message: `Duplicate route id "${route.id}"`,
        });
      }
      routeIds.add(route.id);

      const lowerPath = route.path.toLowerCase();
      const prefix = translatedPrefixes.find(
        (candidate) =>
          lowerPath === candidate || lowerPath.startsWith(`${candidate}/`),
      );
      if (prefix) {
        context.addIssue({
          code: "custom",
          path: ["routes", index, "path"],
          message: `Route path "${route.path}" is under ${prefix}, where another language's pages are built`,
        });
      }

      const layout = route.layout ?? "default";
      if (!site.layouts[layout]) {
        context.addIssue({
          code: "custom",
          path: ["routes", index, "layout"],
          message: `Unknown layout "${layout}"`,
        });
      }

      // Templates are named namespace:name at runtime, sections included; a
      // dotted name would never resolve, so it fails here instead of
      // rendering nothing.
      for (const [sectionIndex, section] of (route.sections ?? []).entries()) {
        const dotted = /^([^:.\s]+)\.([^:.\s]+)$/.exec(section.template);
        const path = ["routes", index, "sections", sectionIndex, "template"];
        const { namespace, sectionId } = templateParts(section.template);
        if (!namespace || !sectionId) {
          context.addIssue({
            code: "custom",
            path,
            message: dotted
              ? `Section template "${section.template}" is written "${dotted[1]}:${dotted[2]}"`
              : `Expected a namespace:name section template, got "${section.template}"`,
          });
          continue;
        }
        // Only the builder knows the templates supplied by other packages.
        const group = groupsByNamespace.get(namespace);
        if (group && !Object.hasOwn(group.sections, sectionId)) {
          const available = Object.keys(group.sections).map(
            (id) => `${namespace}:${id}`,
          );
          context.addIssue({
            code: "custom",
            path,
            message: `Unknown section template "${section.template}". Available: ${available.join(", ")}`,
          });
        }
      }
    }

    if (groupsByNamespace.size !== groups.length) {
      context.addIssue({
        code: "custom",
        path: ["sections"],
        message: "Section group namespaces must be unique",
      });
    }

    const dataSourceIds = new Set<string>();
    for (const [index, dataSource] of (site.dataSources ?? []).entries()) {
      if (dataSourceIds.has(dataSource.id)) {
        context.addIssue({
          code: "custom",
          path: ["dataSources", index],
          message: `Data source "${dataSource.id}" is declared twice`,
        });
      }
      dataSourceIds.add(dataSource.id);
    }
    for (const group of groups) {
      for (const [sectionId, section] of Object.entries(group.sections)) {
        if (section.dataSource && !dataSourceIds.has(section.dataSource)) {
          context.addIssue({
            code: "custom",
            path: ["sections", group.namespace, sectionId, "dataSource"],
            message: `Section "${group.namespace}:${sectionId}" reads data source "${section.dataSource}", which the site does not declare`,
          });
        }
      }
    }

    for (const [namespace, sections] of Object.entries(site.content ?? {})) {
      const group = groupsByNamespace.get(namespace);
      if (!group) {
        context.addIssue({
          code: "custom",
          path: ["content", namespace],
          message: `Content namespace "${namespace}" has no section group`,
        });
        continue;
      }
      for (const [sectionId, content] of Object.entries(sections)) {
        const section = group.sections[sectionId];
        if (!section) {
          context.addIssue({
            code: "custom",
            path: ["content", namespace, sectionId],
            message: `Content section "${namespace}:${sectionId}" is not defined`,
          });
          continue;
        }
        const parsed = section.schema.safeParse(content);
        if (!parsed.success) {
          context.addIssue({
            code: "custom",
            path: ["content", namespace, sectionId],
            message: `Content does not satisfy the "${namespace}:${sectionId}" schema: ${z.prettifyError(parsed.error)}`,
          });
        }
      }
    }
  });

type SiteDefinitionSchemaOutput = z.output<typeof siteDefinitionSchema>;
function expectSiteDefinition(
  value: SiteDefinitionSchemaOutput,
): SiteDefinition {
  return value;
}
void expectSiteDefinition;

/** The namespace and name of a `namespace:name` template. */
export function templateParts(template: string): {
  readonly namespace?: string | undefined;
  readonly sectionId?: string | undefined;
} {
  const separator = template.indexOf(":");
  if (separator <= 0 || separator === template.length - 1) return {};
  return {
    namespace: template.slice(0, separator),
    sectionId: template.slice(separator + 1),
  };
}
