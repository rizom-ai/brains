import { z } from "@brains/utils/zod";
import { EKGWB_BASE, parseEkgwbBook } from "./adapters/ekgwb";
import {
  parseArchiveOcrWork,
  scanPageUrl,
  withVolumeReading,
} from "./adapters/archive-ocr";
import { parseDtaTei } from "./adapters/dta-tei";
import { MEGA_DOCS, parseMegaEtx } from "./adapters/mega-etx";
import {
  parseWikisourcePages,
  wikisourcePageUrl,
  type WikisourcePage,
} from "./adapters/wikisource";
import { parseMlwerkePages } from "./adapters/mlwerke";
import {
  frakturRead,
  GREEK_MODEL,
  hyphenRead,
  volumeOfPages,
  withGreekReadings,
  type OcrReading,
  type PageOcr,
} from "./page-ocr";
import { renderBook, type BookDetails, type BookUnit } from "./render-book";
import { writeBook } from "./write-book";

import {
  type ManifestBook,
  scanPageNumbers,
  type Manifest,
  type ScannedBook,
  type Corrections,
} from "./book-manifest";
export {
  type ScanPage,
  scanPageNumbers,
  type ManifestBook,
  type Manifest,
  type ScannedBook,
  firstOfEachVolume,
  volumeKey,
  scannedBooks,
  type Corrections,
  parseCorrections,
  parseManifest,
} from "./book-manifest";

const EKGWB_EDITION =
  "Digitale Kritische Gesamtausgabe Werke und Briefe (eKGWB), nach der Kritischen Gesamtausgabe von Giorgio Colli und Mazzino Montinari";
const EKGWB_ATTRIBUTION =
  "Nietzsche Source, eKGWB, ed. Paolo D'Iorio (nietzschesource.org)";

/** A book's title and units, read from a source by its siglum. */
export interface BookRead {
  title: string;
  units: BookUnit[];
}

/** Where the importer reads a siglum's book from. */
export interface BookReader {
  read(siglum: string): Promise<BookRead>;
}

/** Read each siglum's print page from eKGWB. */
export function ekgwbReader(fetchText: FetchText): BookReader {
  return {
    read: async (siglum): Promise<BookRead> =>
      parseEkgwbBook(await fetchText(`${EKGWB_BASE}${siglum}/print`), siglum),
  };
}

const ARCHIVE = "https://archive.org";

const archiveMetadataSchema = z.object({
  /** The item's own server and folder, which a mirror may serve broken. */
  server: z.string().optional(),
  dir: z.string().optional(),
  metadata: z
    .object({ imagecount: z.coerce.number().int().positive().optional() })
    .optional(),
  files: z.array(z.object({ name: z.string(), format: z.string() })),
});

type FetchText = (url: string) => Promise<string>;

/** What an import may be given beside the sources. */
export interface ImportOptions {
  /** Corrections to scanned volumes' text, by archive item. */
  corrections?: Corrections;
  /** Reads a scan's page images anew with a model, for works that name one. */
  pageOcr?: (reading: OcrReading) => PageOcr;
  /**
   * Where eKGWB books are read from: eKGWB itself, or a corpus the importer
   * already rendered, so a book's structure can change without a fetch.
   */
  ekgwb?: BookReader;
}

export interface ImportResult {
  slug: string;
  entries: number;
}

interface LoadedBook {
  book: BookDetails;
  units: BookUnit[];
}

async function loadEkgwbBook(
  entry: Extract<ManifestBook, { source: "ekgwb" }>,
  reader: BookReader,
): Promise<LoadedBook> {
  const parts = entry.parts ?? [{ siglum: entry.siglum ?? "" }];
  const read = await parts.reduce<Promise<BookRead[]>>(
    async (previous, part) => {
      const book = await reader.read(part.siglum);
      if (book.units.length === 0) {
        throw new Error(`No sections found for ${part.siglum}`);
      }
      const partTitle =
        entry.parts === undefined ? null : (part.title ?? book.title);
      if (partTitle === "") {
        throw new Error(`No title found for ${part.siglum}`);
      }
      // A part's title encloses everything read from its siglum.
      const units = book.units.map((unit) => ({
        ...unit,
        parents:
          partTitle === null ? unit.parents : [partTitle, ...unit.parents],
      }));
      return [...(await previous), { title: book.title, units }];
    },
    Promise.resolve([]),
  );
  const title = read[0]?.title ?? "";
  const units = read.flatMap((part) => part.units);
  return {
    book: {
      slug: entry.slug,
      title: entry.title ?? title,
      author: entry.author,
      year: entry.year,
      kind: entry.kind,
      edition: EKGWB_EDITION,
      license: "CC-BY-NC-ND-4.0",
      attribution: EKGWB_ATTRIBUTION,
      source: `${EKGWB_BASE}${parts[0]?.siglum ?? ""}`,
      published: entry.published,
      shortTitle: entry.shortTitle ?? null,
    },
    units,
  };
}

/** A scanned volume's hOCR, the file its item's metadata names. */
export async function fetchVolumeHocr(
  item: string,
  fetchText: FetchText,
): Promise<string> {
  const metadata = archiveMetadataSchema.parse(
    JSON.parse(await fetchText(`${ARCHIVE}/metadata/${item}`)),
  );
  const hocr = metadata.files.find((file) => file.format === "hOCR");
  if (!hocr) throw new Error(`No hOCR file in ${item}`);
  const text = servedPages(
    await fetchText(`${ARCHIVE}/download/${item}/${hocr.name}`),
    await servedLeaves(item, metadata, fetchText),
  );
  // An OCR that read Fraktur prints its long s; it reads as roman type then.
  return /ſ/u.test(text) ? frakturRead(text) : text;
}

const DTA = "https://www.deutschestextarchiv.de/book/";

/**
 * The licence a Textarchiv transcription is imported under, from the one its
 * header links; none when the transcription may not be reused.
 */
function dtaLicense(
  licence: string | null,
): "CC-BY-SA-4.0" | "public-domain" | undefined {
  // CC BY-SA 2.0 lets an adaptation take a later version of the licence.
  if (licence?.includes("/by-sa/")) return "CC-BY-SA-4.0";
  // CC0, or the Public Domain Mark of a text the Textarchiv took from Wikisource.
  if (/\/publicdomain\/(?:zero|mark)\//u.test(licence ?? "")) {
    return "public-domain";
  }
  return undefined;
}

/** A work transcribed by the Deutsches Textarchiv, from its TEI. */
async function loadDtaTeiBook(
  entry: Extract<ManifestBook, { source: "dta-tei" }>,
  fetchText: FetchText,
): Promise<LoadedBook> {
  const { units, licence } = parseDtaTei(
    await fetchText(`${DTA}download_xml/${entry.id}`),
    entry,
  );
  const license = dtaLicense(licence);
  if (!license) {
    throw new Error(
      `${entry.id} is neither under CC BY-SA nor in the public domain: ${licence}`,
    );
  }
  return {
    book: {
      slug: entry.slug,
      title: entry.title,
      author: entry.author,
      year: entry.year,
      kind: entry.kind,
      edition: entry.edition,
      license,
      attribution: `Deutsches Textarchiv (deutschestextarchiv.de), ${licence}`,
      source: `${DTA}show/${entry.id}`,
      published: entry.published,
      shortTitle: entry.shortTitle ?? null,
    },
    units,
  };
}

const pageNumbersSchema = z.object({
  pages: z.array(z.looseObject({ leafNum: z.number().int() })),
});

/**
 * The leaves a scan serves as page images, by their numbers in the scan:
 * those its scandata puts in the access formats, else those its page
 * numbers list, which leave out a served page without a number, such as a
 * title page; the image count also counts colour cards that are not
 * served. Null where it has neither.
 */
async function servedLeaves(
  item: string,
  metadata: z.output<typeof archiveMetadataSchema>,
  fetchText: FetchText,
): Promise<number[] | null> {
  // Read from the item's own server: the mirror a download is sent to may
  // fail on a file it holds.
  const folder =
    metadata.server && metadata.dir
      ? `https://${metadata.server}${metadata.dir}`
      : `${ARCHIVE}/download/${item}`;
  const fileOf = (format: string): Promise<string> | null => {
    const file = metadata.files.find((each) => each.format === format);
    return file
      ? fetchText(`${folder}/${encodeURIComponent(file.name)}`)
      : null;
  };
  const scandata = fileOf("Scandata");
  const served = scandata
    ? Array.from(
        (await scandata).matchAll(
          /<page\b[^>]*\bleafNum="(\d+)"[\s\S]*?<\/page>/g,
        ),
      ).flatMap((page) =>
        /<addToAccessFormats>true<\/addToAccessFormats>/.test(page[0])
          ? [Number(page[1])]
          : [],
      )
    : [];
  if (served.length > 0) return served;
  const pageNumbers = fileOf("Page Numbers JSON");
  return pageNumbers
    ? pageNumbersSchema
        .parse(JSON.parse(await pageNumbers))
        .pages.map((page) => page.leafNum)
    : null;
}

/**
 * The archive's OCR of the leaves the scan serves, numbered as the scan's
 * page images are: an OCR that also read a cover or colour card the scan
 * does not serve would number every later page one image too far.
 */
function servedPages(hocr: string, served: number[] | null): string {
  const [head = "", ...pages] = hocr.split(/(?=<div class=['"]ocr_page['"])/);
  if (
    served === null ||
    pages.length <= served.length ||
    Math.max(...served) >= pages.length
  ) {
    return hocr;
  }
  const close = /<\/body>\s*<\/html>\s*$/u;
  const kept = served.map((leaf, index) =>
    (pages[leaf] ?? "")
      .replace(close, "")
      .replace(
        /id=(['"])page_\d+\1/,
        `id='page_${String(index).padStart(6, "0")}'`,
      ),
  );
  return `${head}${kept.join("")}</body></html>\n`;
}

/**
 * A scanned volume read anew, page image by page image in the scan's order,
 * with the model the work names.
 */
export async function ocrVolumeHocr(
  item: string,
  fetchText: FetchText,
  pageOcr: PageOcr,
  read: (hocr: string) => string = frakturRead,
): Promise<string> {
  const metadata = archiveMetadataSchema.parse(
    JSON.parse(await fetchText(`${ARCHIVE}/metadata/${item}`)),
  );
  const count =
    (await servedLeaves(item, metadata, fetchText))?.length ??
    metadata.metadata?.imagecount;
  if (!count) throw new Error(`No image count for ${item}`);
  return imagesHocr(
    Array.from(
      { length: count },
      (_, leaf) => `${ARCHIVE}/download/${item}/page/n${leaf}_w1600.jpg`,
    ),
    pageOcr,
    [],
    read,
  );
}

/**
 * Pages read at once: recognising a page takes the reader up to half a
 * minute, and one page after another a volume takes hours.
 */
const PAGES_AT_ONCE = 8;

/** A scan's page images read, several at once, as one volume in their order. */
async function imagesHocr(
  images: string[],
  pageOcr: PageOcr,
  numbers?: Array<number | undefined>,
  read: (hocr: string) => string = frakturRead,
): Promise<string> {
  const batches = Array.from(
    { length: Math.ceil(images.length / PAGES_AT_ONCE) },
    (_, index) =>
      images.slice(index * PAGES_AT_ONCE, (index + 1) * PAGES_AT_ONCE),
  );
  const pages = await batches.reduce<Promise<string[]>>(
    async (done, batch) => [
      ...(await done),
      ...(await Promise.all(batch.map((image) => pageOcr(image)))),
    ],
    Promise.resolve([]),
  );
  return volumeOfPages(pages, numbers, read);
}

/** A scanned book's volume: the archive's hOCR, or the scan read anew. */
export async function volumeHocr(
  book: ScannedBook,
  fetchText: FetchText,
  pageOcr?: (reading: OcrReading) => PageOcr,
): Promise<string> {
  // The volume as read carries how to read what its scan does not tell.
  const marked = (hocr: string): string =>
    withVolumeReading(
      book.frontLeaf === undefined ? hocr : withFrontPage(hocr, book.frontLeaf),
      book.columns ? { columns: true } : {},
    );
  if (!book.ocr) {
    if (book.greek) {
      throw new Error(
        `${book.slug} reads Greek anew, but names no model (ocr)`,
      );
    }
    return marked(await fetchVolumeHocr(book.item, fetchText));
  }
  if (!pageOcr) {
    throw new Error(
      `${book.slug} is read with ${book.ocr}, but no OCR is given`,
    );
  }
  const own = pageOcr({ model: book.ocr, binarise: book.binarise });
  const greek = book.greek
    ? // The Greek model, trained on scans as they are, reads a binarised
      // page worse than the page itself.
      pageOcr({ model: GREEK_MODEL, binarise: false })
    : null;
  const read: PageOcr = greek
    ? async (url): Promise<string> => {
        const page = await own(url);
        // A page its model read no letters on, such as a blank leaf, has no
        // Greek to read, and the Greek model fails on one.
        const text = (/<body>([\s\S]*)<\/body>/u.exec(page)?.[1] ?? "").replace(
          /<[^>]*>/gu,
          "",
        );
        if (!/\p{L}/u.test(text)) return page;
        try {
          return withGreekReadings(page, await greek(url));
        } catch (error) {
          // The Greek model's engine fails on a page of specks its own model
          // read a few letters into; the page keeps that reading, and says so.
          console.warn(`No Greek reading of ${url}: ${String(error)}`);
          return page;
        }
      }
    : own;
  // A Fraktur model's reading is read as roman type sets it, a German one's
  // hyphens as hyphens; an English or French print's dashes stay dashes.
  const reading = FRAKTUR_MODEL.test(book.ocr)
    ? frakturRead
    : /^deu/u.test(book.ocr)
      ? hyphenRead
      : (hocr: string): string => hocr;
  return marked(
    book.scan
      ? await imagesHocr(
          book.scan.pages.map(scanPageUrl),
          read,
          scanPageNumbers(book.scan),
          reading,
        )
      : await ocrVolumeHocr(book.item, fetchText, read, reading),
  );
}

/** Tesseract's models for Fraktur: frk, deu_frak, UB Mannheim's frak2021. */
const FRAKTUR_MODEL = /fra?k|fraktur/iu;

/** A volume whose leaf the manifest names as the front matter's page I states it so. */
function withFrontPage(hocr: string, leaf: number): string {
  return hocr.replace(
    new RegExp(
      `(<div class=['"]ocr_page['"] id=(['"])page_0*${leaf}\\2[^>]*>)`,
      "u",
    ),
    "$1<span class='ocr_pageno'>I</span>",
  );
}

async function loadArchiveOcrBook(
  entry: ScannedBook,
  fetchText: FetchText,
  options: ImportOptions,
): Promise<LoadedBook> {
  const hocr = await volumeHocr(entry, fetchText, options.pageOcr);
  const units = parseArchiveOcrWork(hocr, {
    ...entry,
    corrections: options.corrections?.[entry.item] ?? [],
  });
  return {
    book: {
      slug: entry.slug,
      title: entry.title,
      author: entry.author,
      year: entry.year,
      kind: entry.kind,
      edition: entry.edition,
      license: "public-domain",
      attribution: entry.scan
        ? `Scan: ${entry.scan.library} (${entry.scan.url.replace(/^https?:\/\//u, "")})`
        : `Scan: Internet Archive (archive.org/details/${entry.item})`,
      source: entry.scan?.url ?? `${ARCHIVE}/details/${entry.item}`,
      published: entry.published,
      shortTitle: entry.shortTitle ?? null,
    },
    units,
  };
}

const parsedPageSchema = z.object({ parse: z.object({ text: z.string() }) });

async function loadWikisourceBook(
  entry: Extract<ManifestBook, { source: "wikisource" }>,
  fetchText: FetchText,
): Promise<LoadedBook> {
  // One page after another, as the source asks to be read.
  const pages = await (entry.pages ?? [entry.page]).reduce<
    Promise<WikisourcePage[]>
  >(async (done, page) => {
    const read = await done;
    const query = new URLSearchParams({
      action: "parse",
      page,
      prop: "text",
      format: "json",
      formatversion: "2",
    });
    const { parse } = parsedPageSchema.parse(
      JSON.parse(
        await fetchText(`https://${entry.site}/w/api.php?${query.toString()}`),
      ),
    );
    return [...read, { page, html: parse.text }];
  }, Promise.resolve([]));
  return {
    book: {
      slug: entry.slug,
      title: entry.title,
      author: entry.author,
      year: entry.year,
      kind: entry.kind,
      edition: entry.edition,
      license: "public-domain",
      attribution: `Transcription: Wikisource (${entry.site})`,
      source: wikisourcePageUrl(entry.page, entry.site),
      published: entry.published,
      shortTitle: entry.shortTitle ?? null,
    },
    units: parseWikisourcePages(pages, entry),
  };
}

/** A Project Gutenberg ebook, its HTML read as a transcription with its printed pages. */
async function loadGutenbergBook(
  entry: Extract<ManifestBook, { source: "gutenberg" }>,
  fetchText: FetchText,
): Promise<LoadedBook> {
  const id = String(entry.ebook);
  const source = `https://www.gutenberg.org/ebooks/${id}`;
  const html = await fetchText(
    `https://www.gutenberg.org/cache/epub/${id}/pg${id}-images.html`,
  );
  return {
    book: {
      slug: entry.slug,
      title: entry.title,
      author: entry.author,
      year: entry.year,
      kind: entry.kind,
      edition: entry.edition,
      license: "public-domain",
      attribution: `Transcription: Project Gutenberg (ebook ${id})`,
      source,
      published: entry.published,
      shortTitle: entry.shortTitle ?? null,
    },
    units: parseWikisourcePages([{ page: id, html, url: source }], {
      ...entry,
      page: id,
      site: "www.gutenberg.org",
    }),
  };
}

async function loadMlwerkeBook(
  entry: Extract<ManifestBook, { source: "mlwerke" }>,
  fetchText: FetchText,
): Promise<LoadedBook> {
  // One page after another, as the source asks to be read.
  const pages = await entry.pages.reduce<
    Promise<Array<{ url: string; html: string }>>
  >(
    async (read, url) => [...(await read), { url, html: await fetchText(url) }],
    Promise.resolve([]),
  );
  return {
    book: {
      slug: entry.slug,
      title: entry.title,
      author: entry.author,
      year: entry.year,
      kind: entry.kind,
      edition: entry.edition,
      license: "public-domain",
      attribution:
        "Transcription: Marxists Internet Archive, as published on mlwerke.de; read from the Internet Archive's Wayback Machine",
      source: entry.pages[0] ?? "",
      published: entry.published,
      shortTitle: entry.shortTitle ?? null,
    },
    units: parseMlwerkePages(pages, entry),
  };
}

async function loadMegaEtxBook(
  entry: Extract<ManifestBook, { source: "mega-etx" }>,
  fetchText: FetchText,
): Promise<LoadedBook> {
  // One volume after another, as the source asks to be fetched.
  const parts = await entry.parts.reduce<
    Promise<Array<{ file: string; text: string; xml: string }>>
  >(
    async (done, part) => [
      ...(await done),
      { ...part, xml: await fetchText(`${MEGA_DOCS}${part.file}`) },
    ],
    Promise.resolve([]),
  );
  return {
    book: {
      slug: entry.slug,
      title: entry.title,
      author: entry.author,
      year: entry.year,
      kind: entry.kind,
      edition: entry.edition,
      // Marx's text is in the public domain, and the edition's right in it
      // (§ 70 UrhG) ran out 25 years after the volume appeared.
      license: "public-domain",
      attribution:
        "Transcription: MEGAdigital, Berlin-Brandenburgische Akademie der Wissenschaften (telota.bbaw.de/mega)",
      source: `${MEGA_DOCS}${entry.parts[0]?.file ?? ""}`,
      published: entry.published,
      shortTitle: entry.shortTitle ?? null,
    },
    units: parseMegaEtx(parts, entry),
  };
}

function loadersOf(
  manifest: Manifest,
  fetchText: FetchText,
  options: ImportOptions,
): Array<() => Promise<LoadedBook>> {
  return manifest.books.map((entry) => () => {
    switch (entry.source) {
      case "ekgwb":
        return loadEkgwbBook(entry, options.ekgwb ?? ekgwbReader(fetchText));
      case "archive-ocr":
        return loadArchiveOcrBook(entry, fetchText, options);
      case "dta-tei":
        return loadDtaTeiBook(entry, fetchText);
      case "wikisource":
        return loadWikisourceBook(entry, fetchText);
      case "gutenberg":
        return loadGutenbergBook(entry, fetchText);
      case "mega-etx":
        return loadMegaEtxBook(entry, fetchText);
      case "mlwerke":
        return loadMlwerkeBook(entry, fetchText);
    }
  });
}

/**
 * One book read from the entries that share its slug, each in turn: its
 * details are the first entry's, and it credits every source.
 */
/** An entry's sections, set under the part it names. */
function withPart(
  load: () => Promise<LoadedBook>,
  part: string | undefined,
): () => Promise<LoadedBook> {
  if (part === undefined) return load;
  return async () => {
    const { book, units } = await load();
    return {
      book,
      units: units.map((unit) => ({
        ...unit,
        parents: [part, ...unit.parents],
      })),
    };
  };
}

async function loadJoined(
  loads: Array<() => Promise<LoadedBook>>,
): Promise<LoadedBook> {
  const loaded = await loads.reduce<Promise<LoadedBook[]>>(
    async (done, load) => [...(await done), await load()],
    Promise.resolve([]),
  );
  const [first] = loaded;
  if (!first) throw new Error("A book needs an entry");
  const attributions = [
    ...new Set(loaded.flatMap(({ book }) => book.attribution ?? [])),
  ];
  return {
    book: {
      ...first.book,
      attribution: attributions.length > 0 ? attributions.join("; ") : null,
    },
    units: loaded.flatMap(({ units }) => units),
  };
}

/** Import the manifest's books one after another into brain-data. */
export async function importBooks(
  manifest: Manifest,
  brainData: string,
  fetchText: FetchText,
  options: ImportOptions = {},
): Promise<ImportResult[]> {
  const loaders = loadersOf(manifest, fetchText, options);
  const slugs = [...new Set(manifest.books.map((entry) => entry.slug))];
  return slugs.reduce<Promise<ImportResult[]>>(async (done, slug) => {
    const results = await done;
    const { book, units } = await loadJoined(
      loaders
        .map((load, index) => withPart(load, manifest.books[index]?.part))
        .filter((_, index) => manifest.books[index]?.slug === slug),
    );
    if (units.length === 0) {
      throw new Error(`No sections found for ${book.slug}`);
    }
    const files = renderBook({ book, units });
    await writeBook(brainData, book.slug, files);
    return [...results, { slug: book.slug, entries: files.length }];
  }, Promise.resolve([]));
}
