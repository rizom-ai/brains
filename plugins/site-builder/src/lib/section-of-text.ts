import type { SitePageTexts, SiteSectionOfText } from "@brains/contracts";
import type { RouteDefinition } from "@brains/site-composition";

/**
 * The section a site text is the copy of: `route:section` in the default
 * language, `<tag>:route:section` in another of the site's languages, the
 * tag lowercased as its pages' paths are. None for a section filled from
 * data, whose text is not its own, or that no page has.
 */
export function sectionOfText(
  routes: RouteDefinition[],
  languages: readonly string[] | undefined,
  id: string,
): SiteSectionOfText | null {
  const [defaultLanguage, ...others] = languages ?? [];
  const language = others.find((tag) => id.startsWith(`${tag.toLowerCase()}:`));
  const original = language === undefined ? id : id.slice(language.length + 1);
  const section = routes
    .flatMap((route) =>
      route.sections.map((candidate) => ({ route, section: candidate })),
    )
    .find(
      ({ route, section: candidate }) =>
        `${route.id}:${candidate.id}` === original &&
        candidate.template !== "" &&
        candidate.dataQuery === undefined,
    )?.section;
  if (!section) return null;
  const tag = language ?? defaultLanguage;
  return {
    template: section.template,
    ...(tag !== undefined && { language: tag }),
    original,
  };
}

/**
 * The texts a page is built from in a language, by the page's prefix of
 * their ids: `route` in the default language, `<tag>:route` in another.
 * Sections filled from data have no text of their own and are left out.
 */
export function pageTexts(
  routes: RouteDefinition[],
  languages: readonly string[] | undefined,
  page: string,
): SitePageTexts | null {
  const [defaultLanguage, ...others] = languages ?? [];
  const language = others.find((tag) =>
    page.startsWith(`${tag.toLowerCase()}:`),
  );
  const routeId =
    language === undefined ? page : page.slice(language.length + 1);
  const route = routes.find((candidate) => candidate.id === routeId);
  if (!route) return null;
  const tag = language ?? defaultLanguage;
  return {
    ...(tag !== undefined && { language: tag }),
    isDefault: language === undefined,
    texts: route.sections
      .filter(
        (section) => section.template !== "" && section.dataQuery === undefined,
      )
      .map((section) => `${page}:${section.id}`),
  };
}
