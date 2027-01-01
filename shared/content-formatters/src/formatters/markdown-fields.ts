import type { Heading, RootContent } from "mdast";
import { z } from "@brains/utils/zod";
import type { FieldMapping } from "./field-mappings";

/**
 * Reading and writing the values of a structured body: field values by
 * dot path, and the text of the markdown nodes that hold them.
 */

export const recordSchema: z.ZodRecord<z.ZodString, z.ZodUnknown> = z.record(
  z.string(),
  z.unknown(),
);

/**
 * Escape line-leading '#' in string values so they stay paragraph text
 * when parsed back, instead of being re-read as section headings
 * (e.g. shell comments like "# install"). A line that opens with escaped
 * hashes already gains one more backslash, so every value reads back as
 * written.
 */
export function escapeBlockMarkup(value: string): string {
  return value.replace(/^(\s*)(\\*#)/gm, "$1\\$2");
}

/** An ATX heading line: up to three spaces, one to six `#`, then a space or the end. */
const ATX_HEADING = /^ {0,3}#{1,6}(?:[ \t]|$)/u;

/** The labels a level of the layout names, and the depth they sit at. */
export interface KnownHeadings {
  readonly depth: number;
  readonly labels: ReadonlySet<string>;
}

/** The headings `mappings` name at `depth`, compared without case. */
export function knownHeadings(
  mappings: readonly FieldMapping[],
  depth: number,
): KnownHeadings {
  return {
    depth,
    labels: new Set(mappings.map((mapping) => mapping.label.toLowerCase())),
  };
}

/**
 * Whether a node is a heading of the layout, the only kind that opens or
 * closes a section: one the layout writes (`## Label`), or one a hand edit
 * underlined whose text is a label `known` names at its depth, which the
 * next write states as `## Label`. Any other setext heading, a line over
 * a `---` or `===` underline, is text a value holds: a block of fields
 * between rules reads as one, and stays the value's.
 */
export function isLayoutHeading(
  node: RootContent,
  source: string,
  known?: KnownHeadings,
): node is Heading {
  if (node.type !== "heading") return false;
  const start = node.position?.start.offset;
  if (start !== undefined && ATX_HEADING.test(source.slice(start))) return true;
  return (
    node.depth === known?.depth &&
    known.labels.has(getHeadingText(node).trim().toLowerCase())
  );
}

/**
 * Get a value from an object by dot-notation path
 */
export function getValueByPath(obj: unknown, path: string): unknown {
  const parts = path.split(".");
  let current: unknown = obj;

  for (const part of parts) {
    const parsed = recordSchema.safeParse(current);
    if (!parsed.success) return undefined;
    current = parsed.data[part];
  }

  return current;
}

// Zod schema for text node validation
const textNodeSchema = z.object({
  type: z.literal("text"),
  value: z.string(),
});

/**
 * Extract text value from a node safely using Zod
 */
function extractTextValue(node: unknown): string {
  const parsed = textNodeSchema.safeParse(node);
  return parsed.success ? parsed.data.value : "";
}

/**
 * Get text content from a heading node
 */
export function getHeadingText(heading: Heading): string {
  const textNodes = heading.children.filter((child) => child.type === "text");
  return textNodes.map((node) => extractTextValue(node)).join("");
}

/**
 * Set a value in an object by dot-notation path
 */
export function setValueByPath(
  obj: Record<string, unknown>,
  path: string,
  value: unknown,
): void {
  const parts = path.split(".");
  let current = obj;

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!part) continue;

    const parsed = recordSchema.safeParse(current[part]);
    if (parsed.success) {
      current[part] = parsed.data;
      current = parsed.data;
      continue;
    }

    const next: Record<string, unknown> = {};
    current[part] = next;
    current = next;
  }

  const lastPart = parts[parts.length - 1];
  if (lastPart) {
    current[lastPart] = value;
  }
}

/**
 * A section's text as authored: the markdown source between its first and
 * last node, so links, code, quotes and headings inside it survive. The
 * template's placeholder comments are not content.
 */
export function getTextFromSection(
  content: RootContent[],
  source: string,
): string {
  const authored = content.filter((node) => !isPlaceholderComment(node));
  return unescapeBlockMarkup(sourceOf(authored, source));
}

/** The source text spanning `nodes`, or "" when there are none. */
export function sourceOf(
  nodes: readonly RootContent[],
  source: string,
): string {
  const start = nodes[0]?.position?.start.offset;
  const end = nodes.at(-1)?.position?.end.offset;
  if (start === undefined || end === undefined) return "";
  return source.slice(start, end).trim();
}

export function isPlaceholderComment(node: RootContent): boolean {
  return node.type === "html" && node.value.trim().startsWith("<!--");
}

/** Undo {@link escapeBlockMarkup} on read. */
export function unescapeBlockMarkup(value: string): string {
  return value.replace(/^(\s*)\\(\\*#)/gm, "$1$2");
}

/**
 * Extract simple array items from list nodes. With `paragraphs`, a paragraph
 * among them is an item too: what a person wrote under a list's heading
 * without its bullet.
 */
export function extractSimpleArrayItems(
  content: RootContent[],
  source: string,
  paragraphs = false,
): string[] {
  const items: string[] = [];

  for (const node of content) {
    if (paragraphs && node.type === "paragraph") {
      const text = unescapeBlockMarkup(sourceOf([node], source));
      if (text) items.push(text);
    } else if (node.type === "list") {
      const listNode = node;
      for (const item of listNode.children) {
        // Each item reads back as the markdown it was written as.
        const text = unescapeBlockMarkup(sourceOf(item.children, source));
        if (text) {
          items.push(text);
        }
      }
    }
  }

  return items;
}
