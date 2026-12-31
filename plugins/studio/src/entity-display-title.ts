import { type BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { splitEntityContent } from "./editor-content";
import type { StudioContext } from "./studio-context";

/** Entity adapters own title derivation; Studio must not reinterpret source. */
/** How Studio names an entry; the same rule the ⌘K palette uses. */
export function entityDisplayTitle(
  context: StudioContext,
  entity: BaseEntity,
): string | undefined {
  // Studio reads a declared type as stored, while its title is derived from
  // the record as the type reads it: the body, not the document.
  const declared = context.shapes.metadataFromFrontmatter(entity.entityType);
  const { body, frontmatter } = splitEntityContent(
    entity.entityType,
    entity.content,
    context,
  );
  const derived = context.shapes.displayTitle(
    declared ? { ...entity, content: body } : entity,
  );
  if (derived?.trim()) return derived;
  // A type that derives none calls its entry by the title written in it, or
  // by the name where it keeps one there, as agents and skills do.
  for (const field of ["title", "name"]) {
    const written = frontmatter[field];
    if (typeof written === "string" && written.trim()) return written.trim();
  }
  return undefined;
}
