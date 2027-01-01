import {
  canonicalContentVisibilitySchema,
  type ContentVisibility,
  type EntityContentForm,
} from "@brains/contracts";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import { isVisibleWithinScope } from "@brains/sdk/internal/entity-runtime";
import { repeatsTitle } from "./repeated-title";

export interface SourceNote {
  id: string;
  contentHash: string;
  visibility: ContentVisibility;
}
export const sourceNoteSchema: z.ZodType<SourceNote> = z.strictObject({
  id: z.string().min(1),
  contentHash: z.string().min(1),
  visibility: canonicalContentVisibilitySchema,
});

export function draftAudiences(
  source: unknown,
  allowed: readonly string[] | undefined,
): ContentVisibility[] {
  const audiences = canonicalContentVisibilitySchema.options;
  const note = audiences.find((value) => value === source);
  if (!note) return [];
  return audiences.filter(
    (value) => isVisibleWithinScope(note, value) && allowed?.includes(value),
  );
}

/** Where Studio says a note comes from: an Inbox item, or a conversation. */
const SOURCE_LINK =
  /(?:^|(?:\r?\n){1,2})## Source\r?\n\r?\n\[[^\]\r\n]+\]\((?:entity:\/\/|\/chat\?)[^\r\n]+\)[ \t]*(?=\r?\n|$)/g;

/**
 * A note's writing, as a post or a Board card starts from it: the body the
 * brain reads, without Studio's source link or an opening H1 that repeats the
 * title. A document's header is cut exactly where the brain cuts it. A
 * header that is unreadable, or an opening rule nothing closes, may hold
 * private fields the author meant as metadata: refused, never copied. A
 * body states no header: whatever it opens with is writing.
 */
export function noteWritingBody(
  markdown: string,
  title: string,
  form: EntityContentForm,
): string | undefined {
  const source = markdown.replace(/^\uFEFF/, "");
  if (form === "body") return writingOf(source, title);
  const opensBlock = source.startsWith("---") && source[3] !== "-";
  const firstLineEnd = source.search(/\r?\n/);
  if (
    opensBlock &&
    (firstLineEnd === -1 || source.indexOf("\n---", firstLineEnd) === -1)
  )
    return undefined;
  const read = ((): string | undefined => {
    try {
      return readMarkdownFrontmatter(source).content;
    } catch {
      // An unreadable header is refused; its text never becomes writing.
      return undefined;
    }
  })();
  if (read === undefined) return undefined;
  return writingOf(read, title);
}

/** A body without Studio's source link or an opening H1 that repeats the title. */
function writingOf(read: string, title: string): string {
  const body = read.replace(SOURCE_LINK, "").trim();
  const heading = /^#[ \t]+([^\r\n]+)/.exec(body);
  return heading && repeatsTitle(heading[1], title)
    ? body.slice(heading[0].length).trim()
    : body;
}
