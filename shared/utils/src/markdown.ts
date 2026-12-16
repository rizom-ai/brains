export {
  parseMarkdown,
  generateMarkdown,
  updateFrontmatterField,
} from "./markdown-frontmatter";
import { remark } from "remark";
import { toString } from "mdast-util-to-string";
const remarkProcessor = remark();

/** Top-level sections for a local reading index. Never index code blocks, raw HTML or link destinations. */
export function markdownSections(markdown: string): [string, string][] {
  const sections: [string, string][] = [];
  for (const node of remarkProcessor.parse(markdown).children) {
    if (node.type === "heading" && node.depth >= 2 && node.depth <= 3) {
      sections.push([toString(node, { includeHtml: false }).trim(), ""]);
      continue;
    }
    const section = sections.at(-1);
    if (
      section &&
      !section[1] &&
      (node.type === "paragraph" || node.type === "list")
    ) {
      section[1] = toString(node, { includeHtml: false }).slice(0, 180);
    }
  }
  return sections;
}

/**
 * Strip markdown formatting from text to get plain text
 */
export function stripMarkdown(text: string): string {
  const tree = remarkProcessor.parse(text);
  return toString(tree);
}

/**
 * First top-level Markdown heading as plain text, excluding code and HTML.
 * `depth` keeps only headings of that level, e.g. 1 for a `#` title.
 */
export function firstMarkdownHeading(
  markdown: string,
  options: { depth?: number } = {},
): string | undefined {
  const heading = remarkProcessor
    .parse(markdown)
    .children.find(
      (node) =>
        node.type === "heading" &&
        (options.depth === undefined || node.depth === options.depth),
    );
  const title = heading ? toString(heading).trim() : "";
  return title || undefined;
}
