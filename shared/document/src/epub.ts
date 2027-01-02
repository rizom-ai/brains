import { percentDecoded } from "@brains/utils/percent-encoding";
import { isEpubBytes } from "./lib/epub-signature";
import { readZip } from "./lib/unzip";

/** One line of a book's table of contents. */
export interface EpubContentsEntry {
  title: string;
  /** How deep it sits: 0 for a top-level entry. */
  depth: number;
}

/** What an EPUB says about itself. */
export interface EpubFacts {
  title?: string | undefined;
  /** The documents in its spine: what a reader pages through. */
  sectionCount: number;
  /** Its table of contents in reading order; empty when it has none. */
  contents: EpubContentsEntry[];
}

/** Package files are text; one this large is not a table of contents. */
const MAX_PACKAGE_FILE_BYTES = 4 * 1024 * 1024;
/** A table of contents is shown, not paged: past this it is cut off. */
const MAX_CONTENTS_ENTRIES = 500;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (whole, name: string) => {
      if (name.startsWith("#x") || name.startsWith("#X"))
        return String.fromCodePoint(parseInt(name.slice(2), 16));
      if (name.startsWith("#"))
        return String.fromCodePoint(Number(name.slice(1)));
      return ENTITIES[name.toLowerCase()] ?? whole;
    },
  );
}

/** Markup as the words it shows. */
function plainText(markup: string): string {
  return decodeEntities(markup.replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

function attribute(tag: string, name: string): string | undefined {
  const match = new RegExp(
    `\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`,
    "i",
  ).exec(tag);
  const value = match?.[2] ?? match?.[3];
  return value === undefined ? undefined : decodeEntities(value);
}

/** A path beside the package document, as the archive names it. */
function resolvePath(packagePath: string, href: string): string {
  const base = packagePath.includes("/")
    ? packagePath.slice(0, packagePath.lastIndexOf("/") + 1)
    : "";
  const file = href.split("#")[0] ?? "";
  return `${base}${percentDecoded(file) ?? file}`
    .split("/")
    .reduce<string[]>(
      (parts, part) =>
        part === ".."
          ? parts.slice(0, -1)
          : part === "." || part === ""
            ? parts
            : [...parts, part],
      [],
    )
    .join("/");
}

/**
 * The table of contents of a navigation document: each list item's own label
 * in reading order, at the depth its list is nested.
 */
function contentsOf(navigation: string): EpubContentsEntry[] {
  const toc =
    /<nav\b[^>]*\bepub:type\s*=\s*["'][^"']*\btoc\b[^"']*["'][^>]*>([\s\S]*?)<\/nav>/i.exec(
      navigation,
    )?.[1];
  if (toc === undefined) return [];
  const walk = [...toc.matchAll(/<(\/?)(ol|li)\b[^>]*>/gi)].reduce<{
    depth: number;
    entries: EpubContentsEntry[];
  }>(
    (state, tag) => {
      const name = (tag[2] ?? "").toLowerCase();
      if (name === "ol") {
        state.depth += tag[1] ? -1 : 1;
        return state;
      }
      if (tag[1]) return state;
      // An item's label runs to its nested list, or to its end.
      const rest = toc.slice(tag.index + tag[0].length);
      const title = plainText(rest.slice(0, rest.search(/<\/?(ol|li)\b/i)));
      if (title !== "")
        state.entries.push({ title, depth: Math.max(0, state.depth - 1) });
      return state;
    },
    { depth: 0, entries: [] },
  );
  return walk.entries.slice(0, MAX_CONTENTS_ENTRIES);
}

/** A chapter is text, not a package file: it may run longer. */
const MAX_SECTION_FILE_BYTES = 16 * 1024 * 1024;

/** An EPUB opened: a reader for its files and its package document. */
interface OpenedEpub {
  read(name: string): string | undefined;
  packagePath: string;
  opf: string;
}

function openEpub(bytes: Uint8Array, maxEntryBytes: number): OpenedEpub {
  if (!isEpubBytes(bytes)) throw new Error("The file is not an EPUB");
  const archive = readZip(bytes, { maxEntryBytes });
  const decoder = new TextDecoder();
  const read = (name: string): string | undefined => {
    const entry = archive.read(name);
    return entry && decoder.decode(entry);
  };
  const container = read("META-INF/container.xml");
  const rootfile = container && /<rootfile\b[^>]*>/i.exec(container)?.[0];
  const packagePath = rootfile && attribute(rootfile, "full-path");
  const opf = packagePath ? read(packagePath) : undefined;
  if (!packagePath || opf === undefined)
    throw new Error("The EPUB names no package document");
  return { read, packagePath, opf };
}

/** The archive paths of an EPUB's spine documents, in reading order. */
function spinePaths({ opf, packagePath }: OpenedEpub): string[] {
  const hrefById = new Map(
    [...opf.matchAll(/<item\b[^>]*>/gi)].flatMap((match) => {
      const id = attribute(match[0], "id");
      const href = attribute(match[0], "href");
      return id && href ? [[id, href] as const] : [];
    }),
  );
  const spine = /<spine\b[^>]*>([\s\S]*?)<\/spine>/i.exec(opf)?.[1] ?? "";
  return [...spine.matchAll(/<itemref\b[^>]*>/gi)].flatMap((match) => {
    const href = hrefById.get(attribute(match[0], "idref") ?? "");
    return href ? [resolvePath(packagePath, href)] : [];
  });
}

/**
 * An EPUB's sections as plain text, in reading order. Skip to a zero-based
 * offset without inflating earlier chapters; an unreadable section reads as "".
 */
export function readEpubSections(
  bytes: Uint8Array,
  options: { readonly maxSections: number; readonly offset?: number },
): { sections: string[]; total: number } {
  const epub = openEpub(bytes, MAX_SECTION_FILE_BYTES);
  const paths = spinePaths(epub);
  const offset = options.offset ?? 0;
  return {
    sections: paths.slice(offset, offset + options.maxSections).map((path) => {
      const markup = epub.read(path) ?? "";
      const body =
        /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(markup)?.[1] ?? markup;
      return plainText(body);
    }),
    total: paths.length,
  };
}

/**
 * Read what an EPUB says about itself: its title, the sections in its spine
 * and its table of contents. Throws, saying why, when the bytes are not an
 * EPUB a reader could open.
 */
export function readEpub(bytes: Uint8Array): EpubFacts {
  const opened = openEpub(bytes, MAX_PACKAGE_FILE_BYTES);
  const { read, packagePath, opf } = opened;

  const titleMarkup = /<dc:title\b[^>]*>([\s\S]*?)<\/dc:title>/i.exec(opf)?.[1];
  const title = titleMarkup === undefined ? "" : plainText(titleMarkup);
  const spine = /<spine\b[^>]*>([\s\S]*?)<\/spine>/i.exec(opf)?.[1] ?? "";
  const sectionCount = [...spine.matchAll(/<itemref\b/gi)].length;
  if (sectionCount === 0) throw new Error("The EPUB has no sections to read");

  const navigationItem = [...opf.matchAll(/<item\b[^>]*>/gi)]
    .map((match) => match[0])
    .find((item) =>
      (attribute(item, "properties") ?? "").split(/\s+/).includes("nav"),
    );
  const navigationHref = navigationItem && attribute(navigationItem, "href");
  const navigation = navigationHref
    ? read(resolvePath(packagePath, navigationHref))
    : undefined;

  return {
    ...(title !== "" && { title }),
    sectionCount,
    contents: navigation === undefined ? [] : contentsOf(navigation),
  };
}
