import type { EntityMarkdownCodec } from "@brains/sdk/entities";
import {
  noteFrontmatterSchema,
  type NoteFrontmatter,
  type noteMetadataSchema,
} from "../schemas/note";

/** Reserve one character for the ellipsis; split long tokens only when necessary. */
function limitFallbackTitle(title: string | undefined): string | undefined {
  if (title === undefined) return undefined;
  const characters = Array.from(title);
  if (characters.length <= 80) return title;
  const prefix = characters.slice(0, 79).join("");
  const boundary = /\s/u.test(characters[79] ?? "")
    ? prefix
    : prefix.replace(/\s+\S*$/u, "");
  return `${boundary.trimEnd()}…`;
}

function extractH1(markdown: string): string | null {
  const h1Match = markdown.match(/^#\s+(.+)$/m);
  return h1Match?.[1]?.trim() ?? null;
}

/**
 * A note's title: the one its frontmatter states, else its body's H1, else
 * its first nonblank body line (bounded), else Untitled. A heading that only
 * says "Untitled" counts as none.
 */
export function noteTitle(stated: string | undefined, body: string): string {
  // A heading that only says "Untitled" is a placeholder, not a title.
  const placeholder = /^#{1,6}\s+untitled\s*$/i;
  const named = body
    .split(/\r?\n/)
    .filter((line) => !placeholder.test(line.trim()))
    .join("\n");
  const firstLine = named.split(/\r?\n/).find((line) => line.trim());
  return (
    [
      stated?.trim(),
      extractH1(named),
      limitFallbackTitle(firstLine?.trim().replace(/^#{1,6}\s+/, "")),
    ].find((candidate) => (candidate?.length ?? 0) > 0) ?? "Untitled"
  );
}

/** The note fields a document's frontmatter states. */
function statedFields(frontmatter: Record<string, unknown>): NoteFrontmatter {
  const parsed = noteFrontmatterSchema.safeParse(frontmatter);
  return parsed.success ? parsed.data : {};
}

/**
 * A note's frontmatter is its metadata: the title, its generation status and
 * the error a failed one recorded. A note is markdown the user may have
 * written by hand, so its title is written back only when the file states
 * it, and a note whose file states nothing is stored as its body alone.
 */
export const noteMarkdown: EntityMarkdownCodec<typeof noteMetadataSchema> = {
  decode: ({ content, frontmatter }) => {
    const stated = statedFields(frontmatter);
    return {
      content,
      metadata: {
        title: noteTitle(stated.title, content),
        ...(stated.status && { status: stated.status }),
        ...(stated.error && { error: stated.error }),
        ...(stated.superseded && { superseded: true as const }),
        ...(stated.supersededBy && { supersededBy: stated.supersededBy }),
        // A blank stated title states nothing: the title is derived.
        ...(stated.title?.trim() && { titleStated: true }),
      },
    };
  },
  // The body as handed; the serializer frames it as it frames every write.
  encode: ({ content, metadata }) => ({
    content,
    frontmatter: {
      ...(metadata.titleStated === true && { title: metadata.title }),
      ...(metadata.status !== undefined && { status: metadata.status }),
      ...(metadata.error !== undefined && { error: metadata.error }),
      ...(metadata.superseded && { superseded: true }),
      ...(metadata.supersededBy && { supersededBy: metadata.supersededBy }),
    },
  }),
};
