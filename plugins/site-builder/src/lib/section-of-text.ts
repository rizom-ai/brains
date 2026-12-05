import type { SiteSectionOfText } from "@brains/contracts";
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
