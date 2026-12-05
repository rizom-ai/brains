import {
  RouteDefinitionSchema,
  type RouteDefinition,
  type SiteLayoutCopy,
} from "@brains/site-composition";

/**
 * The layout's own words are kept as the text of one section of a page no
 * one visits: `layout:copy` in the default language, `<tag>:layout:copy` in
 * another (docs/plans/site-copy-in-the-brain.md). As a page's they are
 * started once, found by Studio, and counted when one is missing.
 */
export const LAYOUT_PAGE = "layout";
export const LAYOUT_SECTION = "copy";

function layoutPage(
  id: string,
  template: string,
  content: unknown,
): RouteDefinition {
  return RouteDefinitionSchema.parse({
    id,
    path: `/${id}`,
    title: "Layout",
    description: "The words of the site's menu and footer",
    copy: "brain",
    navigation: { show: false },
    sections: [{ id: LAYOUT_SECTION, template, content }],
  });
}

/** The layout's text in the default language, as a page's section. */
export function layoutCopyPage(
  copy: SiteLayoutCopy | undefined,
): RouteDefinition[] {
  return copy ? [layoutPage(LAYOUT_PAGE, copy.template, copy.content)] : [];
}

/**
 * The layout's text in every language it has default words in, each as a
 * page's section to start once: the default language's and each
 * translation's of a declared language.
 */
export function layoutCopyPages(
  copy: SiteLayoutCopy | undefined,
  languages: readonly string[] | undefined,
): RouteDefinition[] {
  if (!copy) return [];
  const [, ...others] = languages ?? [];
  return [
    ...layoutCopyPage(copy),
    ...others.flatMap((language) => {
      const content = Object.entries(copy.translations ?? {}).find(
        ([tag]) => tag.toLowerCase() === language.toLowerCase(),
      )?.[1];
      return content
        ? [
            layoutPage(
              `${language.toLowerCase()}:${LAYOUT_PAGE}`,
              copy.template,
              content,
            ),
          ]
        : [];
    }),
  ];
}

/** The layout's text in one language, as the page and section it is read as. */
export function layoutCopyIn(
  copy: SiteLayoutCopy | undefined,
  languages: readonly string[] | undefined,
  language: string,
): RouteDefinition | undefined {
  const isDefault =
    (languages?.[0] ?? language).toLowerCase() === language.toLowerCase();
  const id = isDefault
    ? LAYOUT_PAGE
    : `${language.toLowerCase()}:${LAYOUT_PAGE}`;
  const page = layoutCopyPages(copy, languages).find((p) => p.id === id);
  // A language without default words still reads a text the owner wrote.
  return page ?? (copy ? layoutPage(id, copy.template, undefined) : undefined);
}
