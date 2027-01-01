export {
  parseMarkdown,
  generateMarkdown,
  updateFrontmatterField,
} from "./markdown-frontmatter";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import { toString } from "mdast-util-to-string";
import { findWikiLinks } from "./wiki-link";
const remarkProcessor = remark();

const linkProcessor = remark().use(remarkGfm);

// One tilde is a character ("~5"); only two strike words through.
const lineProcessor = remark().use(remarkGfm, { singleTilde: false });

/** Read and render the same links. Unused definitions and code examples are
 * not citations. An omitted destination keeps the label, not a clickable link. */
export function markdownLinks(markdown: string): {
  destinations: ReadonlySet<string>;
  prose: string;
  /** The last top-level paragraph or list when it ends the document.
   * Offsets refer to the original Markdown. Definitions aren't visible. */
  trailingBlock:
    | {
        start: number;
        end: number;
        separate: boolean;
        type: "paragraph" | "list";
        /** A standalone introduction before a final list, following other copy. */
        introStart?: number;
        links: readonly { start: number; end: number; url: string }[];
      }
    | undefined;
  rewrite: (resolve: (url: string) => string | undefined) => string;
} {
  const tree = linkProcessor.parse(markdown);
  type Node = (typeof tree.children)[number];
  type Link = Extract<Node, { type: "link" | "linkReference" | "definition" }>;
  const nodes: Link[] = [];
  const prose: string[] = [];
  const definitions = new Map<string, string>();
  function visit(node: Node): void {
    if (node.type === "text") prose.push(node.value);
    else if (node.type === "definition") {
      if (!definitions.has(node.identifier))
        definitions.set(node.identifier, node.url);
      nodes.push(node);
    } else if (node.type === "link" || node.type === "linkReference")
      nodes.push(node);
    else if ("children" in node)
      for (const child of node.children) visit(child);
  }
  for (const node of tree.children) visit(node);
  const blocks = tree.children.filter((node) => node.type !== "definition");
  const last = blocks.at(-1);
  const range = last?.position;
  const prior = blocks.at(-2);
  const introStart =
    last?.type === "list" &&
    blocks.length > 2 &&
    (prior?.type === "paragraph" || prior?.type === "heading")
      ? prior.position?.start.offset
      : undefined;
  const trailingBlock =
    (last?.type === "paragraph" || last?.type === "list") &&
    range?.start.offset !== undefined &&
    range.end.offset !== undefined
      ? {
          start: range.start.offset,
          end: range.end.offset,
          separate: blocks.length > 1,
          type: last.type,
          ...(introStart !== undefined && { introStart }),
        }
      : undefined;
  const destinations = new Set<string>();
  const spans = nodes.flatMap((node) => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return [];
    const url =
      node.type === "linkReference"
        ? definitions.get(node.identifier)
        : node.url;
    if (node.type !== "definition" && url) destinations.add(url);
    return [{ start, end, url, node }];
  });
  return {
    destinations,
    prose: prose.join(" "),
    trailingBlock: trailingBlock && {
      ...trailingBlock,
      links: spans.flatMap(({ start, end, url }) =>
        url && start >= trailingBlock.start && end <= trailingBlock.end
          ? [{ start, end, url }]
          : [],
      ),
    },
    rewrite(resolve): string {
      let result = "";
      let cursor = 0;
      for (const { start, end, url, node } of spans) {
        const page = url && destinations.has(url) && resolve(url);
        result += markdown.slice(cursor, start);
        cursor = end;
        const labelEnd =
          node.type === "definition"
            ? start
            : (node.children.at(-1)?.position?.end.offset ?? start + 1);
        const label =
          markdown[start] === "["
            ? markdown.slice(start + 1, labelEnd)
            : undefined;
        if (!page) {
          if (node.type === "definition") continue;
          // A bare address would be linked again by GFM. Keep it as an example.
          if (label === undefined && url && !/^(?:https?:|mailto:)/i.test(url))
            continue;
          const text = label ?? toString(node);
          result +=
            label === undefined || /(?:https?:\/\/|www\.)/i.test(text)
              ? "`" + text.replaceAll("`", "%60") + "`"
              : text;
          continue;
        }
        if (node.type === "linkReference") {
          result += markdown.slice(start, end);
          continue;
        }
        const target = page.replaceAll("&", "&amp;");
        if (label === undefined) {
          result += `<${target}>`;
          continue;
        }
        // Preserve the original label, optional title and angle brackets. Rebuild
        // escaped destinations from the parsed label rather than guessing offsets.
        const prefix = /^(?:\]\(\s*<?|\[.*?\]:\s*<?)/s.exec(
          markdown.slice(labelEnd, end),
        )?.[0];
        const offset = labelEnd + (prefix?.length ?? 0);
        const destination =
          /[()]/.test(target) && !prefix?.endsWith("<")
            ? `<${target}>`
            : target;
        if (prefix && markdown.startsWith(node.url, offset))
          result +=
            markdown.slice(start, offset) +
            destination +
            markdown.slice(offset + node.url.length, end);
        else if (node.type === "definition")
          result += `[${node.label}]: <${target}>`;
        else result += `[${label}](<${target}>)`;
      }
      return result + markdown.slice(cursor);
    },
  };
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
 * One line of Markdown as people read it: its words without the marks for
 * emphasis, code, strikethrough and links. Characters that mark nothing stay,
 * and so does a line that is nothing but marks.
 */
export function plainMarkdownLine(line: string): string {
  const linked = findWikiLinks(line).reduceRight(
    (text, { from, to, target, words }) =>
      text.slice(0, from) + (words ?? target) + text.slice(to),
    line,
  );
  // The dot before it keeps the line a paragraph: "1. First" opens no list.
  const plain = toString(lineProcessor.parse(`.${linked}`))
    .slice(1)
    .trim();
  return plain || line;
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
