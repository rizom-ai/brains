import { plainMarkdownLine } from "@brains/utils/markdown";

/**
 * Whether a heading's text is the title: as it is written there, or without
 * its Markdown marks, as a title taken from the text has none.
 */
export function repeatsTitle(
  heading: string | undefined,
  title: string,
): boolean {
  const written = heading?.trim();
  if (!written) return false;
  const wanted = title.trim();
  return written === wanted || plainMarkdownLine(written) === wanted;
}
