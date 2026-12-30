import type { FetchLike } from "@brains/utils/fetch-like";
import { studioTypeHierarchy } from "../../src/config";
import type {
  EntityDetail,
  EntityTypeInfo,
  FieldDescriptor,
  StudioWorkspaceInfo,
} from "../../ui-react/src/api";

/** A type everything is allowed in, as Studio's type list describes it. */
export function fakeType(
  entityType: string,
  label: string,
  overrides: Partial<EntityTypeInfo> = {},
): EntityTypeInfo {
  return {
    entityType,
    label: `${label}s`,
    singularLabel: label,
    classification: "content",
    isSingleton: false,
    hasBody: true,
    count: 1,
    hierarchy: studioTypeHierarchy(entityType),
    capabilities: {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      canExtract: false,
      canPublish: false,
      canAssist: true,
    },
    ...overrides,
  };
}

/** A stored entry, as the editor reads it. */
export function fakeEntry(
  entityType: string,
  id: string,
  frontmatter: Record<string, unknown>,
  body = `The text of ${id}.`,
): EntityDetail {
  return {
    id,
    entityType,
    frontmatter,
    body,
    contentHash: `${id}-1`,
    created: "2026-12-01T00:00:00.000Z",
    updated: "2026-12-01T00:00:00.000Z",
  };
}

export interface FakeStudio {
  types: EntityTypeInfo[];
  entries: EntityDetail[];
  fields?: FieldDescriptor[];
  workspaces?: StudioWorkspaceInfo[];
  /** Answers a request itself, before the defaults; undefined leaves it. */
  answer?: (url: URL, init?: RequestInit) => Promise<Response> | undefined;
}

/** Studio's own reads, answered from a list of entries. */
export function fakeStudio(studio: FakeStudio): FetchLike {
  return async (input, init) => {
    const url = new URL(String(input), "http://brain.test");
    const own = studio.answer?.(url, init);
    if (own) return own;
    const type = url.searchParams.get("type");
    const id = url.searchParams.get("id");
    if (url.pathname.endsWith("/api/types"))
      return Response.json({
        types: studio.types,
        workspaces: studio.workspaces ?? [],
        mediaCounts: {},
      });
    if (url.pathname.endsWith("/api/schema"))
      return Response.json({
        entityType: type,
        format: "frontmatter",
        isSingleton: false,
        hasBody: true,
        fields: studio.fields ?? [],
      });
    if (url.pathname.endsWith("/api/hierarchy")) {
      const entities = studio.entries.filter(
        (entry) => entry.entityType === type,
      );
      return Response.json({ entities, folders: [], total: entities.length });
    }
    if (url.pathname.endsWith("/api/entities") && !init?.method) {
      const entity = studio.entries.find(
        (entry) => entry.entityType === type && entry.id === id,
      );
      return entity
        ? Response.json({ entity })
        : Response.json({ error: "Not found" }, { status: 404 });
    }
    return Response.json({ directorySync: null, git: null, agents: [] });
  };
}
