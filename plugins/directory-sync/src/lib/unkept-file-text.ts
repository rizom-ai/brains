import type { ServiceEntityMirrorClient } from "@brains/sdk/internal/service-runtime";
import {
  extractFromBrainsFromMarkdown,
  extractGroupsFromMarkdown,
  startingVisibility,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import {
  FRONTMATTER_BLOCK,
  readMarkdownFrontmatter,
} from "@brains/utils/markdown-frontmatter";

/**
 * The document a text entity's file holds: in the form its type writes, over
 * the text as it is stored when an earlier release stored some that form has
 * no place for. The header is always the written one, as it says who reads
 * the entity.
 */
export function documentOf(
  entityService: Pick<
    ServiceEntityMirrorClient,
    "serializeEntity" | "unkeptText"
  >,
  entity: BaseEntity,
): string {
  const { content, entityType } = entity;
  const written = entityService.serializeEntity(entity);
  if (entityService.unkeptText(content, written, entityType).length === 0)
    return written;
  const header = FRONTMATTER_BLOCK.exec(written)?.[0] ?? "";
  return `${header}${readMarkdownFrontmatter(content).content}`;
}

/** What a file's text is, read as its entity's. */
export interface FileReading {
  /** The entity's document, had it been written from the file. */
  stored: string | undefined;
  /** Why text in the file would not be in it, a message for each passage. */
  unkept: string[];
}

/**
 * A text file as the brain would store it, and the text it would not store.
 * A file that does not read as its type is all text the brain does not hold.
 * Who reads the entity is what the file says, never what the entity does: a
 * file without its entity's tier or groups does not say what it says.
 */
export function readFileAsStored(
  entityService: Pick<
    ServiceEntityMirrorClient,
    | "deserializeEntity"
    | "serializeEntity"
    | "unkeptText"
    | "getEntityTypeConfig"
  >,
  entity: BaseEntity,
  text: string,
): FileReading {
  const { entityType } = entity;
  const { groups: _groups, ...record } = entity;
  try {
    const groups = extractGroupsFromMarkdown(text);
    const stored = entityService.serializeEntity({
      ...record,
      visibility: startingVisibility(entityType, entityService),
      ...entityService.deserializeEntity(text, entityType),
      id: entity.id,
      entityType,
      ...(groups && { groups }),
      fromBrains: extractFromBrainsFromMarkdown(text),
      content: text,
    });
    return {
      stored,
      unkept: entityService.unkeptText(text, stored, entityType),
    };
  } catch (error) {
    return {
      stored: undefined,
      unkept: [getErrorMessage(error, "The file does not read as its type")],
    };
  }
}
