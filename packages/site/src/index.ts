import type { ReactNode, JSX } from "react";
import { z } from "zod/v4";

/** The blessed schema vocabulary for site authors. */
export { z };

/** Permission levels for editable site content templates. */
export type UserPermissionLevel = "admin" | "trusted" | "public";

export type JsonPrimitive = null | boolean | number | string;
export type JsonValue = JsonPrimitive | JsonValue[] | JsonObject;

/** A JSON document with an object at its root. */
export interface JsonObject {
  [key: string]: JsonValue;
}

type IsJsonValueMember<
  T,
  Depth extends readonly unknown[],
> = T extends JsonPrimitive
  ? true
  : T extends readonly (infer Item)[]
    ? IsJsonValue<Item, [...Depth, unknown]>
    : T extends (...args: never[]) => unknown
      ? false
      : T extends object
        ? [keyof T] extends [never]
          ? false
          : string extends keyof T
            ? T extends JsonObject
              ? true
              : false
            : false extends {
                  [K in keyof T]-?: IsJsonValue<T[K], [...Depth, unknown]>;
                }[keyof T]
              ? false
              : true
        : false;

/**
 * Whether a type is composed entirely of JSON values.
 * Types deeper than 32 levels fail closed to cap compiler recursion.
 */
export type IsJsonValue<
  T,
  Depth extends readonly unknown[] = [],
> = Depth["length"] extends 32
  ? false
  : undefined extends T
    ? false
    : false extends IsJsonValueMember<T, Depth>
      ? false
      : true;

/** Resolves to `unknown` for JSON-object output without `undefined`, else `never`. */
export type JsonObjectOutputGuard<T> = [T] extends [readonly unknown[]]
  ? never
  : [T] extends [object]
    ? IsJsonValue<T> extends true
      ? unknown
      : never
    : never;

/** Runtime script declaration attached to a content section/template. */
export interface RuntimeScript {
  src: string;
  defer?: boolean;
  module?: boolean;
}

/** Bivariant component type for author-supplied layout components. */
export type ComponentType<P = unknown> = {
  bivarianceHack(props: P): JSX.Element;
}["bivarianceHack"];

/** Navigation slot types exposed to authored routes and generated entity routes. */
export type NavigationSlot = "primary" | "secondary";

/** @experimental Use NavigationSlot for authored navigation. */
export const NavigationSlots: readonly NavigationSlot[] = [
  "primary",
  "secondary",
];

/**
 * One section placed on a route: its id within the route, the
 * `namespace:name` template it renders, and its content or data query.
 */
export interface SectionDefinitionInput {
  id: string;
  template: string;
  content?: unknown;
  dataQuery?:
    | {
        entityType?: string | undefined;
        template?: string | undefined;
        query?: Record<string, unknown> | undefined;
        [key: string]: unknown;
      }
    | undefined;
  order?: number | undefined;
}

export type RouteSectionDefinition = SectionDefinitionInput;

export interface NavigationMetadataInput {
  show?: boolean | undefined;
  label?: string | undefined;
  slot?: NavigationSlot | undefined;
  priority?: number | undefined;
}

export interface NavigationMetadata {
  show: boolean;
  label?: string | undefined;
  slot: NavigationSlot;
  priority: number;
}

/** A route's page head and navigation label in another language. */
export interface RouteTranslation {
  title?: string | undefined;
  description?: string | undefined;
  navigationLabel?: string | undefined;
}

export interface RouteDefinitionInput {
  id: string;
  path: string;
  title?: string | undefined;
  /** Bare display label without any page suffix. */
  pageLabel?: string | undefined;
  description?: string | undefined;
  sections?: SectionDefinitionInput[] | undefined;
  layout?: string | undefined;
  fullscreen?: boolean | undefined;
  pluginId?: string | undefined;
  sourceEntityType?: string | undefined;
  /** The entry a detail page shows, so links to it by type and id find it. */
  sourceEntityId?: string | undefined;
  external?: boolean | undefined;
  navigation?: NavigationMetadataInput | undefined;
  /** The page's head and navigation label in the site's other languages. */
  translations?: Record<string, RouteTranslation> | undefined;
  /** Languages its plugin fills the page in per request: built in each
   * without saved copy. */
  languages?: string[] | undefined;
  /**
   * @deprecated Every page's words live in the brain: each section's
   * `content` is written there once, then only the brain's text is shown.
   * Legacy: accepted and ignored, so site versions that still set it load;
   * removed with route-copy-option (docs/legacy-code-inventory.json).
   */
  copy?: "brain" | undefined;
}

export interface RouteDefinition {
  id: string;
  path: string;
  title: string;
  pageLabel?: string | undefined;
  description: string;
  sections: RouteSectionDefinition[];
  layout: string;
  fullscreen?: boolean | undefined;
  pluginId?: string | undefined;
  sourceEntityType?: string | undefined;
  /** The entry a detail page shows, so links to it by type and id find it. */
  sourceEntityId?: string | undefined;
  external?: boolean | undefined;
  navigation?: NavigationMetadata | undefined;
  translations?: Record<string, RouteTranslation> | undefined;
  languages?: string[] | undefined;
}

/** @experimental Prefer a section schema with z.string(). */
export interface SiteContentStringFieldDefinition {
  type: "string";
  label: string;
  optional?: boolean;
}

/** @experimental Prefer a section schema with z.number(). */
export interface SiteContentNumberFieldDefinition {
  type: "number";
  label: string;
  optional?: boolean;
}

/** @experimental Prefer a section schema with z.enum(). */
export interface SiteContentEnumFieldDefinition {
  type: "enum";
  label: string;
  options: [string, ...string[]] | readonly [string, ...string[]];
  optional?: boolean;
}

/** @experimental Prefer a section schema with z.object(). */
export interface SiteContentObjectFieldDefinition {
  type: "object";
  label: string;
  fields: Record<string, SiteContentFieldDefinition>;
  optional?: boolean;
}

/** @experimental Prefer a section schema with z.array(). */
export interface SiteContentArrayFieldDefinition {
  type: "array";
  label: string;
  items:
    | SiteContentStringFieldDefinition
    | SiteContentNumberFieldDefinition
    | SiteContentEnumFieldDefinition
    | SiteContentObjectFieldDefinition;
  minItems?: number;
  length?: number;
  optional?: boolean;
}

/** @experimental Prefer the schema passed to defineSection(). */
export type SiteContentFieldDefinition =
  | SiteContentStringFieldDefinition
  | SiteContentNumberFieldDefinition
  | SiteContentEnumFieldDefinition
  | SiteContentObjectFieldDefinition
  | SiteContentArrayFieldDefinition;

/** @experimental Use defineSection() for new sections. */
export interface SiteContentSectionDefinition {
  description: string;
  title: string;
  layout: ComponentType<unknown>;
  fields: Record<string, SiteContentFieldDefinition>;
  requiredPermission?: UserPermissionLevel;
  fullscreen?: boolean;
  runtimeScripts?: RuntimeScript[];
}

/** @experimental Use sectionGroup() for new section groups. */
export interface SiteContentDefinition {
  namespace: string;
  sections: Record<string, SiteContentSectionDefinition>;
}

/** Author-facing metadata for a schema-first content section. */
export interface SectionMeta {
  title: string;
  description: string;
  requiredPermission?: UserPermissionLevel | undefined;
  fullscreen?: boolean | undefined;
  /**
   * The id of one of the site's `dataSources` the section is drawn from:
   * what the source answers is the section's content, validated by its
   * schema, in place of saved copy.
   */
  dataSource?: string | undefined;
}

/**
 * A schema-first content section. Its component props are inferred from the
 * same schema used by runtime validation, markdown formatting, and editing.
 */
export interface SiteSectionDefinition<
  S extends z.ZodType = z.ZodType<JsonObject>,
> extends SectionMeta {
  schema: S;
  component: ComponentType<z.output<S>>;
  /**
   * The section drawn another way in other languages, keyed by language tag:
   * a page in that language renders this component, any other page the
   * default one. Both read the same copy fields.
   */
  components?: Record<string, ComponentType<z.output<S>>> | undefined;
}

/** Concise alias used when declaring heterogeneous section maps. */
export type SectionDefinition<S extends z.ZodType = z.ZodType<JsonObject>> =
  SiteSectionDefinition<S>;

export interface SiteSectionGroup {
  namespace: string;
  sections: Record<string, SiteSectionDefinition>;
}

export type SectionGroup = SiteSectionGroup;

/** Define one JSON-object section contract and its inferred React renderer. */
export function defineSection<S extends z.ZodType>(
  schema: S & JsonObjectOutputGuard<z.output<S>>,
  component: ComponentType<z.output<S>>,
  meta: SectionMeta & {
    components?: Record<string, ComponentType<z.output<S>>> | undefined;
  },
): SiteSectionDefinition<S> {
  for (const language of Object.keys(meta.components ?? {})) {
    if (!languageTagSchema.safeParse(language).success) {
      throw new Error(
        `Section "${meta.title}" draws "${language}", which must be a language tag such as en or zh-TW`,
      );
    }
  }
  return Object.freeze({ schema, component, ...meta });
}

/** Group section definitions under the namespace used by route templates. */
export function sectionGroup(
  namespace: string,
  sections: Record<string, SiteSectionDefinition>,
): SiteSectionGroup {
  if (!namespace.trim()) {
    throw new Error("Section group namespace must not be empty");
  }
  if (Object.keys(sections).length === 0) {
    throw new Error(`Section group "${namespace}" must contain a section`);
  }
  return Object.freeze({
    namespace,
    sections: Object.freeze({ ...sections }),
  });
}

export interface SiteMetadataCTA {
  heading: string;
  /** A line under the heading, when the site has one. */
  subtitle?: string | undefined;
  buttonText: string;
  buttonLink: string;
}

export interface SiteMetadataSection {
  blurb?: string | undefined;
}

export interface SiteMetadata {
  represents?: "brain" | "anchor" | undefined;
  title: string;
  description: string;
  url?: string | undefined;
  copyright?: string | undefined;
  logo?: boolean | undefined;
  themeMode?: "light" | "dark" | "system" | undefined;
  analyticsScript?: string | undefined;
  /** Image a shared link previews with, for a page that has no image of its own. */
  ogImageId?: string | undefined;
  cta?: SiteMetadataCTA | undefined;
  sections?: Record<string, SiteMetadataSection> | undefined;
  /** The site's chrome in its other languages, keyed by language tag. */
  translations?: Record<string, SiteMetadataTranslation> | undefined;
}

/** The site's title, description, copyright and call to action in another language. */
export interface SiteMetadataTranslation {
  title?: string | undefined;
  description?: string | undefined;
  copyright?: string | undefined;
  cta?: SiteMetadataCTA | undefined;
}

export interface NavigationItem {
  label: string;
  href: string;
  priority: number;
}

/** Where an anchor can be found: the platforms its social links name. */
export type SocialLinkPlatform =
  "github" | "instagram" | "linkedin" | "podcast" | "email" | "website";

/** @experimental How a link names its platform when it carries no label of its own. */
export const SOCIAL_LINK_PLATFORM_LABELS: Record<SocialLinkPlatform, string> = {
  github: "GitHub",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  podcast: "Podcast",
  email: "Email",
  website: "Website",
};

export interface SiteLayoutInfo extends SiteMetadata {
  copyright: string;
  navigation: {
    primary: NavigationItem[];
    secondary: NavigationItem[];
  };
  socialLinks?:
    | Array<{
        platform: SocialLinkPlatform;
        url: string;
        label?: string | undefined;
      }>
    | undefined;
  /** The anchor's photo, as `![alt](entity://image/<id>)`; the build writes the image to /images/<id>.webp. */
  photo?: string | undefined;
}

/** A page in one of the languages it is built in. */
export interface SiteAlternate {
  /** Language tag, such as `en` or `zh-TW`. */
  language: string;
  path: string;
}

/** Props supplied by the site builder to every authored layout. */
export interface SiteLayoutProps {
  sections: ReactNode[];
  title: string;
  description: string;
  path: string;
  siteInfo: SiteLayoutInfo;
  /**
   * The page's language. Always set by the site builder; optional so a
   * layout can be rendered on its own.
   */
  language?: string | undefined;
  /**
   * Every language this page is built in, the page's own among them, for a
   * language switch that offers only what exists.
   */
  alternates?: SiteAlternate[] | undefined;
  /**
   * What the brain's plugins offer the page, by slot name: a newsletter's
   * signup in "footer-top" when one is configured. A layout shows each
   * where it chooses, or not at all.
   */
  slots?: SiteLayoutSlots | undefined;
  /**
   * The layout's own words in the page's language, as the site's
   * `layoutCopy` template reads them from the brain; none for a site that
   * declares no layout copy, or a language the brain has no text in.
   */
  copy?: unknown;
}

/** A component a plugin offers a layout slot. */
export interface SiteSlotEntry {
  pluginId: string;
  render: () => JSX.Element | null;
}

/** The slots the site builder hands a layout. */
export interface SiteLayoutSlots {
  getSlot(slotName: string): SiteSlotEntry[];
  hasSlot(slotName: string): boolean;
}

/** Initial section content keyed by section-group namespace and section id. */
export interface SiteContent {
  [namespace: string]: Record<string, JsonObject>;
}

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

/** @experimental Instance overrides, not a standalone site definition. */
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

/** @experimental A language tag such as `en` or `zh-TW`. */
export const languageTagSchema: z.ZodString = z
  .string()
  .regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, {
    message: "must be a language tag such as en or zh-TW",
  });

/**
 * The layout's own words, such as its menu's and footer's: one text in the
 * brain per language, written in a section template of the site's, started
 * once from these defaults like a page's section.
 * @experimental Use SiteLayoutCopy for the stable input shape.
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

/** @experimental Use RouteTranslation for a translated head and navigation label. */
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

/**
 * Display and behavior metadata for an entity type, as a site declares it.
 * The one definition: the site-builder takes it as it is.
 * @experimental Use EntityDisplayEntry for the stable input shape.
 */
export const entityDisplaySchema: Strict<{
  label: z.ZodString;
  pluralName: z.ZodOptional<z.ZodString>;
  layout: z.ZodOptional<z.ZodString>;
  detailTemplate: z.ZodOptional<z.ZodString>;
  paginate: z.ZodOptional<z.ZodBoolean>;
  pageSize: z.ZodOptional<z.ZodNumber>;
  citable: z.ZodOptional<z.ZodBoolean>;
  navigation: z.ZodOptional<
    Strict<{
      show: z.ZodOptional<z.ZodBoolean>;
      slot: z.ZodOptional<
        z.ZodEnum<{ primary: "primary"; secondary: "secondary" }>
      >;
      priority: z.ZodOptional<z.ZodNumber>;
    }>
  >;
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
  navigation: z
    .strictObject({
      show: z.boolean().optional(),
      slot: z.enum(NavigationSlots).optional(),
      priority: z.number().optional(),
    })
    .optional(),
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

/**
 * The fields a site definition may carry. Extracted so overrides can be
 * validated as a partial of the same shape rather than asserted into it.
 */
/**
 * @experimental Where a page of a site in more than one language lives: the default
 * language keeps the route's own path, every other language puts its
 * lowercased tag in front (`/` → `/zh-tw`, `/about` → `/zh-tw/about`).
 */
export function languagePath(
  language: string,
  defaultLanguage: string,
  path: string,
): string {
  if (language.toLowerCase() === defaultLanguage.toLowerCase()) return path;
  const prefix = `/${language.toLowerCase()}`;
  return path === "/" ? prefix : `${prefix}${path}`;
}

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
 * @experimental For instance overrides only.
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

/** @experimental Runtime validator. Author sites with defineSite(). */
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
        if (dotted) {
          context.addIssue({
            code: "custom",
            path: ["routes", index, "sections", sectionIndex, "template"],
            message: `Section template "${section.template}" is written "${dotted[1]}:${dotted[2]}"`,
          });
        }
      }
    }

    const groups = Array.isArray(site.sections)
      ? site.sections
      : site.sections
        ? [site.sections]
        : [];
    const groupsByNamespace = new Map(
      groups.map((group) => [group.namespace, group] as const),
    );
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
function templateParts(template: string): {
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

/**
 * Validate a public site definition and make each placed section's declared
 * initial content its typed fallback: `content.home.hero` for the section
 * placed as `home:hero`. Templates from plugins have no such content.
 */
export function defineSite(definition: SiteDefinition): SiteDefinition {
  const parsed = siteDefinitionSchema.parse(definition);
  const routes = parsed.routes.map((route): RouteDefinitionInput => ({
    ...route,
    ...(route.sections
      ? {
          sections: route.sections.map((section): SectionDefinitionInput => {
            const { namespace, sectionId } = templateParts(section.template);
            const initialContent =
              namespace && sectionId
                ? parsed.content?.[namespace]?.[sectionId]
                : undefined;
            return {
              ...section,
              ...(section.content === undefined && initialContent !== undefined
                ? { content: initialContent }
                : {}),
            };
          }),
        }
      : {}),
  }));

  return Object.freeze({
    ...parsed,
    layouts: Object.freeze({ ...parsed.layouts }),
    routes,
    entityDisplay: Object.freeze({ ...parsed.entityDisplay }),
  });
}

export {
  ASK_BOX_ATTRIBUTE,
  ASK_BOX_SCRIPT_PATH,
  ASK_FILL_ATTRIBUTE,
  ASK_NAME_ATTRIBUTE,
  ASK_PLACEHOLDER_ATTRIBUTE,
  ASK_READY_ATTRIBUTE,
  ASK_SEND_ATTRIBUTE,
  ASK_STATUS_ATTRIBUTE,
  ASK_STYLED_ATTRIBUTE,
  AskBox,
  AskQuestions,
} from "./ask-box";
export type { AskBoxProps, AskQuestionsProps } from "./ask-box";
