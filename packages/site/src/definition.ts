import { z } from "zod/v4";
import {
  languageTagSchema,
  siteDefinitionSchema,
  templateParts,
  type SiteDefinition,
} from "./site-schema.js";
import type {
  JsonObjectOutputGuard,
  RouteDefinitionInput,
  SectionDefinitionInput,
  SectionMeta,
  ComponentType,
  SiteSectionDefinition,
  SiteSectionGroup,
} from "./site-types.js";

/**
 * The package index and `@rizom/site/internal` read the site definition's
 * declarations here, wherever they are declared.
 */
export * from "./site-types.js";
export {
  entityDisplaySchema,
  languageTagSchema,
  routeTranslationSchema,
  siteDefinitionOverridesSchema,
  siteDefinitionSchema,
  siteLayoutCopySchema,
  type EntityDisplayEntry,
  type SiteDefinition,
  type SiteDefinitionOverrides,
  type SiteLayoutCopy,
} from "./site-schema.js";

/** The blessed schema vocabulary for site authors. */
export { z };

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

/**
 * Where a page of a site in more than one language lives: the default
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
