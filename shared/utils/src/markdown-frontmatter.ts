import * as yaml from "js-yaml";
import { frontmatterSchema } from "./frontmatter-schema";
import { isPlainRecord } from "./predicates";

/** Frontmatter-only operations must not initialize the Markdown AST pipeline.
 * This module is also used by headless contracts and browser clients.
 */
export interface MarkdownFrontmatter {
  data: unknown;
  content: string;
  language: "yaml" | "json";
}

/** Read frontmatter without trimming the body or retaining document contents.
 * A leading block is a header only when a rule closes it and it states
 * fields or nothing: text that opens with a horizontal rule, or with a block
 * that holds prose, a list or a scalar, is a body, returned whole. Schema
 * validation of the fields belongs to the caller.
 * Only data languages are supported, never executable frontmatter engines.
 */
export function readMarkdownFrontmatter(markdown: string): MarkdownFrontmatter {
  const normalized = markdown.startsWith("\uFEFF")
    ? markdown.slice(1)
    : markdown;
  if (!normalized.startsWith("---") || normalized[3] === "-") {
    return { data: {}, content: normalized, language: "yaml" };
  }
  const body: MarkdownFrontmatter = {
    data: {},
    content: normalized,
    language: "yaml",
  };
  const opened = normalized.slice(3);
  const lineEnd = opened.search(/\r?\n/);
  const close = lineEnd === -1 ? -1 : opened.indexOf("\n---", lineEnd);
  // A rule nothing closes opens the body.
  if (close === -1) return body;
  const label = opened.slice(0, lineEnd).trim();
  let language: "yaml" | "json" = "yaml";
  if (label) {
    if (label.toLowerCase() === "yaml" || label.toLowerCase() === "yml") {
      language = "yaml";
    } else if (label === "json") {
      language = "json";
    } else {
      throw new Error(`Unsupported frontmatter language: ${label}`);
    }
  }
  const block = opened.slice(lineEnd, close);
  const content = opened
    .slice(close + 4)
    .replace(/^\r/, "")
    .replace(/^\n/, "");
  const empty = block.replace(/^\s*#[^\n]+/gm, "").trim() === "";
  const data: unknown = empty
    ? {}
    : language === "json"
      ? JSON.parse(block)
      : yaml.load(block, { schema: frontmatterSchema });
  if (data === null || data === undefined)
    return { data: {}, content, language };
  // Prose, a list or a scalar between two rules states no field.
  return isPlainRecord(data) ? { data, content, language } : body;
}

/**
 * A leading frontmatter block, including the line ending that closes it.
 * Group 1 is the text inside the block; it is undefined for an empty
 * `---`/`---` pair.
 */
export const FRONTMATTER_BLOCK: RegExp =
  /^---\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;

export interface MarkdownBodyOptions {
  /** Trim whitespace around the body. */
  trim?: boolean;
  /** Leave an empty `---`/`---` pair in place instead of reading it as frontmatter. */
  keepEmptyBlock?: boolean;
}

/**
 * The text of a markdown document without its frontmatter block. It never
 * throws: a block it cannot recognize is left in place.
 */
export function markdownBody(
  markdown: string,
  options: MarkdownBodyOptions = {},
): string {
  const block = FRONTMATTER_BLOCK.exec(markdown);
  const strip =
    block !== null && !(options.keepEmptyBlock && block[1] === undefined);
  const body = strip ? markdown.slice(block[0].length) : markdown;
  return options.trim ? body.trim() : body;
}

function fieldRecord(data: unknown): Record<string, unknown> {
  return isPlainRecord(data) ? Object.fromEntries(Object.entries(data)) : {};
}

export function parseMarkdown(
  markdown: string,
  _options?: { cache?: boolean },
): {
  frontmatter: Record<string, unknown>;
  content: string;
} {
  // All reads are stateless, including the existing cache:false read contract.
  const { data, content } = readMarkdownFrontmatter(markdown);
  return { frontmatter: fieldRecord(data), content: content.trim() };
}

function newline(value: string): string {
  return value.endsWith("\n") ? value : `${value}\n`;
}

/**
 * A body as a document that states no field. A body that opens with a
 * horizontal rule is written under an empty header, so the rule is never
 * read back as the header's own. The empty header states an empty mapping:
 * a bare pair of rules above a third reads as one block holding a rule.
 */
export function headerlessDocument(body: string): string {
  const opening = body.startsWith("\uFEFF") ? body.slice(1) : body;
  return opening.startsWith("---") ? `---\n{}\n---\n${body}` : body;
}

function framed(
  fields: Record<string, unknown>,
  body: string,
  language: "yaml" | "json" = "yaml",
): string {
  const serialized = (
    language === "json"
      ? JSON.stringify(fields, null, 2)
      : yaml.dump(fields, { schema: frontmatterSchema })
  ).trim();
  return serialized === "{}"
    ? headerlessDocument(newline(body))
    : `---\n${serialized}\n---\n${newline(body)}`;
}

/**
 * A document: the fields as its header, over the body exactly as given. The
 * body is never read for a header of its own; a whole document goes through
 * `mergeMarkdownFrontmatter`.
 */
export function generateMarkdown(
  frontmatter: Record<string, unknown>,
  body: string,
): string {
  return framed(frontmatter, body);
}

/**
 * A whole document with the fields laid over the header it already states,
 * above its own body.
 */
export function mergeMarkdownFrontmatter(
  frontmatter: Record<string, unknown>,
  document: string,
): string {
  const parsed = readMarkdownFrontmatter(document);
  return framed(
    { ...fieldRecord(parsed.data), ...frontmatter },
    parsed.content,
    parsed.language,
  );
}

/** Update a single field while preserving all other frontmatter fields. */
export function updateFrontmatterField(
  markdown: string,
  field: string,
  value: unknown,
): string {
  const { frontmatter, content } = parseMarkdown(markdown);
  if (value === null || value === undefined) delete frontmatter[field];
  else frontmatter[field] = value;
  return generateMarkdown(frontmatter, content);
}
