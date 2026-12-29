import type { ReactNode, JSX } from "react";
import type { z } from "zod/v4";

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

export const NavigationSlots = ["primary", "secondary"] as const;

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

/** How a link names its platform when it carries no label of its own. */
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
