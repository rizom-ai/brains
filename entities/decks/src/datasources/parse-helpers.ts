import { recordFields } from "@brains/contracts";
import {
  deckFrontmatterSchema,
  type DeckEntity,
  type DeckWithData,
} from "../schemas/deck";

/**
 * A deck with its frontmatter and its slides, from an ordinary read: its
 * content is its slides, whatever they open with, and its frontmatter is
 * its metadata.
 */
export function parseDeckData(entity: DeckEntity): DeckWithData {
  const { fields, body } = recordFields(entity, "body");
  return { ...entity, frontmatter: deckFrontmatterSchema.parse(fields), body };
}
