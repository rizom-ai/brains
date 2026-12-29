import type { EntityDetail } from "./api";

/**
 * Mutable editor input is deliberately detached from the cached server
 * snapshot. Query cache updates never replace a dirty draft implicitly.
 */
export interface EditorDocument {
  entity: EntityDetail;
  draft: Record<string, unknown>;
  body: string;
  /** Its language versions by language, for a type with texts to translate. */
  versions?: Record<string, Record<string, unknown>>;
}

/** An entry's language versions by language, as it was opened. */
export function savedVersions(
  entity: EntityDetail,
): Record<string, Record<string, unknown>> | undefined {
  return entity.versions
    ? Object.fromEntries(
        entity.versions.map((version) => [version.language, version.texts]),
      )
    : undefined;
}

export function createEditorDocument(entity: EntityDetail): EditorDocument {
  const versions = savedVersions(entity);
  return {
    entity,
    draft: { ...entity.frontmatter },
    body: entity.body,
    ...(versions && { versions }),
  };
}
