import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  pageText,
  parseArchiveOcrWork,
  workPages,
} from "../src/adapters/archive-ocr";
import {
  printedPageNumbers,
  type LeafReading,
} from "../src/adapters/archive-ocr-numbering";

describe("workPages", () => {
  it("lists a work's printed pages in reading order, the front matter's by their roman numbers", async () => {
    const hocr = await readFile(
      join(import.meta.dir, "fixtures", "archive-ocr-front.html"),
      "utf8",
    );

    expect(
      workPages(hocr, { firstPage: "V", lastPage: 3, skipPages: [2] }),
    ).toEqual(["V", "VI", "VII", 1, 3]);
    expect(
      workPages(hocr, { firstPage: "V", lastPage: "VI", skipPages: [] }),
    ).toEqual(["V", "VI"]);
    expect(pageText(hocr, "V")).toContain(
      "Indem ich hier die Darstellung der Traumdeutung versuche",
    );
  });

  it("names the front matter's pages from the one the scan's reading states as page I, where the edition prints no roman numbers", () => {
    const page = (leaf: number, pageno: string, text: string): string =>
      `<div class='ocr_page' id='page_${leaf}' title='bbox 0 0 3300 5300'>${pageno ? `<span class='ocr_pageno'>${pageno}</span>` : ""}
 <p class='ocr_par'><span class='ocr_line' title='bbox 300 1400 3000 1480; x_size 70'>${text}</span></p>
</div>`;
    const hocr = `<html><body>${page(0, "I", "ZUR AUFFASSUNG DER APHASIEN")}${page(1, "", "Herrn Dr. Josef Breuer in freundschaftlicher Verehrung gewidmet.")}${page(2, "1", "Die Lehre von der Aphasie hat in den letzten Jahren")}${page(3, "2", "eine bedeutende Förderung erfahren und manches mehr")}</body></html>`;

    expect(
      workPages(hocr, { firstPage: "II", lastPage: 2, skipPages: [] }),
    ).toEqual(["II", 1, 2]);
    expect(pageText(hocr, "II")).toContain("freundschaftlicher Verehrung");
  });

  it("numbers a page by the page number the scan's reading gives it, where its head reads as noise", () => {
    const page = (leaf: number, head: string): string =>
      `<div class='ocr_page' id='page_${leaf}' title='bbox 0 0 3300 5300'><span class='ocr_pageno'>${leaf + 10}</span>
 <p class='ocr_par'><span class='ocr_line' title='bbox 1500 200 1800 280; x_size 60'>${head}</span>
 <span class='ocr_line' title='bbox 300 400 3000 480; x_size 70'>le nom de communisme à ce qu'ils appelaient autrefois le jaco-</span></p>
</div>`;
    const hocr = `<html><body>${page(0, "ds 14 0")}${page(1, "— 0.")}${page(2, "_3 4")}</body></html>`;

    expect(
      workPages(hocr, { firstPage: 10, lastPage: 12, skipPages: [] }),
    ).toEqual([10, 11, 12]);
    expect(
      workPages(`<html><body>${page(0, "ds 14 0")}</body></html>`, {
        firstPage: 10,
        lastPage: 10,
        skipPages: [],
      }),
    ).toEqual([10]);
  });
});

describe("pageText, a page whose number the scan states", () => {
  it("reads a line of text that opens with a number as text, not as the page's running head", () => {
    const line = (y: number, text: string): string =>
      `<span class='ocr_line' title='bbox 100 ${y} 2000 ${y + 60}; x_size 60'>${text}</span>`;
    const hocr = `<html><body><div class='ocr_page' id='page_0' title='bbox 0 0 2100 3300'><span class='ocr_pageno'>246</span>
 <p class='ocr_par'>${line(40, "Eine Aetherinjektion stellte den Kornealreflex für kurze Zeit")}
 ${line(110, "wieder her.")}</p>
 <p class='ocr_par'>${line(190, "Um 7 Uhr wurde die Beobachtung des Kranken abgebrochen.")}
 ${line(260, "Tod ohne Konvulsionen um 8 Uhr Abends. Es schien die Dia-")}
 ${line(330, "gnose gerechtfertigt: Scorbutus, Hæmorrhagia cerebri intermeninge-")}</p>
</div></body></html>`;

    expect(pageText(hocr, 246)).toStartWith(
      "Eine Aetherinjektion stellte den Kornealreflex für kurze Zeit",
    );
    expect(pageText(hocr, 246)).toContain(
      "Um 7 Uhr wurde die Beobachtung des Kranken abgebrochen.",
    );
  });
});

describe("printedPageNumbers", () => {
  /** A text page: its running head's number, or none where a chapter opens. */
  const text = (leaf: number, head: number | null): LeafReading => ({
    leaf,
    head,
    words: 300,
  });
  /** A plate: a picture between the pages, with no running text. */
  const plate = (leaf: number): LeafReading => ({
    leaf,
    head: null,
    words: 2,
  });

  it("requires two matching heads within four scan leaves, not four readings", () => {
    expect([...printedPageNumbers([text(8, 1), text(12, 5)]).values()]).toEqual(
      [1, 5],
    );
    expect([...printedPageNumbers([text(8, 1), text(13, 6)]).values()]).toEqual(
      [null, null],
    );
  });

  it("keeps the first of equally supported, incompatible page runs", () => {
    const pages = printedPageNumbers([
      text(1, 40),
      text(2, 41),
      text(3, 142),
      text(4, 143),
    ]);
    expect([...pages.values()]).toEqual([40, 41, 42, 43]);
  });

  it("numbers every page from its running heads, also pages that open a chapter", () => {
    const pages = printedPageNumbers([
      text(10, null),
      text(11, 2),
      text(12, 3),
      text(13, null),
      text(14, 5),
    ]);

    expect([10, 11, 12, 13, 14].map((leaf) => pages.get(leaf))).toEqual([
      1, 2, 3, 4, 5,
    ]);
  });

  it("keeps every number the scan states, however far the pages lie apart", () => {
    const stated = (leaf: number, head: number): LeafReading => ({
      leaf,
      head,
      stated: true,
      words: 300,
    });
    const pages = printedPageNumbers([
      stated(0, 105),
      stated(1, 106),
      stated(2, 424),
      stated(3, 112),
      stated(4, 15),
    ]);

    expect([0, 1, 2, 3, 4].map((leaf) => pages.get(leaf))).toEqual([
      105, 106, 424, 112, 15,
    ]);
  });

  it("leaves a plate between the pages unnumbered and numbers on after it", () => {
    const pages = printedPageNumbers([
      text(10, 1),
      text(11, 2),
      text(12, 3),
      plate(13),
      plate(14),
      text(15, null),
      text(16, 5),
      text(17, 6),
    ]);

    expect([12, 13, 14, 15, 16].map((leaf) => pages.get(leaf))).toEqual([
      3,
      null,
      null,
      4,
      5,
    ]);
  });

  it("counts no plate for leaves left out as rescans, which the pages skip", () => {
    const pages = printedPageNumbers([
      text(10, 1),
      text(11, 2),
      text(12, null),
      // Leaves 13 and 14 scanned 11 and 12 again.
      text(15, null),
      text(16, 5),
      text(17, 6),
    ]);

    expect([12, 15, 16].map((leaf) => pages.get(leaf))).toEqual([3, 4, 5]);
  });

  it("ignores a run of page numbers the OCR misread alike", () => {
    // 335 and 338 both read with a 5 for the 3.
    const pages = printedPageNumbers([
      text(10, 330),
      text(11, 331),
      text(12, 332),
      text(13, 333),
      text(14, 334),
      text(15, 355),
      text(16, 336),
      text(17, 337),
      text(18, 358),
      text(19, 339),
      text(20, 340),
      text(21, 341),
    ]);

    expect([15, 18].map((leaf) => pages.get(leaf))).toEqual([335, 338]);
  });

  it("ignores consecutive page numbers the OCR misread alike", () => {
    const pages = printedPageNumbers([
      text(10, 330),
      text(11, 331),
      text(12, 332),
      text(13, 333),
      text(14, 354),
      text(15, 355),
      text(16, 356),
      text(17, 337),
      text(18, 338),
      text(19, 339),
    ]);

    expect([14, 15, 16].map((leaf) => pages.get(leaf))).toEqual([
      334, 335, 336,
    ]);
  });

  it("ignores a long run of page numbers the OCR misread alike", () => {
    // 317 to 329 all read with a 5 for the 3, among the right ones.
    const heads = [
      ...Array.from({ length: 10 }, (_, index) =>
        text(10 + index, 307 + index),
      ),
      ...Array.from({ length: 13 }, (_, index) =>
        text(20 + index, 517 + index),
      ),
      ...Array.from({ length: 15 }, (_, index) =>
        text(33 + index, 330 + index),
      ),
    ];
    const pages = printedPageNumbers(heads);

    expect([20, 26, 32].map((leaf) => pages.get(leaf))).toEqual([
      317, 323, 329,
    ]);
  });

  it("ignores a page number the OCR misread", () => {
    const pages = printedPageNumbers([
      text(10, 1),
      text(11, 2),
      text(12, 53),
      text(13, 4),
      text(14, 5),
    ]);

    expect(pages.get(12)).toBe(3);
  });

  /** A folded table's part, scanned across the leaf, its cells read as words. */
  const across = (leaf: number): LeafReading => ({
    leaf,
    head: null,
    words: 260,
    across: true,
  });
  /** A page that opens a chapter: no running head, a full page of text. */
  const opening = (leaf: number): LeafReading => text(leaf, null);

  it("numbers the pages either side of a table folded over ten leaves, its leaves unnumbered", () => {
    // Pages 37–40, the table's title on 41 and its blank back 42, five
    // folds each scanned across with their blank backs, then 43 opening a
    // chapter and 44–47.
    const pages = printedPageNumbers([
      ...[37, 38, 39, 40].map((page) => text(page + 9, page)),
      { leaf: 50, head: null, words: 4 },
      plate(51),
      ...[52, 54, 56, 58, 60].flatMap((leaf) => [
        across(leaf),
        { leaf: leaf + 1, head: null, words: 0 },
      ]),
      opening(62),
      ...[44, 45, 46, 47].map((page) => text(page + 19, page)),
    ]);

    expect(
      Array.from({ length: 63 - 46 }, (_, index) => pages.get(46 + index)),
    ).toEqual([
      37,
      38,
      39,
      40,
      41,
      42,
      ...Array.from({ length: 10 }, () => null),
      43,
    ]);
  });

  it("numbers the first pages before a folded table from the heads before it", () => {
    const pages = printedPageNumbers([
      opening(10),
      ...Array.from({ length: 30 }, (_, index) => text(11 + index, 2 + index)),
      { leaf: 41, head: null, words: 4 },
      plate(42),
      ...[43, 45, 47, 49, 51].flatMap((leaf) => [
        across(leaf),
        plate(leaf + 1),
      ]),
      opening(53),
      ...[35, 36, 37].map((page) => text(page + 19, page)),
    ]);

    expect([10, 11, 40, 41, 42, 53, 54].map((leaf) => pages.get(leaf))).toEqual(
      [1, 2, 31, 32, 33, 34, 35],
    );
  });

  it("numbers a page without a head before a folded table on from the page before", () => {
    // Page 40 lost its head; the table's title on 41, its blank back 42, a
    // fold's edge, five parts scanned across, then 43 opening a chapter.
    const pages = printedPageNumbers([
      ...[36, 37, 38, 39].map((page) => text(page + 3, page)),
      { leaf: 43, head: null, words: 66 },
      { leaf: 44, head: null, words: 4 },
      { leaf: 45, head: null, words: 1 },
      { leaf: 46, head: null, words: 1 },
      ...[47, 48, 49, 50, 51].map(across),
      opening(52),
      ...[44, 45, 46].map((page) => text(page + 9, page)),
    ]);

    expect(
      Array.from({ length: 53 - 43 }, (_, index) => pages.get(43 + index)),
    ).toEqual([40, 41, 42, null, null, null, null, null, null, 43]);
  });

  it("counts no plate for a leaf left out as a rescan", () => {
    // A work's half-title (57) and its blank back (58), its first page (59)
    // scanned twice, the rescan (leaf 74) left out, and a blank leaf
    // between them.
    const pages = printedPageNumbers([
      ...[53, 54, 55].map((page) => text(page + 13, page)),
      { leaf: 69, head: null, words: 1 },
      plate(70),
      { leaf: 71, head: null, words: 0 },
      opening(72),
      { leaf: 73, head: null, words: 0 },
      ...[60, 61, 62].map((page) => text(page + 15, page)),
    ]);

    expect([69, 70, 71, 72, 73, 75].map((leaf) => pages.get(leaf))).toEqual([
      56,
      57,
      58,
      59,
      null,
      60,
    ]);
  });

  it("still ignores a run of heads the OCR misread lower, with pages between", () => {
    // 330 to 341 read as 310 to 321 at the volume's end, a run of pages
    // between: no plates there to lower the numbering by twenty.
    const pages = printedPageNumbers([
      ...Array.from({ length: 40 }, (_, index) =>
        text(10 + index, 290 + index),
      ),
      ...Array.from({ length: 12 }, (_, index) =>
        text(50 + index, 310 + index),
      ),
    ]);

    expect([49, 50, 61].map((leaf) => pages.get(leaf))).toEqual([
      329, 330, 341,
    ]);
  });

  it("keeps the number a scan states for a page, however far it jumps: a paper's next issue", () => {
    const stated = (leaf: number, head: number): LeafReading => ({
      leaf,
      head,
      stated: true,
      words: 300,
    });
    const pages = printedPageNumbers([
      stated(0, 244),
      stated(1, 245),
      stated(2, 246),
      stated(3, 276),
      stated(4, 277),
      stated(5, 278),
      stated(6, 279),
    ]);

    expect([0, 1, 2, 3, 4, 5, 6].map((leaf) => pages.get(leaf))).toEqual([
      244, 245, 246, 276, 277, 278, 279,
    ]);
  });
});

describe("parseArchiveOcrWork, pages numbered by a bare number", () => {
  it("reads a page number standing alone at the head of the page", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-bare-heads.html"),
        "utf8",
      ),
      {
        item: "10067670bsb",
        title: "Herr Vogt",
        citation: "Herr Vogt",
        firstPage: 20,
        lastPage: 23,
      },
    );

    expect(units.map((unit) => unit.section)).toEqual([
      "Herr Vogt, 20",
      "Herr Vogt, 22",
    ]);
  });
});

describe("parseArchiveOcrWork, a running head read as two lines", () => {
  it("leaves out the head's title under its bare number", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-split-heads.html"),
        "utf8",
      ),
      {
        item: "dieklassenkmpf00marxuoft",
        title: "Die Klassenkämpfe in Frankreich 1848 bis 1850",
        citation: "Klassenkämpfe",
        firstPage: 20,
        lastPage: 23,
      },
    );

    expect(units[1]?.paragraphs).toEqual([
      "Der 25. Februar 1848 hatte Frankreich die Republik oktroyirt, der 25. Juni drang ihm die Revolution auf. Und Revolution bedeutete nach dem Juni: Umwälzung der bürgerlichen Gesellschaft.",
    ]);
  });
});

describe("parseArchiveOcrWork, front matter numbered by a bare roman numeral", () => {
  it("reads a roman page number standing alone at the head of the page", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-roman-heads.html"),
        "utf8",
      ),
      {
        item: "10067670bsb",
        title: "Herr Vogt",
        citation: "Herr Vogt",
        firstPage: "III",
        lastPage: 2,
      },
    );

    expect(units[0]?.section).toBe("Herr Vogt, III");
    expect(units[0]?.title).toBe("Vorwort.");
    expect(units[0]?.paragraphs[0]).toBe(
      "Unter dem Datum veröffentlichte ich eine Erklärung. Der Prozeß wurde niedergeschlagen.",
    );
  });
});

describe("a volume that numbers its columns", () => {
  /** A page of two columns, its head numbering both: 723 … 724. */
  const columnPage = (leaf: number, left: number | null): string =>
    [
      `<div class='ocr_page' id='page_${leaf}' title='bbox 0 0 2000 3000'>`,
      `<span class='ocr_line' title='bbox 100 100 1900 160; x_size 50'>${
        left === null
          ? "STICHWORT — STICHWORT."
          : `${left} STICHWORT — STICHWORT. ${left + 1}`
      }</span>`,
      ...Array.from(
        { length: 8 },
        (_, line) =>
          `<span class='ocr_line' title='bbox 100 ${300 + line * 80} 950 ${350 + line * 80}; x_size 50'>Spalte auf Blatt ${leaf} mit Text in der Zeile ${line} hier</span>`,
      ),
      "</div>",
    ].join("\n");
  const hocr = `<html><body>\n${[
    columnPage(0, 719),
    columnPage(1, 721),
    columnPage(2, 723),
    columnPage(3, null),
    columnPage(4, 727),
    columnPage(5, 729),
  ].join("\n")}\n</body></html>`;

  it("numbers each page by its first column, two to a page", () => {
    expect(workPages(hocr, { firstPage: 721, lastPage: 727 })).toEqual([
      721, 723, 725, 727,
    ]);
    expect(pageText(hocr, 725)).toContain("Spalte auf Blatt 3");
  });

  it("knows a head the OCR read as its two numbers and its title apart", () => {
    const apart = hocr.replace(
      /(<span class='ocr_line' title='bbox 100 100 1900 160; x_size 50'>)(\d+) (STICHWORT — STICHWORT\.) (\d+)<\/span>/gu,
      "<span class='ocr_line' title='bbox 100 100 300 160; x_size 50'>$2</span>\n<span class='ocr_line' title='bbox 700 100 1300 160; x_size 50'>$3</span>\n<span class='ocr_line' title='bbox 1700 100 1900 160; x_size 50'>$4</span>",
    );

    expect(workPages(apart, { firstPage: 721, lastPage: 727 })).toEqual([
      721, 723, 725, 727,
    ]);
  });
});

describe("a volume whose front matter no head numbers", () => {
  /** A page of text, its running head numbering it where it has one. */
  const textPage = (leaf: number, head: string | null, words: string): string =>
    [
      `<div class='ocr_page' id='page_${leaf}' title='bbox 0 0 2000 3000'>`,
      ...(head === null
        ? []
        : [
            `<span class='ocr_line' title='bbox 200 100 1800 160; x_size 50'>${head}</span>`,
          ]),
      ...Array.from(
        { length: 8 },
        (_, line) =>
          `<span class='ocr_line' title='bbox 200 ${300 + line * 80} 1800 ${350 + line * 80}; x_size 50'>${words} in der Zeile ${line} und noch mehr Worte hier</span>`,
      ),
      "</div>",
    ].join("\n");
  const hocr = `<html><body>\n${[
    textPage(0, null, "Titelblatt"),
    textPage(1, null, "Vorwort zur zweiten Auflage"),
    textPage(2, null, "Erstes Kapitel"),
    textPage(3, "2 Die sexuellen Abirrungen.", "Weiter im Text"),
    textPage(4, "Die sexuellen Abirrungen. 3", "Noch weiter"),
    // A line of the text the OCR read with a roman numeral before it.
    textPage(5, null, "I großen Verbreitung"),
    textPage(6, "Die sexuellen Abirrungen. 5", "Am Ende"),
  ].join("\n")}\n</body></html>`;

  it("numbers its pages in roman from the page the scan's reading states", () => {
    const named = hocr.replace(
      "id='page_1' title='bbox 0 0 2000 3000'>",
      "$&<span class='ocr_pageno'>III</span>",
    );

    expect(workPages(named, { firstPage: "III", lastPage: "III" })).toEqual([
      "III",
    ]);
    expect(pageText(named, "III")).toContain("Vorwort zur zweiten Auflage");
  });

  it("takes no line of the text for a roman head", () => {
    expect(() => workPages(hocr, { firstPage: "I", lastPage: "I" })).toThrow(
      "No page I",
    );
  });
});
