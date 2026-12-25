/** What a text file holds when nothing was written into it yet. */
export type UnwrittenFile = "empty-content" | "empty-frontmatter";

/**
 * Whether an entity's text file is only begun: nothing in it, or frontmatter
 * with no fields. Git and many editors empty a file before they write it, so
 * a file like this is one still being written, not one a person emptied.
 */
export function unwrittenFile(text: string): UnwrittenFile | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return "empty-content";
  // Blank lines between the markers are an empty YAML file, read as a header.
  if (/^---(\s*\n---)?$/.test(trimmed)) return "empty-frontmatter";
  return undefined;
}
