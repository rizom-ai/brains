import type { RouterHistory } from "@tanstack/react-router";
import type { StudioWorkspaceInfo } from "./api";
import type { StudioWorkspaceQuery } from "./queries";

const TRANSIENT_WORKSPACE_QUERY_KEYS = new Set(["offset", "limit"]);

/** Hydrate stable URL fields only for workspaces that explicitly opt in. */
export function initialWorkspaceUrlQuery(
  workspace: Pick<StudioWorkspaceInfo, "urlQuery" | "presentTool"> | undefined,
  rawSearch: string,
): StudioWorkspaceQuery {
  if (workspace?.urlQuery !== true) return {};
  const query: Record<string, string> = {};
  const params = new URLSearchParams(rawSearch);
  for (const [key, value] of params) {
    if (!TRANSIENT_WORKSPACE_QUERY_KEYS.has(key)) query[key] = value;
  }
  if (workspace.presentTool && params.getAll("project").length > 1)
    query["project"] = "";
  if (
    params.has("projectScope") &&
    ["projectScope", "project", "projectKey"].some(
      (key) => params.getAll(key).length > 1,
    )
  )
    query["projectScope"] = "";
  return query;
}

/** Serialize canonical workspace filters without transient paging state. */
export function workspaceUrlSearch(query: StudioWorkspaceQuery): string {
  const search = new URLSearchParams();
  const entries = Object.entries(query)
    .filter(
      ([key, value]) =>
        !TRANSIENT_WORKSPACE_QUERY_KEYS.has(key) &&
        value !== undefined &&
        (typeof value !== "number" || Number.isFinite(value)),
    )
    .sort(([left], [right]) => left.localeCompare(right));
  for (const [key, value] of entries) search.set(key, String(value));
  const serialized = search.toString();
  return serialized ? `?${serialized}` : "";
}

export function workspaceUrlHref(
  pathname: string,
  query: StudioWorkspaceQuery,
): string {
  return `${pathname}${workspaceUrlSearch(query)}`;
}

function decoded(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

/** Whether two paths are one page: a pasted link spells its ":" either way. */
export function isSamePath(one: string, other: string): boolean {
  return decoded(one) === decoded(other);
}

/** An item, such as a message or a card, opens above its list. Switching
 * items stays on that one step; only go back if we actually came from the
 * requested list. */
export function navigateItemQuery(
  history: RouterHistory,
  pathname: string,
  itemKey: string,
  query: StudioWorkspaceQuery,
  currentPathname: string,
): void {
  if (!isSamePath(currentPathname, pathname)) return;
  const { search, state } = history.location;
  const href = workspaceUrlHref(pathname, query);
  if (query[itemKey]) {
    if (new URLSearchParams(search).has(itemKey)) history.replace(href, state);
    else history.push(href, { studioItemList: `${pathname}${search}` });
  } else if (
    "studioItemList" in state &&
    state.studioItemList === href &&
    history.canGoBack()
  ) {
    history.back();
  } else {
    history.replace(href);
  }
}

/**
 * Canonical filter changes replace their current history entry, never push —
 * and only while the workspace is still the open route. A follow-up launch
 * navigates away in the same tick, so an unguarded replace would rewrite the
 * launched destination back to the workspace and discard its handoff state.
 */
export function replaceWorkspaceUrlQuery(
  history: { replace(href: string): void },
  pathname: string,
  query: StudioWorkspaceQuery,
  currentPathname: string,
): void {
  if (!isSamePath(currentPathname, pathname)) return;
  history.replace(workspaceUrlHref(pathname, query));
}
