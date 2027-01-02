import type { Logger } from "@brains/utils/logger";
import {
  headerlessDocument,
  readMarkdownFrontmatter,
} from "@brains/utils/markdown-frontmatter";
import { excerpt, RefusedTextError } from "@brains/utils/unkept-text";
import {
  framedDocument,
  headerText,
  type EntitySerializer,
} from "./entity-serializer";
import { EntityValidationError } from "./errors";
import type { BaseEntity, EntityJobOptions } from "./types";
import { sameBodyText } from "./unkept-body-text";

/** A write that is about to be stored. */
export interface WrittenText {
  /** What its writer handed in, its content the whole document. */
  readonly entity: BaseEntity;
  /** The document it is stored as. */
  readonly markdown: string;
  /** The document it replaces; none for a create. */
  readonly replaced?: string | undefined;
  readonly bodyWrittenBy: EntityJobOptions["bodyWrittenBy"];
}

/** A document as its type writes it, read on its own. */
function restated(
  serializer: EntitySerializer,
  entity: BaseEntity,
  content: string,
): string {
  const { id, entityType } = entity;
  return serializer.serializeEntity({
    ...entity,
    ...serializer.deserializeEntity(content, entityType),
    id,
    entityType,
    content,
  });
}

/** Whether a write hands the stored text back, in either form a read has. */
function handsBack(
  serializer: EntitySerializer,
  { entityType, content }: BaseEntity,
  replaced: string,
): boolean {
  if (sameBodyText(replaced, content)) return true;
  try {
    const read = serializer.deserializeEntity(replaced, entityType).content;
    return (
      read !== undefined &&
      sameBodyText(
        serializer.asDocument({ entityType, content: read }, "body").content,
        content,
      )
    );
  } catch {
    // A row its type cannot read was not read by this writer either.
    return false;
  }
}

/** A document's header over the text another one holds. */
function overTextOf(markdown: string, replaced: string): string {
  const header = headerText(markdown);
  const { content } = readMarkdownFrontmatter(replaced);
  return framedDocument(
    header === undefined
      ? headerlessDocument(content)
      : `${header}\n${content}`,
  );
}

/** The database reads a text back only up to the first of these. */
const NUL = "\0";

/** A text the database gives back whole. */
export const withoutNul = (text: string): string => text.replaceAll(NUL, "");

/** Why a text with a NUL is refused: where the first one stands. */
function nulMessage(document: string): string {
  const [line = ""] = (document.split(NUL)[0] ?? "").split("\n").slice(-1);
  const where =
    line.trim() === ""
      ? "A line of the text"
      : `The text after ${excerpt(line)}`;
  return `${where} cannot be kept: a NUL character stands there. Remove it, and save again.`;
}

/**
 * The document a write stores, which never loses words a person wrote.
 *
 * Text its type has no place for refuses the write, and the refusal says
 * where the text stands. Only a body the brain wrote itself, as its writer
 * states (`bodyWrittenBy`), is fitted to the type: what has no place is left
 * out and logged.
 *
 * An update that hands the stored text back writes no text: it changes
 * fields, and the words the body states them in. A row an earlier release
 * stored with text that has no place keeps its body as it is, unless the
 * body states the changed field: that one is refused.
 *
 * A NUL character refuses a person's text too: the words compared here are
 * those handed to the database, which gives back none that follow one.
 */
export function documentKeepingText(
  serializer: EntitySerializer,
  logger: Logger,
  { entity, markdown, replaced, bodyWrittenBy }: WrittenText,
): string {
  const { entityType } = entity;
  if (markdown.includes(NUL)) {
    if (bodyWrittenBy !== "brain")
      throw new EntityValidationError(
        entityType,
        new RefusedTextError([nulMessage(markdown)]),
      );
    return documentKeepingText(serializer, logger, {
      entity: { ...entity, content: withoutNul(entity.content) },
      markdown: withoutNul(markdown),
      replaced,
      bodyWrittenBy,
    });
  }
  const unkept = (written: string, stored: string): string[] =>
    serializer.unkeptText(written, stored, entityType);

  const withoutPlace = ((): string[] | { kept: string } => {
    if (replaced === undefined || !handsBack(serializer, entity, replaced))
      return unkept(entity.content, markdown);
    if (unkept(replaced, markdown).length === 0) return [];
    const loose = unkept(replaced, restated(serializer, entity, replaced));
    if (loose.length === 0) return [];
    const kept = overTextOf(markdown, replaced);
    return sameBodyText(restated(serializer, entity, kept), markdown)
      ? { kept }
      : loose;
  })();

  if ("kept" in withoutPlace) return withoutPlace.kept;
  if (withoutPlace.length === 0) return markdown;
  if (bodyWrittenBy !== "brain")
    throw new EntityValidationError(
      entityType,
      new RefusedTextError(withoutPlace),
    );
  logger.debug("Left out text the brain wrote that its type has no place for", {
    entityType,
    id: entity.id,
    leftOut: withoutPlace,
  });
  return markdown;
}
