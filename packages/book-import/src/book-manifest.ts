import { parse as parseYaml } from "yaml";
import { bookKindSchema } from "@brains/book";
import { z } from "@brains/utils/zod";
import { DEFAULT_SITE } from "./adapters/wikisource";

const manifestPartSchema: z.ZodObject<{
  siglum: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
}> = z.object({
  siglum: z.string().min(1),
  /**
   * The part's title as its title page names it: "Erster Theil". A part the
   * manifest leaves untitled takes its page's title, as a notebook does.
   */
  title: z.string().min(1).optional(),
});

interface BookFields {
  slug: z.ZodString;
  shortTitle: z.ZodOptional<z.ZodString>;
  part: z.ZodOptional<z.ZodString>;
  published: z.ZodDefault<z.ZodBoolean>;
  author: z.ZodString;
  year: z.ZodNumber;
  kind: typeof bookKindSchema;
}

/** An interface as a plain object type, which zod's object shapes require. */
type Shape<T> = { [K in keyof T]: T[K] };

/** What every manifest entry says about its book, whatever its source. */
const bookFields: BookFields = {
  slug: z.string().min(1),
  /** A title short enough for a book's spine. */
  shortTitle: z.string().min(1).optional(),
  /**
   * In a book joined from several entries, the title this entry's sections
   * sit under: "Vorwort zu Charcot, Neue Vorlesungen (1886)".
   */
  part: z.string().min(1).optional(),
  /** False for writings the author left unpublished, read from his papers. */
  published: z.boolean().default(true),
  author: z.string().min(1),
  year: z.number().int(),
  kind: bookKindSchema,
};

const ekgwbBookSchema: z.ZodObject<
  Shape<
    BookFields & {
      siglum: z.ZodOptional<z.ZodString>;
      parts: z.ZodOptional<z.ZodArray<typeof manifestPartSchema>>;
      title: z.ZodOptional<z.ZodString>;
    }
  >
> = z.object({
  ...bookFields,
  /** The book's siglum, for a book printed as one. */
  siglum: z.string().min(1).optional(),
  /**
   * A title printed in numbered parts is one book: each part is read from
   * its own siglum, in this order.
   */
  parts: z.array(manifestPartSchema).min(2).optional(),
  /** The work's own title, where the page heads it with a series title. */
  title: z.string().min(1).optional(),
});

/** A printed page: its number, or its roman number in the front matter. */
const printedPageSchema: z.ZodUnion<[z.ZodNumber, z.ZodString]> = z.union([
  z.number().int().positive(),
  z.string().regex(/^[IVXL]+$/),
]);

/** A line on a printed page, by the words it opens with: a note left out, a chapter set without its numeral. */
const pageLineSchema: z.ZodObject<{
  page: typeof printedPageSchema;
  opens: z.ZodString;
}> = z.object({ page: printedPageSchema, opens: z.string().min(1) });

/** A note's line by the words it opens with: one that opens a note, or runs on the note of the page before. */
const noteLineSchema: z.ZodObject<{
  page: typeof printedPageSchema;
  opens: z.ZodString;
  runsOn: z.ZodOptional<z.ZodBoolean>;
}> = z.object({
  page: printedPageSchema,
  opens: z.string().min(1),
  runsOn: z.boolean().optional(),
});

/**
 * A heading by the line that opens it, or the numeral the scan lost above
 * that line. Where it names the heading's level, the line is the heading as
 * printed: its label, if it has one, then its title.
 */
const headingLineSchema: z.ZodObject<{
  page: typeof printedPageSchema;
  opens: z.ZodString;
  numeral: z.ZodOptional<z.ZodString>;
  level: z.ZodOptional<z.ZodLiteral<0 | 1 | 2 | 3 | 4>>;
  label: z.ZodOptional<z.ZodString>;
  title: z.ZodOptional<z.ZodString>;
}> = z
  .object({
    page: printedPageSchema,
    opens: z.string().min(1),
    numeral: z
      .string()
      .regex(/^[IVXL]+$/)
      .optional(),
    /** 0 a part, 1 a chapter, 2 its sections (A., 1.), 3 theirs (a)), 4 theirs (α)). */
    level: z.literal([0, 1, 2, 3, 4]).optional(),
    /** The label as printed, without the stop after it: IIa, B, a); none for a heading without one. */
    label: z.string().min(1).optional(),
    /** A dictionary article's headword, which titles the article its line opens. */
    title: z.string().min(1).optional(),
  })
  .refine(
    (heading) => heading.label === undefined || heading.level !== undefined,
    {
      message: "A heading's label is named with its level",
    },
  )
  .refine(
    (heading) => heading.numeral === undefined || heading.level === undefined,
    { message: "A heading named by its level prints its own label" },
  );

/**
 * A scan's page image with its printed number, where the numbering breaks
 * off: a paper's next issue, which goes on many columns later.
 */
const numberedScanPageSchema: z.ZodObject<{
  url: z.ZodURL;
  page: z.ZodNumber;
}> = z.object({
  url: z.url(),
  page: z.number().int().positive(),
});

/** A scan another library holds: its page images, read with an OCR model. */
const scanSchema: z.ZodObject<{
  library: z.ZodString;
  url: z.ZodURL;
  pages: z.ZodArray<
    z.ZodUnion<readonly [z.ZodURL, typeof numberedScanPageSchema]>
  >;
  firstPage: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  /** The library, as the attribution names it: Polona. */
  library: z.string().min(1),
  /** The scanned item's page in the library. */
  url: z.url(),
  /** The scan's page images, in the order the scan holds them, each with its printed number where the numbering breaks off. */
  pages: z.array(z.union([z.url(), numberedScanPageSchema])).min(1),
  /** The printed number of the first image's page, where the scan's own page numbers read as noise: the pages follow it one by one. */
  firstPage: z.number().int().positive().optional(),
});

/** A scan's page as listed. */
export type ScanPage = z.output<typeof scanSchema>["pages"][number];

/**
 * The printed number of each of a scan's images: the one it names, else the
 * one after the image before it, the first image's the scan's first page;
 * an image before any number is left to its running head.
 */
export function scanPageNumbers(
  scan: Pick<z.output<typeof scanSchema>, "pages" | "firstPage">,
): Array<number | undefined> {
  return scan.pages.reduce<Array<number | undefined>>((numbers, page) => {
    const before = numbers.length === 0 ? undefined : numbers.at(-1);
    const next =
      numbers.length === 0
        ? scan.firstPage
        : before === undefined
          ? undefined
          : before + 1;
    return [...numbers, typeof page === "string" ? next : page.page];
  }, []);
}

const archiveOcrBookSchema: z.ZodObject<
  Shape<
    BookFields & {
      item: z.ZodString;
      citation: z.ZodString;
      ocr: z.ZodOptional<z.ZodString>;
      frontLeaf: z.ZodOptional<z.ZodNumber>;
      scan: z.ZodOptional<typeof scanSchema>;
      binarise: z.ZodDefault<z.ZodBoolean>;
      greek: z.ZodDefault<z.ZodBoolean>;
      firstPage: z.ZodUnion<[z.ZodNumber, z.ZodString]>;
      lastPage: z.ZodUnion<[z.ZodNumber, z.ZodString]>;
      title: z.ZodString;
      edition: z.ZodString;
      skipPages: z.ZodDefault<z.ZodArray<z.ZodNumber>>;
      skipHeadings: z.ZodDefault<z.ZodArray<z.ZodString>>;
      firstChapter: z.ZodDefault<z.ZodNumber>;
      references: z.ZodOptional<z.ZodArray<z.ZodURL>>;
      printedWords: z.ZodDefault<z.ZodArray<z.ZodString>>;
      skipNotes: z.ZodDefault<z.ZodArray<typeof pageLineSchema>>;
      headings: z.ZodDefault<z.ZodArray<typeof headingLineSchema>>;
      paragraphs: z.ZodDefault<z.ZodArray<typeof pageLineSchema>>;
      notes: z.ZodDefault<z.ZodArray<typeof noteLineSchema>>;
      skipNotesSigned: z.ZodDefault<z.ZodArray<z.ZodString>>;
      notesOnly: z.ZodDefault<z.ZodBoolean>;
      notesSigned: z.ZodDefault<z.ZodArray<z.ZodString>>;
      notesNamed: z.ZodDefault<z.ZodBoolean>;
      spacedNotes: z.ZodDefault<z.ZodBoolean>;
      curved: z.ZodDefault<z.ZodBoolean>;
      marginalia: z.ZodDefault<z.ZodBoolean>;
      datelined: z.ZodDefault<z.ZodBoolean>;
      verse: z.ZodDefault<z.ZodBoolean>;
      verseFrom: z.ZodOptional<
        z.ZodObject<{ page: typeof printedPageSchema; opens: z.ZodString }>
      >;
      opensWith: z.ZodOptional<z.ZodString>;
      closesWith: z.ZodOptional<z.ZodString>;
      columns: z.ZodDefault<z.ZodBoolean>;
    }
  >
> = z.object({
  ...bookFields,
  /** The archive.org item holding the scanned volume. */
  item: z.string().min(1),
  /** How a citation names the volume before its page: GW XIII. */
  citation: z.string().min(1),
  /** A Tesseract model to read the scan anew with, where the archive's text read the type wrong: frk for Fraktur. */
  ocr: z.string().min(1).optional(),
  /** The scan's leaf that is the front matter's page I, where the edition prints no roman numbers: its front pages, such as a dedication, are then named by their numbers. */
  frontLeaf: z.number().int().nonnegative().optional(),
  /** The scan, where another library holds it: `item` then names the scan for its corrections. */
  scan: scanSchema.optional(),
  /** The scan's paper is uneven in tone and its lines askew: each page is straightened and set black on white before it is read anew. */
  binarise: z.boolean().default(false),
  /**
   * The work quotes Greek, which the page's model reads as Latin letters:
   * each page is read again with an Ancient Greek model, and a word
   * it reads as Greek, and surer, takes that reading; the Greek is read from
   * the page as scanned, binarised or not. Needs `ocr`.
   */
  greek: z.boolean().default(false),
  /** The work's printed pages in the volume. */
  firstPage: printedPageSchema,
  lastPage: printedPageSchema,
  title: z.string().min(1),
  /** The printed edition the scan reproduces. */
  edition: z.string().min(1),
  /** Pages in the range that are not the author's, such as an editors' note. */
  skipPages: z.array(z.number().int().positive()).default([]),
  /** Sections to leave out by their headings, such as a piece in another language. */
  skipHeadings: z.array(z.string().min(1)).default([]),
  /** The number of the work's first chapter, where it goes on from another. */
  firstChapter: z.number().int().positive().default(1),
  /** Transcriptions of the work, of any edition, to check the OCR against: a text, or a web page per chapter. */
  references: z.array(z.url()).min(1).optional(),
  /** Words the scan shows printed so, which no dictionary knows: names and the period's spellings. The OCR check reads them as right. */
  printedWords: z.array(z.string().min(1)).default([]),
  /** Notes not the author's, such as an editor's or translator's, left out. */
  skipNotes: z.array(pageLineSchema).default([]),
  /**
   * Headings the edition sets in the text's type, which their place on the
   * page does not tell from the text, by the line that opens them: one with
   * its level is what the manifest says, its label as printed or none;
   * otherwise a numbered or lettered one keeps its label, one without opens
   * a chapter numbered by place; a section's numeral the scan lost stands
   * above it.
   */
  headings: z.array(headingLineSchema).default([]),
  /** Pages the OCR read too askew to tell paragraphs by their indent: on each, the lines that open one, by their opening words; no other line there opens one. */
  paragraphs: z.array(pageLineSchema).default([]),
  /** Pages whose notes the OCR set as the text, too close below it to tell: on each, the lines that open a note, by their opening words; no other line there opens one, but one named as running on the note of the page before. */
  notes: z.array(noteLineSchema).default([]),
  /** An editor's signatures (K.): the notes ending in one are left out. */
  skipNotesSigned: z.array(z.string().min(1)).default([]),
  /**
   * The work is the notes the author set to another's text, as a translator
   * or an editor: the text is left out, and each note stands under the
   * passage it is set to.
   */
  notesOnly: z.boolean().default(false),
  /** Of such notes, only those ending in one of these signatures are the author's. */
  notesSigned: z.array(z.string().min(1)).default([]),
  /** The manifest names every note of the work by its opening: a page whose notes it does not name has none. */
  notesNamed: z.boolean().default(false),
  /** The edition sets its notes as large as the text, below a rule the OCR does not read. */
  spacedNotes: z.boolean().default(false),
  /** The scan's lines curve, so their starts tell no indent: a paragraph opens only below a sentence's end. */
  curved: z.boolean().default(false),
  /** The edition glosses its paragraphs in the margin: the glosses are left out of the text. */
  marginalia: z.boolean().default(false),
  /** A volume of newspaper articles, each titled above its dateline: London, 9. Juni 1854. */
  datelined: z.boolean().default(false),
  /** The work is verse: its lines stay lines, and a stanza opens below the space it leaves. */
  verse: z.boolean().default(false),
  /** The line the work turns to verse at, to its end, as an essay closes on a poem. */
  verseFrom: z
    .object({ page: printedPageSchema, opens: z.string().min(1) })
    .optional(),
  /** The line the first page opens the work with, after another work's end. */
  opensWith: z.string().min(1).optional(),
  /** The line the last page closes the work with, before another work begins. */
  closesWith: z.string().min(1).optional(),
  /** The edition sets its pages in two columns, as a lexicon does: each is read down its left column, then its right. */
  columns: z.boolean().default(false),
});

/** What a coverage note says of the books' source, before it lists them. */
const coverageSchema: z.ZodObject<{
  author: z.ZodString;
  edition: z.ZodString;
  license: z.ZodString;
}> = z.object({
  author: z.string().min(1),
  /** The edition the texts come from, as a sentence names it. */
  edition: z.string().min(1),
  license: z.string().min(1),
});

/** A work of the oeuvre the brain does not hold, and why. */
const gapSchema: z.ZodObject<{
  citation: z.ZodOptional<z.ZodString>;
  pages: z.ZodOptional<z.ZodString>;
  title: z.ZodString;
  year: z.ZodOptional<z.ZodNumber>;
  reason: z.ZodString;
}> = z.object({
  /** The volume the edition prints it in, as cited: GW I; a work it leaves out has none. */
  citation: z.string().min(1).optional(),
  pages: z.string().min(1).optional(),
  title: z.string().min(1),
  year: z.number().int().optional(),
  reason: z.string().min(1),
});

const dtaTeiBookSchema: z.ZodObject<
  Shape<
    BookFields & {
      id: z.ZodString;
      citation: z.ZodString;
      title: z.ZodString;
      edition: z.ZodString;
      skipHeadings: z.ZodDefault<z.ZodArray<z.ZodString>>;
    }
  >
> = z.object({
  ...bookFields,
  /** The Deutsches Textarchiv's id for the text, e.g. marx_manifestws_1848. */
  id: z.string().min(1),
  /** How a citation names the work before its page: Kapital I, 23. */
  citation: z.string().min(1),
  title: z.string().min(1),
  /** The printed edition the transcription follows. */
  edition: z.string().min(1),
  /** Headings of divisions left out, e.g. an editor's preface. */
  skipHeadings: z.array(z.string().min(1)).default([]),
});

const wikisourceBookSchema: z.ZodObject<
  Shape<
    BookFields & {
      page: z.ZodString;
      citation: z.ZodString;
      title: z.ZodString;
      edition: z.ZodString;
      skipHeadings: z.ZodDefault<z.ZodArray<z.ZodString>>;
      site: z.ZodDefault<z.ZodString>;
      pages: z.ZodOptional<z.ZodArray<z.ZodString>>;
      from: z.ZodOptional<z.ZodString>;
      until: z.ZodOptional<z.ZodString>;
      textHeadings: z.ZodDefault<z.ZodArray<z.ZodString>>;
      omitHeadings: z.ZodDefault<z.ZodArray<z.ZodString>>;
      nested: z.ZodDefault<z.ZodBoolean>;
      printedNotes: z.ZodDefault<z.ZodBoolean>;
      skipNotes: z.ZodDefault<z.ZodArray<z.ZodString>>;
    }
  >
> = z.object({
  ...bookFields,
  /** The work's page title on its Wikisource: Zur Judenfrage. */
  page: z.string().min(1),
  /** The Wikisource the work is on. */
  site: z.string().min(1).default(DEFAULT_SITE),
  /** The pages the work is set out over, in order, where it is not on its own page. */
  pages: z.array(z.string().min(1)).min(1).optional(),
  /** The heading the work opens with, where the page holds an edition's front matter before it. */
  from: z.string().min(1).optional(),
  /** The heading after the work, where the page goes on with others. */
  until: z.string().min(1).optional(),
  /** Centred lines that are the text's own, such as a motto, not headings. */
  textHeadings: z.array(z.string().min(1)).default([]),
  /** Centred lines an editor set, neither heading nor text: left out. */
  omitHeadings: z.array(z.string().min(1)).default([]),
  /** The page's heading tags, h2 to h6, nest as the work's parts do. */
  nested: z.boolean().default(false),
  /** The page's references are the printed book's notes, not Wikisource's own. */
  printedNotes: z.boolean().default(false),
  /** Openings of printed notes left out: an editor's, not the author's. */
  skipNotes: z.array(z.string().min(1)).default([]),
  /** How a citation names the work before its page: Judenfrage, 182. */
  citation: z.string().min(1),
  title: z.string().min(1),
  /** The printed edition the transcription follows. */
  edition: z.string().min(1),
  /** Headings of sections left out, e.g. letters written by others. */
  skipHeadings: z.array(z.string().min(1)).default([]),
});

const mlwerkeBookSchema: z.ZodObject<
  Shape<
    BookFields & {
      pages: z.ZodArray<z.ZodURL>;
      citation: z.ZodString;
      title: z.ZodString;
      edition: z.ZodString;
      fixes: z.ZodDefault<
        z.ZodArray<
          z.ZodObject<{ page: z.ZodString; from: z.ZodString; to: z.ZodString }>
        >
      >;
      headings: z.ZodDefault<
        z.ZodArray<
          z.ZodObject<{
            level: z.ZodNumber;
            title: z.ZodString;
            match: z.ZodOptional<z.ZodArray<z.ZodString>>;
          }>
        >
      >;
      articles: z.ZodDefault<z.ZodBoolean>;
      skipHeadings: z.ZodDefault<z.ZodArray<z.ZodString>>;
    }
  >
> = z.object({
  ...bookFields,
  /** Each page is an article of a volume, titled by the page's first-level heading. */
  articles: z.boolean().default(false),
  /** The work's pages on mlwerke.de, in reading order, as the Internet Archive keeps them. */
  pages: z.array(z.url()).min(1),
  /** How a citation names the work before its MEW page: Manuskripte 1844, 471. */
  citation: z.string().min(1),
  title: z.string().min(1),
  /** The MEW volume the transcription follows. */
  edition: z.string().min(1),
  /** The transcription's slips, each fixed on its MEW page. */
  fixes: z
    .array(
      z.object({
        page: z.string().min(1),
        from: z.string().min(1),
        to: z.string(),
      }),
    )
    .default([]),
  /** The work's headings in order, where its pages set them as centred lines among others. */
  headings: z
    .array(
      z.object({
        level: z.number().int().min(1),
        title: z.string().min(1),
        match: z.array(z.string().min(1)).optional(),
      }),
    )
    .default([]),
  /** Sections to leave out by their headings, with what stands under them: another author's article. */
  skipHeadings: z.array(z.string().min(1)).default([]),
});

const megaEtxBookSchema: z.ZodObject<
  Shape<
    BookFields & {
      citation: z.ZodString;
      parts: z.ZodArray<z.ZodObject<{ file: z.ZodString; text: z.ZodString }>>;
      title: z.ZodString;
      edition: z.ZodString;
      skipHeadings: z.ZodDefault<z.ZodArray<z.ZodString>>;
    }
  >
> = z.object({
  ...bookFields,
  /** How a citation names the volume before its page: MEGA² II/1. */
  citation: z.string().min(1),
  /** The volumes the work runs over, each with the editors' title of it there. */
  parts: z
    .array(z.object({ file: z.string().min(1), text: z.string().min(1) }))
    .min(1),
  title: z.string().min(1),
  /** The printed MEGA volumes the transcription follows. */
  edition: z.string().min(1),
  /** Headings of divisions left out. */
  skipHeadings: z.array(z.string().min(1)).default([]),
});

/** A work transcribed by Project Gutenberg, read from the ebook's HTML as a Wikisource page is. */
const gutenbergBookSchema: z.ZodObject<
  Shape<
    BookFields & {
      ebook: z.ZodNumber;
      citation: z.ZodString;
      title: z.ZodString;
      edition: z.ZodString;
      skipHeadings: z.ZodDefault<z.ZodArray<z.ZodString>>;
      from: z.ZodOptional<z.ZodString>;
      until: z.ZodOptional<z.ZodString>;
      textHeadings: z.ZodDefault<z.ZodArray<z.ZodString>>;
      omitHeadings: z.ZodDefault<z.ZodArray<z.ZodString>>;
      printedNotes: z.ZodDefault<z.ZodBoolean>;
      skipNotes: z.ZodDefault<z.ZodArray<z.ZodString>>;
    }
  >
> = z.object({
  ...bookFields,
  /** The ebook's number at Project Gutenberg: 32370. */
  ebook: z.number().int().positive(),
  /** How a citation names the work before its page: Diplomatic History, 7. */
  citation: z.string().min(1),
  title: z.string().min(1),
  /** The printed edition the transcription follows. */
  edition: z.string().min(1),
  /** Headings of sections left out. */
  skipHeadings: z.array(z.string().min(1)).default([]),
  /** The heading the work opens with, after the edition's front matter. */
  from: z.string().min(1).optional(),
  /** The heading after the work. */
  until: z.string().min(1).optional(),
  /** Centred lines that are the text's own, not headings. */
  textHeadings: z.array(z.string().min(1)).default([]),
  /** Centred lines an editor set, neither heading nor text: left out. */
  omitHeadings: z.array(z.string().min(1)).default([]),
  /** The ebook's footnotes are the printed book's. */
  printedNotes: z.boolean().default(false),
  /** Openings of notes left out: an editor's, not the author's. */
  skipNotes: z.array(z.string().min(1)).default([]),
});

const SOURCES = [
  "ekgwb",
  "archive-ocr",
  "dta-tei",
  "wikisource",
  "gutenberg",
  "mega-etx",
  "mlwerke",
] as const;

/** A book of the manifest, read from its source. */
const bookSchema: z.ZodDiscriminatedUnion<
  [
    ReturnType<
      typeof ekgwbBookSchema.extend<{ source: z.ZodLiteral<"ekgwb"> }>
    >,
    ReturnType<
      typeof archiveOcrBookSchema.extend<{
        source: z.ZodLiteral<"archive-ocr">;
      }>
    >,
    ReturnType<
      typeof dtaTeiBookSchema.extend<{ source: z.ZodLiteral<"dta-tei"> }>
    >,
    ReturnType<
      typeof wikisourceBookSchema.extend<{
        source: z.ZodLiteral<"wikisource">;
      }>
    >,
    ReturnType<
      typeof gutenbergBookSchema.extend<{
        source: z.ZodLiteral<"gutenberg">;
      }>
    >,
    ReturnType<
      typeof megaEtxBookSchema.extend<{
        source: z.ZodLiteral<"mega-etx">;
      }>
    >,
    ReturnType<
      typeof mlwerkeBookSchema.extend<{
        source: z.ZodLiteral<"mlwerke">;
      }>
    >,
  ],
  "source"
> = z.discriminatedUnion("source", [
  ekgwbBookSchema
    .extend({ source: z.literal("ekgwb") })
    .refine(
      (book) => (book.siglum === undefined) !== (book.parts === undefined),
      { message: "A book names either its siglum or its parts" },
    )
    .refine((book) => book.parts === undefined || book.title !== undefined, {
      message: "A book of parts names its title",
    }),
  archiveOcrBookSchema
    .extend({ source: z.literal("archive-ocr") })
    .refine((book) => book.scan === undefined || book.ocr !== undefined, {
      message: "A scan another library holds is read with an OCR model",
    }),
  dtaTeiBookSchema.extend({ source: z.literal("dta-tei") }),
  wikisourceBookSchema.extend({ source: z.literal("wikisource") }),
  gutenbergBookSchema.extend({ source: z.literal("gutenberg") }),
  megaEtxBookSchema.extend({ source: z.literal("mega-etx") }),
  mlwerkeBookSchema.extend({ source: z.literal("mlwerke") }),
]);

export type ManifestBook = z.output<typeof bookSchema>;

const manifestSchema: z.ZodObject<{
  source: z.ZodOptional<z.ZodEnum<{ [K in (typeof SOURCES)[number]]: K }>>;
  coverage: z.ZodOptional<typeof coverageSchema>;
  gaps: z.ZodDefault<z.ZodArray<typeof gapSchema>>;
  books: z.ZodArray<typeof bookSchema>;
}> = z.object({
  /** The source of every book that names none of its own. */
  source: z.enum(SOURCES).optional(),
  coverage: coverageSchema.optional(),
  gaps: z.array(gapSchema).default([]),
  /** Entries that share a slug are one book, read from each in turn: short pieces from several volumes. */
  books: z
    .array(bookSchema)
    .min(1)
    .refine(
      (books) =>
        books.every((book) =>
          books.every(
            (other) =>
              other.slug !== book.slug ||
              ("title" in other ? other.title : undefined) ===
                ("title" in book ? book.title : undefined),
          ),
        ),
      { message: "Entries that share a slug share the book's title" },
    ),
});

export type Manifest = z.output<typeof manifestSchema>;

export type ScannedBook = Extract<ManifestBook, { source: "archive-ocr" }>;

/** One book of each scanned volume, in the manifest's order. */
export function firstOfEachVolume(books: ScannedBook[]): ScannedBook[] {
  return books.filter(
    (book, index) =>
      books.findIndex((other) => volumeKey(other) === volumeKey(book)) ===
      index,
  );
}

/** A volume as read: its scan, and the model it is read anew with, if any. */
export function volumeKey(book: ScannedBook): string {
  return [
    book.item,
    book.ocr ?? "",
    book.binarise ? "binarised" : "",
    book.greek ? "greek" : "",
    book.frontLeaf === undefined ? "" : `I@${book.frontLeaf}`,
    book.columns ? "columns" : "",
  ].join("|");
}

/** The manifest's books read from scanned volumes. */
export function scannedBooks(manifest: Manifest): ScannedBook[] {
  return manifest.books.filter(
    (book): book is ScannedBook => book.source === "archive-ocr",
  );
}

/** A misread line fixed, and what told the right reading. */
const correctionSchema: z.ZodObject<{
  page: z.ZodUnion<[z.ZodNumber, z.ZodString]>;
  from: z.ZodString;
  to: z.ZodString;
  by: z.ZodEnum<{ reference: "reference"; scan: "scan" }>;
}> = z.object({
  page: z.union([z.number().int(), z.string().min(1)]),
  from: z.string().min(1),
  to: z.string(),
  /** A transcription of the work, or the scan read again. */
  by: z.enum(["reference", "scan"]),
});

/** Corrections by scanned volume, kept beside a manifest. */
const correctionsSchema: z.ZodRecord<
  z.ZodString,
  z.ZodArray<typeof correctionSchema>
> = z.record(z.string(), z.array(correctionSchema));

export type Corrections = z.output<typeof correctionsSchema>;

export function parseCorrections(yaml: string): Corrections {
  return correctionsSchema.parse(parseYaml(yaml) ?? {});
}

/** A book names its source, or takes the manifest's. */
const withSources = z.looseObject({
  source: z.string().optional(),
  books: z.array(z.record(z.string(), z.unknown())).default([]),
});

export function parseManifest(yaml: string): Manifest {
  const raw = withSources.parse(parseYaml(yaml));
  return manifestSchema.parse({
    ...raw,
    books: raw.books.map((book) => ({ source: raw.source, ...book })),
  });
}
