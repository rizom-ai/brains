import type { WikiLinkResolver } from "@brains/contracts";
import { formatEntryAddress } from "@brains/utils/entry-address";
import { parseWikiTarget } from "@brains/utils/wiki-link";

/** The fields of a route that say which entry's page it is. */
interface EntryRoute {
  path: string;
  sourceEntityType?: string | undefined;
  sourceEntityId?: string | undefined;
}

/**
 * Every entry with a page on this site, as `type/id` to its address. An
 * entry without a page (a draft in production, a type with no detail
 * template) is not here, so a link to it shows as its words.
 */
export function siteLinks(
  routes: ReadonlyArray<EntryRoute>,
): Record<string, string> {
  const links: Record<string, string> = {};
  for (const route of routes) {
    if (!route.sourceEntityType || !route.sourceEntityId) continue;
    const key = `${route.sourceEntityType}/${route.sourceEntityId}`;
    // The first route for an entry is its page in the site's own language.
    links[key] ??= route.path;
  }
  return links;
}

/**
 * Resolves a link's target, `type/id` or a short `id`, to its page, and
 * `@brain/type/id` to the page that brain gave for its entry. A short id
 * resolves only where exactly one of this brain's entries has it, as
 * Obsidian would.
 */
export function createSiteLinkResolver(
  links: Readonly<Record<string, string>>,
): WikiLinkResolver {
  const byId = new Map<string, string[]>();
  for (const key of Object.keys(links)) {
    // Another brain's entry is named by its address only.
    if (key.startsWith("@")) continue;
    const id = key.slice(key.lastIndexOf("/") + 1);
    byId.set(id, [...(byId.get(id) ?? []), key]);
  }
  return (target) => {
    const { brain, type, id } = parseWikiTarget(target);
    if (brain !== undefined) {
      return type === undefined
        ? undefined
        : links[formatEntryAddress({ brain, type, id })];
    }
    if (type) return links[`${type}/${id}`];
    const keys = byId.get(id) ?? [];
    const only = keys.length === 1 ? keys[0] : undefined;
    return only === undefined ? undefined : links[only];
  };
}
