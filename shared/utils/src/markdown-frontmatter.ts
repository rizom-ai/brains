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

/** Text from its first line that is not blank, that line's indentation kept. */
function fromFirstLine(text: string): string {
  return text.replace(/^(?:[ \t]*\r?\n)+/u, "");
}

/**
 * A body without the blank lines around it. The indentation of its first
 * line stays: it is what makes that line code, or an item of a nested list.
 */
export function withoutBlankEdges(body: string): string {
  return fromFirstLine(body).trimEnd();
}

/** The block a document opens with, closed by a rule, and the text under it. */
interface OpeningBlock {
  readonly block: string;
  readonly content: string;
  readonly language: "yaml" | "json";
}

function openingBlock(document: string): OpeningBlock | undefined {
  // Blank lines above a header are no text of the body: a stored document
  // has none, so what the file says under them is read as it is stored.
  const text = fromFirstLine(document);
  if (!text.startsWith("---") || text[3] === "-") return undefined;
  const opened = text.slice(3);
  const lineEnd = opened.search(/\r?\n/);
  const close = lineEnd === -1 ? -1 : opened.indexOf("\n---", lineEnd);
  // A rule nothing closes opens the body.
  if (close === -1) return undefined;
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
  return {
    block: opened.slice(lineEnd, close).replace(/^\r?\n|\r$/gu, ""),
    content: opened
      .slice(close + 4)
      .replace(/^\r/, "")
      .replace(/^\n/, ""),
    language,
  };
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
  const body: MarkdownFrontmatter = {
    data: {},
    content: normalized,
    language: "yaml",
  };
  const opening = openingBlock(normalized);
  if (!opening) return body;
  const { block, content, language } = opening;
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
  return fromFirstLine(opening).startsWith("---")
    ? `---\n{}\n---\n${body}`
    : body;
}

function yamlText(fields: Record<string, unknown>): string {
  return yaml.dump(fields, { schema: frontmatterSchema });
}

/** One field as YAML, without the line ending that closes it; none for no value. */
function fieldText(key: string, value: unknown): string | undefined {
  const text = yamlText({ [key]: value });
  return text === "{}\n" ? undefined : text.replace(/\n$/u, "");
}

/** A header field as its author wrote it: its lines, and the comments above them. */
interface WrittenField {
  readonly above: readonly string[];
  readonly lines: readonly string[];
}

/** A YAML header's lines by the field they write, and the comments that close it. */
function writtenFields(block: string): {
  readonly fields: readonly WrittenField[];
  readonly below: readonly string[];
} {
  const fields: { above: string[]; lines: string[] }[] = [];
  // Comments and blank lines belong to the field under them, unless more of
  // the field above follows.
  let held: string[] = [];
  block.split(/\r?\n/u).forEach((line) => {
    if (line.trim() === "" || line.startsWith("#")) {
      held.push(line);
      return;
    }
    const current = fields.at(-1);
    if (/^(?!\s|-(?:\s|$))/u.test(line))
      fields.push({ above: held, lines: [line] });
    else current?.lines.push(...held, line);
    held = [];
  });
  return { fields, below: held };
}

/** The fields pieced-together YAML states, or none when it does not read. */
function fieldsIn(text: string): [string, unknown][] {
  try {
    return Object.entries(
      fieldRecord(yaml.load(text, { schema: frontmatterSchema })),
    );
  } catch {
    // Lines that lean on another field, as an alias does, do not read alone,
    // nor does a header in braces with a line under it.
    return [];
  }
}

/** The one field these lines write when read alone, or none. */
function fieldAlone(
  lines: readonly string[],
): { key: string; value: unknown } | undefined {
  const [entry, ...others] = fieldsIn(lines.join("\n"));
  return entry && others.length === 0
    ? { key: entry[0], value: entry[1] }
    : undefined;
}

/** What YAML text says word for word, its quotes and layout left out. */
function wordsOf(text: string): string | undefined {
  try {
    return JSON.stringify(yaml.load(text, { schema: yaml.FAILSAFE_SCHEMA }));
  } catch {
    // A tag names a type the words alone do not have: no other text says it.
    return undefined;
  }
}

/**
 * The header fields of a document that their value, written as YAML, would
 * say in other words: `01234` is the number 668, `1.10` is 1.1, and a day
 * is a timestamp. Written from their value, they lose what was written.
 */
export function rewordedFields(document: string): ReadonlySet<string> {
  const source = openingBlock(document);
  if (source?.language !== "yaml") return new Set();
  return new Set(
    writtenFields(source.block).fields.flatMap(({ lines }) => {
      const field = fieldAlone(lines);
      if (!field) return [];
      const words = wordsOf(lines.join("\n"));
      const written = fieldText(field.key, field.value) ?? "";
      return words === undefined || words !== wordsOf(written)
        ? [field.key]
        : [];
    }),
  );
}

/** The document a header replaces, and which of its fields keep their own text. */
export interface ReplacedDocument {
  readonly document: string;
  /** Whether a field left at its value keeps the text it has there; all do by default. */
  readonly keepsText?: (key: string) => boolean;
}

/**
 * A YAML header with what the replaced document's header says in its own
 * words: a field left at its value keeps its text, as `01234` and `1.10`
 * are not what their value is written as, and a field that stays keeps the
 * comments above it.
 */
function yamlHeader(
  fields: Record<string, unknown>,
  replaces: ReplacedDocument | undefined,
): string {
  const plain = yamlText(fields).trim();
  if (!replaces || plain === "{}") return plain;
  const source = openingBlock(replaces.document);
  if (source?.language !== "yaml") return plain;
  if (source.block.trim() === plain) return plain;
  const { fields: written, below } = writtenFields(source.block);
  const byKey = new Map(
    written.flatMap(({ above, lines }) => {
      const field = fieldAlone(lines);
      return field ? [[field.key, { ...field, above, lines }] as const] : [];
    }),
  );
  const stated = Object.entries(fields).flatMap(([key, value]) => {
    const text = fieldText(key, value);
    return text === undefined ? [] : [{ key, text }];
  });
  const header = [
    ...stated.flatMap(({ key, text }) => {
      const own = byKey.get(key);
      if (!own) return [text];
      const kept =
        (replaces.keepsText?.(key) ?? true) &&
        fieldText(key, own.value) === text;
      return [...own.above, ...(kept ? own.lines : [text])];
    }),
    ...below,
  ]
    .join("\n")
    .trim();
  // Only a header that says exactly the given fields is written this way.
  const read = fieldsIn(header);
  const same =
    read.length === stated.length &&
    read.every(
      ([key, value], index) =>
        stated[index]?.key === key &&
        stated[index].text === fieldText(key, value),
    );
  return same ? header : plain;
}

function framed(
  fields: Record<string, unknown>,
  body: string,
  language: "yaml" | "json" = "yaml",
  replaces?: ReplacedDocument,
): string {
  const serialized =
    language === "json"
      ? JSON.stringify(fields, null, 2)
      : yamlHeader(fields, replaces);
  return serialized === "{}"
    ? headerlessDocument(newline(body))
    : `---\n${serialized}\n---\n${newline(body)}`;
}

/**
 * A document: the fields as its header, over the body exactly as given. The
 * body is never read for a header of its own; a whole document goes through
 * `mergeMarkdownFrontmatter`. Given the document it replaces, a field that
 * is unchanged keeps the text it has there.
 */
export function generateMarkdown(
  frontmatter: Record<string, unknown>,
  body: string,
  replaces?: ReplacedDocument,
): string {
  return framed(frontmatter, body, "yaml", replaces);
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
    { document },
  );
}

/** Update a single field while preserving all other frontmatter fields, as written. */
export function updateFrontmatterField(
  markdown: string,
  field: string,
  value: unknown,
): string {
  const { data, content } = readMarkdownFrontmatter(markdown);
  const frontmatter = fieldRecord(data);
  if (value === null || value === undefined) delete frontmatter[field];
  else frontmatter[field] = value;
  return generateMarkdown(frontmatter, withoutBlankEdges(content), {
    document: markdown,
  });
}

/** A document as it reads, or none when its header does not. */
function readingOf(markdown: string): MarkdownFrontmatter | undefined {
  try {
    return readMarkdownFrontmatter(markdown);
  } catch {
    return undefined;
  }
}

/** A document down to the end of the rule that opens its header. */
const HEADER_OPENING = /^\uFEFF?(?:[ \t]*\r?\n)*---[^\r\n]*\r?\n/u;

/** A document with a line under the last field of its header. */
function withHeaderLine(markdown: string, line: string): string | undefined {
  const [opening] = HEADER_OPENING.exec(markdown) ?? [];
  if (opening === undefined) return undefined;
  const lines =
    markdown.slice(opening.length).match(/[^\n]*\n|[^\n]+$/gu) ?? [];
  const close = lines.findIndex((text) => text.startsWith("---"));
  const at = lines
    .slice(0, close)
    .reduce(
      (under, text, index) =>
        text.trim() === "" || text.startsWith("#") ? under : index + 1,
      0,
    );
  const above = [opening, ...lines.slice(0, at)];
  const ending = above.at(-1)?.endsWith("\r\n") ? "\r\n" : "\n";
  return [...above, `${line}${ending}`, ...lines.slice(at)].join("");
}

/** A document without a header, under one that holds a line. */
function underHeaderLine(markdown: string, line: string): string {
  const mark = markdown.startsWith("\uFEFF") ? "\uFEFF" : "";
  const ending = /\r?\n/u.exec(markdown)?.[0] ?? "\n";
  return `${mark}---${ending}${line}${ending}---${ending}${markdown.slice(mark.length)}`;
}

/**
 * A document with one more field in its header, added as a line: every other
 * byte stays as its author wrote it. It goes under the last field, above the
 * comments that close the header; a document without a header gets one. None
 * when the header takes no such line: it is written in braces or as JSON, it
 * states the field already, or with the line it would say anything else new.
 */
export function addFrontmatterLine(
  markdown: string,
  field: string,
  value: string,
): string | undefined {
  const line = fieldText(field, value);
  const before = readingOf(markdown);
  if (line === undefined || !before) return undefined;
  const headed = before.content !== markdown.replace(/^\uFEFF/u, "");
  const added = headed
    ? withHeaderLine(markdown, line)
    : underHeaderLine(markdown, line);
  const after = added === undefined ? undefined : readingOf(added);
  return after?.content === before.content &&
    yamlText(fieldRecord(after.data)) ===
      yamlText({ ...fieldRecord(before.data), [field]: value })
    ? added
    : undefined;
}
