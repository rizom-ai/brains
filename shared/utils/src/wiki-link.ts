import { formatEntryAddress, parseEntryAddress } from "./entry-address";

/**
 * Links to entries have one form: `[[type/id|words]]`, or, to another
 * brain's entry, `[[@brain/type/id|words]]`. A brain's files are
 * `<type>/<id>.md`, so Obsidian follows them as they are; a short `[[id]]`,
 * as Obsidian users type it, is read as well.
 */

/** A link to an entry, not an `![[…]]` embed: `[[target]]` or `[[target|words]]`. */
export const WIKI_LINK_SOURCE: string = String.raw`(?<!!)\[\[([^\]\n|[]+)(?:\|([^\]\n[]+))?\]\]`;

/** What a link names: another brain by its domain, an entry's type and id (or, typed short, its id), and a heading in it. */
export interface WikiTarget {
  brain?: string;
  type?: string;
  id: string;
  heading?: string;
}

export function parseWikiTarget(target: string): WikiTarget {
  if (target.trim().startsWith("@")) {
    const address = parseEntryAddress(target.replace(/\.md(?=#|\s*$)/i, ""));
    if (!address) return { id: "" };
    const { brain, type, id, heading } = address;
    return {
      ...(brain !== undefined && { brain }),
      type,
      id,
      ...(heading !== undefined && { heading }),
    };
  }
  const [pathPart = "", ...rest] = target.split("#");
  const heading = rest.join("#").trim();
  const path = pathPart.trim().replace(/\.md$/i, "");
  const slash = path.lastIndexOf("/");
  return {
    ...(slash > 0
      ? { type: path.slice(0, slash), id: path.slice(slash + 1) }
      : { id: path }),
    ...(heading ? { heading } : {}),
  };
}

/** The one form a link to an entry is written in. */
export function wikiLinkMarkdown(entry: {
  brain?: string | undefined;
  type: string;
  id: string;
  heading?: string | undefined;
  words: string;
}): string {
  const words = entry.words
    .replace(/\||\]\]|\[\[/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const target = formatEntryAddress({
    ...(entry.brain && { brain: entry.brain }),
    type: entry.type,
    id: entry.id,
    ...(entry.heading && { heading: entry.heading }),
  });
  return `[[${target}|${words}]]`;
}

/** A link found in a body: where it is, what it names, and its words if it has any. */
export interface FoundWikiLink {
  from: number;
  to: number;
  raw: string;
  target: string;
  words: string | undefined;
}

/** Fenced code blocks and inline code: links there are shown, not followed. */
const CODE =
  /^(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^\1[^\n]*$|(?![\s\S]))|(`+)[^`\n][\s\S]*?\2/gm;

/** Whether a place in a body is inside code. */
function codeAt(markdown: string): (at: number) => boolean {
  const code = [...markdown.matchAll(CODE)].map((match) => [
    match.index,
    match.index + match[0].length,
  ]);
  return (at) => code.some(([from = 0, to = 0]) => at >= from && at < to);
}

/** Every link to an entry in a body, in order, leaving code alone. */
export function findWikiLinks(markdown: string): FoundWikiLink[] {
  const inCode = codeAt(markdown);
  return [...markdown.matchAll(new RegExp(WIKI_LINK_SOURCE, "g"))]
    .filter((match) => !inCode(match.index))
    .map((match) => ({
      from: match.index,
      to: match.index + match[0].length,
      raw: match[0],
      target: (match[1] ?? "").trim(),
      words: match[2]?.trim(),
    }));
}

/** An entry a link may name. */
export interface LinkableEntry {
  type: string;
  id: string;
  title: string;
}

/** What converting a body's links would do, and what it cannot. */
export interface WikiLinkConversion {
  content: string;
  changes: Array<{ from: string; to: string }>;
  unresolved: Array<{ link: string; reason: string }>;
}

/** The one entry a link names, or why it names none: reported, not guessed. */
function placeEntry(
  raw: string,
  named: LinkableEntry[],
  unresolved: WikiLinkConversion["unresolved"],
): LinkableEntry | undefined {
  const [entry] = named;
  if (entry && named.length === 1) return entry;
  unresolved.push({
    link: raw,
    reason: entry
      ? `names entries of several types: ${named.map((each) => each.type).join(", ")}`
      : "names no entry",
  });
  return undefined;
}

/** A body with each found link replaced, from the end so places hold. */
function replaceLinks(
  markdown: string,
  links: ReadonlyArray<{ from: number; to: number; raw: string }>,
  replaced: readonly string[],
): string {
  return links.reduceRight(
    (text, link, index) =>
      text.slice(0, link.from) +
      (replaced[index] ?? link.raw) +
      text.slice(link.to),
    markdown,
  );
}

/**
 * Writes each link to an entry in the one full form: a short `[[id]]` that
 * names one entry gains its type, and a link without words gains the
 * entry's title. A link already in full is left as written. One that names
 * no entry, or an id several types share, is left and reported.
 */
export function convertWikiLinks(
  markdown: string,
  entriesWithId: (id: string) => LinkableEntry[],
): WikiLinkConversion {
  const changes: WikiLinkConversion["changes"] = [];
  const unresolved: WikiLinkConversion["unresolved"] = [];
  const links = findWikiLinks(markdown);
  const replaced = links.map((link) => {
    const { brain, type, id, heading } = parseWikiTarget(link.target);
    // Another brain's entry: its address is already the one full form.
    if (brain !== undefined) return link.raw;
    const named = entriesWithId(id).filter(
      (entry) => type === undefined || entry.type === type,
    );
    const entry = placeEntry(link.raw, named, unresolved);
    if (!entry) return link.raw;
    if (type !== undefined && link.words !== undefined) return link.raw;
    const full = wikiLinkMarkdown({
      type: entry.type,
      id: entry.id,
      heading,
      words: link.words ?? entry.title,
    });
    changes.push({ from: link.raw, to: full });
    return full;
  });
  return {
    content: replaceLinks(markdown, links, replaced),
    changes,
    unresolved,
  };
}

/** A Markdown link, not an image: `[words](href)`, with an optional title. */
const MARKDOWN_LINK =
  /(?<![!\]])\[([^\]\n]+)\]\(\s*(<[^>\n]*>|[^\s()]+)(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)/g;

/** A Markdown link found in a body: where it is, its words and its address. */
export interface FoundMarkdownLink {
  from: number;
  to: number;
  raw: string;
  words: string;
  href: string;
}

/** Every Markdown link in a body, in order, leaving images and code alone. */
export function findMarkdownLinks(markdown: string): FoundMarkdownLink[] {
  const inCode = codeAt(markdown);
  return [...markdown.matchAll(MARKDOWN_LINK)]
    .filter((match) => !inCode(match.index))
    .map((match) => ({
      from: match.index,
      to: match.index + match[0].length,
      raw: match[0],
      words: (match[1] ?? "").trim(),
      href: (match[2] ?? "").replace(/^<|>$/g, ""),
    }));
}

/**
 * What a link's address names on this brain: the entries at it, and a
 * heading in one. Nothing when the address is not one of this brain's
 * entries: another site, a page that is no entry, a mail address.
 */
export type MarkdownLinkTarget =
  { entries: LinkableEntry[]; heading?: string | undefined } | undefined;

/**
 * Writes each Markdown link to one of this brain's entries in the one form,
 * `[[type/id|words]]`, keeping its words and heading. Any other link is left
 * as written. An entry address that names no entry, or several, is left and
 * reported.
 */
export function convertMarkdownLinks(
  markdown: string,
  resolve: (href: string) => MarkdownLinkTarget,
): WikiLinkConversion {
  const changes: WikiLinkConversion["changes"] = [];
  const unresolved: WikiLinkConversion["unresolved"] = [];
  const links = findMarkdownLinks(markdown);
  const replaced = links.map((link) => {
    const target = resolve(link.href);
    if (!target) return link.raw;
    const entry = placeEntry(link.raw, target.entries, unresolved);
    if (!entry) return link.raw;
    const full = wikiLinkMarkdown({
      type: entry.type,
      id: entry.id,
      heading: target.heading,
      words: link.words || entry.title,
    });
    changes.push({ from: link.raw, to: full });
    return full;
  });
  return {
    content: replaceLinks(markdown, links, replaced),
    changes,
    unresolved,
  };
}
