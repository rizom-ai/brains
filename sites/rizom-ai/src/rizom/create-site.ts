import { extendSite } from "@brains/site-composition";
import {
  withSiteRuntime,
  type DataSourceDefinition,
  type SiteRuntimeDeclaration,
} from "@brains/sdk/internal/site-runtime";
import type { Template } from "@brains/sdk/internal/site-runtime";
import { z } from "@brains/utils/zod";
import type {
  EntityDisplayEntry,
  RouteDefinitionInput,
  SiteContent,
  SiteLayoutCopy,
  SiteSectionGroup,
} from "@rizom/site";
import { rizomBaseSite } from "./runtime";
import type { SitePackage } from "./contracts";
import {
  buildRizomHeadScript,
  STORY_STYLESHEET_PATH,
  storyStylesheet,
} from "./runtime/plugin";
import type { StorySequence } from "../story/organism";

/**
 * The bar's call to action on paper. Light mode's brass is too light for the
 * button's words, so the brass pages take the deep brass; and hovering
 * only lifts the button, since lightening it would cost the words their
 * contrast in any room. Both Rizom sites share the bar.
 */
const BAR_STYLES = `[data-theme="light"] [data-room="brain"] .bar__cta {
  background-color: var(--color-accent-dark);
}
[data-theme="light"] .bar__cta:hover {
  filter: none;
}
`;

export interface RizomRuntimeHooks {
  contentNamespace: string;
  templates?: Record<string, Template>;
  /** The site's data sources, registered as `<contentNamespace>:<id>`. */
  dataSources?: readonly DataSourceDefinition[];
}

/** What a Rizom site is configured with: a theme it names, when it names one. */
const rizomSiteConfigSchema = z.object({
  theme: z
    .string({
      error: (issue) =>
        `Invalid rizom site theme ${JSON.stringify(issue.input)}; expected a package name string`,
    })
    .optional(),
});

export interface CreateRizomSiteOptions {
  packageName: string;
  layout: unknown;
  routes: RouteDefinitionInput[];
  content?: SiteContent;
  /**
   * Schema-first section groups (authored via `@rizom/site`'
   * `defineSection`/`sectionGroup`). Registered as content templates at brain
   * boot exactly like `content`, so the Studio + directory-sync + resolver treat
   * them identically — but the section shape is derived from one zod schema.
   */
  sections?: SiteSectionGroup | SiteSectionGroup[];
  themeOverride?: string;
  /**
   * Presentation config for entity-backed list/detail routes (labels, plural
   * names, navigation). Merged onto the base site's empty map. Sites that
   * surface plugin lists — e.g. `post`→"Essay", `deck`→"Talk" — set it here.
   */
  entityDisplay?: Record<string, EntityDisplayEntry>;
  guestLinkReplacements?: SitePackage["guestLinkReplacements"];
  /** Each story contributes its illustration styles to the story stylesheet. */
  organisms?: readonly StorySequence[];
  /** The site's own static files, served beside the base's. */
  staticAssets?: Record<string, string>;
  /** Advanced runtime hooks for in-repo sites that need custom template/data-source wiring. */
  runtime?: RizomRuntimeHooks;
  /** The layout's own words, kept in the brain (see ../chrome-words). */
  layoutCopy?: SiteLayoutCopy;
}

function siteRuntime(
  runtime: RizomRuntimeHooks,
): SiteRuntimeDeclaration<typeof rizomSiteConfigSchema> {
  return {
    id: runtime.contentNamespace,
    config: rizomSiteConfigSchema,
    templates: runtime.templates ?? {},
    dataSources: () => runtime.dataSources ?? [],
  };
}

export function createRizomSite(options: CreateRizomSiteOptions): SitePackage {
  const site = extendSite(rizomBaseSite, {
    layouts: { default: options.layout },
    routes: options.routes,
    guestLinkReplacements: options.guestLinkReplacements,
    ...(options.entityDisplay ? { entityDisplay: options.entityDisplay } : {}),
    ...(options.content ? { content: options.content } : {}),
    ...(options.sections ? { sections: options.sections } : {}),
    ...(options.layoutCopy ? { layoutCopy: options.layoutCopy } : {}),
    headScripts: [buildRizomHeadScript()],
    staticAssets: {
      ...options.staticAssets,
      ...(options.organisms?.length
        ? { [STORY_STYLESHEET_PATH]: storyStylesheet(options.organisms) }
        : {}),
    },
    themeOverride: BAR_STYLES + (options.themeOverride ?? ""),
  });
  const { runtime } = options;
  return runtime?.templates || runtime?.dataSources?.length
    ? withSiteRuntime(site, siteRuntime(runtime))
    : site;
}
