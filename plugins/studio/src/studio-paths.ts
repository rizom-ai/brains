import { STUDIO_ACCOUNT_WORKSPACE_ID } from "@brains/contracts";

export type StudioPathTarget =
  | { kind: "home" }
  | { kind: "grouping"; grouping: string }
  | { kind: "images" }
  | { kind: "documents" }
  | { kind: "collection"; entityType: string }
  | { kind: "entity"; entityType: string; id: string }
  | { kind: "workspace"; workspaceId: string }
  | { kind: "not-found"; pathname: string };

/** Normalize the configured Studio mount for path formatting and matching. */
export function normalizeStudioBasePath(routePath: string): string {
  const withLeadingSlash = routePath.startsWith("/")
    ? routePath
    : `/${routePath}`;
  return withLeadingSlash === "/" ? "" : withLeadingSlash.replace(/\/+$/, "");
}

export function studioCollectionPath(
  routePath: string,
  entityType: string,
): string {
  return `${normalizeStudioBasePath(routePath)}/entities/${encodeURIComponent(entityType)}`;
}

export function studioGroupingPath(
  routePath: string,
  grouping: string,
): string {
  return `${normalizeStudioBasePath(routePath)}/groups/${encodeURIComponent(grouping)}`;
}

/** The page that shows the brain's images, opened on one when named. */
export function studioImagesPath(routePath: string, id?: string): string {
  const path = `${normalizeStudioBasePath(routePath)}/images`;
  return id === undefined ? path : `${path}?id=${encodeURIComponent(id)}`;
}

/** The page that shows the brain's documents, opened on one when named. */
export function studioDocumentsPath(routePath: string, id?: string): string {
  const path = `${normalizeStudioBasePath(routePath)}/documents`;
  return id === undefined ? path : `${path}?id=${encodeURIComponent(id)}`;
}

export function studioEntityPath(
  routePath: string,
  entityType: string,
  id: string,
): string {
  return `${studioCollectionPath(routePath, entityType)}/${encodeURIComponent(id)}`;
}

/** A new entry of a type, from the starter it names, if any. */
export function studioCreatePath(
  routePath: string,
  entityType: string,
  starter?: string,
): string {
  const url = new URL(
    studioCollectionPath(routePath, entityType),
    "https://brains.invalid",
  );
  url.searchParams.set("mode", "create");
  if (starter !== undefined) url.searchParams.set("starter", starter);
  return `${url.pathname}${url.search}`;
}

export function studioWorkspacePath(
  routePath: string,
  workspaceId: string,
): string {
  return `${normalizeStudioBasePath(routePath)}/workspaces/${encodeURIComponent(workspaceId)}`;
}

/**
 * Where Studio serves a workspace: a workspace placed on the Account is one
 * of its sections; any other has its own page.
 */
export function studioPlacedWorkspacePath(
  routePath: string,
  workspaceId: string,
  section: string,
): string {
  return section === "account"
    ? `${studioWorkspacePath(routePath, STUDIO_ACCOUNT_WORKSPACE_ID)}?section=${encodeURIComponent(workspaceId)}`
    : studioWorkspacePath(routePath, workspaceId);
}

/** Parse one canonical Studio pathname, decoding every route value exactly once. */
export function parseStudioPath(
  pathname: string,
  routePath: string,
): StudioPathTarget {
  const base = normalizeStudioBasePath(routePath);
  const homePath = base || "/";
  if (pathname === homePath) return { kind: "home" };

  const prefix = base === "" ? "" : base;
  if (prefix !== "" && !pathname.startsWith(`${prefix}/`)) {
    return { kind: "not-found", pathname };
  }
  const relative = pathname.slice(prefix.length);

  try {
    if (relative === "/images") return { kind: "images" };
    if (relative === "/documents") return { kind: "documents" };
    const groupingMatch = /^\/groups\/([^/]+)$/.exec(relative);
    if (groupingMatch?.[1])
      return {
        kind: "grouping",
        grouping: decodeURIComponent(groupingMatch[1]),
      };
    const collectionMatch = /^\/entities\/([^/]+)$/.exec(relative);
    if (collectionMatch?.[1]) {
      return {
        kind: "collection",
        entityType: decodeURIComponent(collectionMatch[1]),
      };
    }

    const entityMatch = /^\/entities\/([^/]+)\/(.+)$/.exec(relative);
    if (entityMatch?.[1] && entityMatch[2] && !relative.endsWith("/")) {
      return {
        kind: "entity",
        entityType: decodeURIComponent(entityMatch[1]),
        id: decodeURIComponent(entityMatch[2]),
      };
    }

    const workspaceMatch = /^\/workspaces\/([^/]+)$/.exec(relative);
    if (workspaceMatch?.[1]) {
      return {
        kind: "workspace",
        workspaceId: decodeURIComponent(workspaceMatch[1]),
      };
    }
  } catch {
    // Malformed percent encoding is an invalid route, not an editor target.
  }

  return { kind: "not-found", pathname };
}
