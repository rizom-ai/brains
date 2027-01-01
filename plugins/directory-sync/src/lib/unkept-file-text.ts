import type { ServiceEntityMirrorClient } from "@brains/sdk/internal/service-runtime";
import {
  extractFromBrainsFromMarkdown,
  extractGroupsFromMarkdown,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";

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
 */
export function readFileAsStored(
  entityService: Pick<
    ServiceEntityMirrorClient,
    "deserializeEntity" | "serializeEntity" | "unkeptText"
  >,
  entity: BaseEntity,
  text: string,
): FileReading {
  const { entityType } = entity;
  try {
    const groups = extractGroupsFromMarkdown(text);
    const stored = entityService.serializeEntity({
      ...entity,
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
