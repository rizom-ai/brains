import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import { isVisibleWithinScope } from "@brains/sdk/internal/entity-runtime";

/** Broadest to narrowest. A copy cannot start with a wider audience. */
export const noteDraftVisibilities: readonly [
  "public",
  "shared",
  "restricted",
] = ["public", "shared", "restricted"];
export type DraftVisibility = (typeof noteDraftVisibilities)[number];
export interface SourceNote {
  id: string;
  contentHash: string;
  visibility: DraftVisibility;
}
export const sourceNoteSchema: z.ZodType<SourceNote> = z.strictObject({
  id: z.string().min(1),
  contentHash: z.string().min(1),
  visibility: z.enum(noteDraftVisibilities),
});

export function draftAudiences(
  source: unknown,
  allowed: readonly string[] | undefined,
): DraftVisibility[] {
  const note = noteDraftVisibilities.find((value) => value === source);
  if (!note) return [];
  return noteDraftVisibilities.filter(
    (value) => isVisibleWithinScope(note, value) && allowed?.includes(value),
  );
}

const INBOX_LINK =
  /(?:^|(?:\r?\n){1,2})## Source\r?\n\r?\n\[Open the Inbox item\]\(entity:\/\/[^\r\n]+\)[ \t]*(?=\r?\n|$)/g;

/**
 * A note's writing, as a post or a Board card starts from it: the body the
 * brain reads, without Studio's Inbox link or an opening H1 that repeats the
 * title. The header is cut exactly where the brain cuts it. A header that is
 * unreadable, or an opening rule nothing closes, may hold private fields the
 * author meant as metadata: refused, never copied.
 */
export function noteWritingBody(
  markdown: string,
  title: string,
): string | undefined {
  const source = markdown.replace(/^\uFEFF/, "");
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
  const body = read.replace(INBOX_LINK, "").trim();
  const heading = /^#[ \t]+([^\r\n]+)/.exec(body);
  return heading?.[1]?.trim() === title.trim()
    ? body.slice(heading[0].length).trim()
    : body;
}
