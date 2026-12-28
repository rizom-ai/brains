import {
  studioWorkspacePath,
  type StudioPathTarget,
} from "../../src/studio-paths";
import type { StudioWorkspaceInfo } from "./api";

/** In the address of an entry with a page of its own: open the editor all the same. */
export const IN_EDITOR = "in=editor";

/**
 * Where an entry opens when its kind has a page of its own, wherever it is
 * opened from: the Library, a search, a link in a note or an answer. So does
 * the kind's list, where that page is the list as well.
 */
export function ownPageHref(
  workspaces: readonly StudioWorkspaceInfo[],
  target: StudioPathTarget,
  search: string,
  base: string,
): string | null {
  if (target.kind !== "entity" && target.kind !== "collection") return null;
  const page = workspaces.find(
    ({ opens }) => opens?.entityType === target.entityType,
  );
  if (!page?.opens) return null;
  const { queryKey, list } = page.opens;
  const asked = new URLSearchParams(search);
  let state: URLSearchParams;
  if (target.kind === "entity") {
    if (search.includes(IN_EDITOR)) return null;
    state = new URLSearchParams({ [queryKey]: target.id });
  } else {
    if (!list || asked.get("mode") === "create") return null;
    state = new URLSearchParams(list);
    for (const key of ["q", "status"]) {
      const value = asked.get(key);
      if (value) state.set(key, value);
    }
  }
  return `${studioWorkspacePath(base, page.id)}?${state}`;
}
