import { isRecord } from "@brains/utils/is-record";
import { studioEntityPath } from "../../src/studio-paths";
import { WIKI_LINK_SOURCE, parseWikiTarget } from "@brains/utils/wiki-link";

/**
 * A short `[[id]]` names no type, so its page is found when it is followed:
 * its link carries this marker. Like the image marker, it survives
 * sanitizing but is never fetched.
 */
export const WIKI_LINK_MARKER = "https://studio-wiki-link.invalid/?id=";

const WIKI_LINK = new RegExp(WIKI_LINK_SOURCE, "g");

interface MdNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
}

function isMdNode(value: unknown): value is MdNode {
  return isRecord(value) && typeof value["type"] === "string";
}

function splitText(text: string, basePath: string): MdNode[] {
  const parts: MdNode[] = [];
  let last = 0;
  for (const match of text.matchAll(WIKI_LINK)) {
    const target = match[1] ?? "";
    const { brain, type, id } = parseWikiTarget(target);
    if (!id) continue;
    if (match.index > last)
      parts.push({ type: "text", value: text.slice(last, match.index) });
    const words = (match[2] ?? target).trim();
    // Another brain's entry has no page in Studio: it shows as its words.
    if (brain !== undefined) {
      parts.push({ type: "text", value: words });
      last = match.index + match[0].length;
      continue;
    }
    parts.push({
      type: "link",
      url: type
        ? studioEntityPath(basePath, type, id)
        : `${WIKI_LINK_MARKER}${encodeURIComponent(id)}`,
      children: [{ type: "text", value: (match[2] ?? target).trim() }],
    });
    last = match.index + match[0].length;
  }
  if (parts.length === 0) return [{ type: "text", value: text }];
  if (last < text.length) parts.push({ type: "text", value: text.slice(last) });
  return parts;
}

/**
 * Makes `[[type/id|words]]` in text a link to the entry's Studio page, and
 * a short `[[id]]` a link found when followed. Code and existing links are
 * left alone.
 */
export function linkWikiText(node: unknown, basePath: string): void {
  if (!isMdNode(node) || !node.children) return;
  if (node.type === "link" || node.type === "linkReference") return;
  node.children = node.children.flatMap((child) =>
    child.type === "text" && typeof child.value === "string"
      ? splitText(child.value, basePath)
      : [child],
  );
  for (const child of node.children) linkWikiText(child, basePath);
}

/** The remark plugin: links to entries, for Studio's rendered Markdown. */
export function wikiLinkRemarkPlugin(
  basePath: () => string,
): () => (tree: unknown) => void {
  return () => (tree) => linkWikiText(tree, basePath());
}
