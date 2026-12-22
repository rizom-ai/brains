export {
  parseMarkdown,
  generateMarkdown,
  updateFrontmatterField,
} from "./markdown-frontmatter";
import { remark } from "remark";
import { toString } from "mdast-util-to-string";
const remarkProcessor = remark();

/** Replace only literal Markdown destinations. Keep the author's formatting,
 * link labels, examples in code, and all other prose byte-for-byte. */
export function rewriteMarkdownLinks(
  markdown: string,
  replace: (url: string) => string | undefined,
): string {
  const tree = remarkProcessor.parse(markdown);
  let result = "";
  let cursor = 0;
  function visit(node: (typeof tree.children)[number]): void {
    if (node.type === "link" || node.type === "definition") {
      const replacement = replace(node.url);
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (!replacement || start === undefined || end === undefined) return;
      // Start beyond the label, which can itself contain the same URL.
      const from =
        node.type === "link" && markdown[start] === "["
          ? (node.children.at(-1)?.position?.end.offset ?? start + 1)
          : start;
      const prefix = /^(?:<|\]\(\s*<?|\[.*?\]:\s*<?)/s.exec(
        markdown.slice(from, end),
      );
      if (!prefix) return;
      const offset = from + prefix[0].length;
      if (
        offset + node.url.length > end ||
        !markdown.startsWith(node.url, offset)
      )
        return;
      result += markdown.slice(cursor, offset) + replacement;
      cursor = offset + node.url.length;
    } else if ("children" in node) {
      for (const child of node.children) visit(child);
    }
  }
  for (const child of tree.children) visit(child);
  return result + markdown.slice(cursor);
}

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
