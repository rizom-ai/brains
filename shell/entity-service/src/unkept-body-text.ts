import {
  asidesOf,
  unkeptText,
  unkeptTextMessage,
  type BodyShape,
  type UnkeptText,
} from "@brains/utils/unkept-text";
import { isPlainRecord } from "@brains/utils/predicates";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { stableJson } from "./entity-revision";

/** How many passages a refusal names before it only counts them. */
const MAX_NAMED = 5;

interface DocumentParts {
  readonly header: Readonly<Record<string, unknown>>;
  readonly body: string;
}

/** A document's header and body; none when its header does not parse. */
function partsOf(markdown: string): DocumentParts | undefined {
  try {
    const { data, content } = readMarkdownFrontmatter(markdown);
    return { header: isPlainRecord(data) ? data : {}, body: content };
  } catch {
    // Kept for an editor to repair, as written: nothing of it is dropped.
    return undefined;
  }
}

/** Whether two documents say the same under their headers. */
export function sameBodyText(one: string, other: string): boolean {
  const [body, otherBody] = [partsOf(one)?.body, partsOf(other)?.body];
  return body !== undefined && body.trim() === otherBody?.trim();
}

/** A header value's text, its keys included: a record's keys can be written in a body. */
function textOfValue(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  if (value instanceof Date) return [value.toISOString()];
  if (Array.isArray(value)) return value.flatMap(textOfValue);
  return isPlainRecord(value)
    ? Object.entries(value).flatMap(([key, item]) => [
        key,
        ...textOfValue(item),
      ])
    : [String(value)];
}

/** Whether a passage is the title line of a document whose header states it. */
function isTitleLine(title: unknown, { under, text }: UnkeptText): boolean {
  const written = /^#[ \t]+(.*?)[ \t]*$/u.exec(text)?.[1];
  return (
    under.length === 0 &&
    written !== undefined &&
    typeof title === "string" &&
    written.toLowerCase() === title.trim().toLowerCase()
  );
}

/** What of a document's text is asked about. */
export interface UnkeptTextOptions {
  /**
   * Leave out what a file holds beside its text, for whoever keeps it: its
   * comments, and a title above everything else.
   */
  readonly withoutAsides?: boolean | undefined;
}

/**
 * Why the text under a document's header would not be stored, a message for
 * each passage its stored form does not hold. What the type moves from the
 * body to its header is held there.
 */
export function unkeptBodyText(
  markdown: string,
  stored: string,
  type: {
    readonly shape: BodyShape | undefined;
    /** Set for a type whose record is its fields alone. */
    readonly fieldsOnly: boolean;
  },
  { withoutAsides = false }: UnkeptTextOptions = {},
): string[] {
  const written = partsOf(markdown);
  const kept = partsOf(stored);
  if (!written || !kept || written.body.trim() === "") return [];
  const moved = Object.entries(kept.header).flatMap(([key, value]) =>
    stableJson(value) === stableJson(written.header[key])
      ? []
      : textOfValue(value),
  );
  const { shape } = type;
  const isAside = withoutAsides ? asidesOf(written.body) : undefined;
  const unkept = unkeptText(
    written.body,
    [...moved, kept.body].join("\n\n"),
    (passage) =>
      isTitleLine(kept.header["title"], passage) ||
      shape?.isLayout?.(passage) === true ||
      isAside?.(passage) === true,
  );
  const named = unkept
    .slice(0, MAX_NAMED)
    .map((passage) =>
      unkeptTextMessage(
        passage,
        type.fieldsOnly && !shape
          ? "An entry of this type keeps its fields, and no text under them."
          : shape?.accepts?.(passage.under),
      ),
    );
  return unkept.length > MAX_NAMED
    ? [...named, `${unkept.length - MAX_NAMED} more passages have no place.`]
    : named;
}
