import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArchiveOcrWork } from "../src/adapters/archive-ocr";

describe("parseArchiveOcrWork, notes marked by asterisks", () => {
  it("reads a line that opens with an asterisk low on the page as a note, though set as large as the text", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-star-notes.html"),
        "utf8",
      ),
      {
        item: "ldpd_14861084_000",
        title: "Das Elend der Philosophie",
        citation: "Elend",
        firstPage: 70,
        lastPage: 71,
      },
    );

    expect(units[0]?.paragraphs).toEqual([
      "Der Titre des Geldes ist der Werth der Dinge, und dies gilt ebenso von Gold und Silber, wie von Getreide und Wein. Indess, kaum war der Betrug ruchbar geworden, als sein Geld auf den richtigen Werth reduzirt ward, wie der Werth der Dinge und des Geldes.",
      "*) Titre heisst einerseits Titel, Name, andererseits aber auch, bei Gold und Silber, deren Feingehalt.",
    ]);
  });

  it("reads a centred line of a paragraph sign, a number and a title as a section", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-star-notes.html"),
        "utf8",
      ),
      {
        item: "ldpd_14861084_000",
        title: "Das Elend der Philosophie",
        citation: "Elend",
        firstPage: 70,
        lastPage: 72,
      },
    );

    expect(units.at(-1)?.title).toBe("§ 2. Der konstituirte Werth.");
  });

  it("reads a numbered section opening a page, however high, as a section", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-star-notes.html"),
        "utf8",
      ),
      {
        item: "ldpd_14861084_000",
        title: "Das Elend der Philosophie",
        citation: "Elend",
        firstPage: 70,
        lastPage: 73,
      },
    );

    expect(units.at(-1)?.title).toBe(
      "§ 3. Anwendung des Gesetzes der Proportionalität des Werthes.",
    );
  });

  it("sets an appendix beside the chapters, within the part, not under the last chapter", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-roman-sections.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-1",
        title:
          "Differenz der demokritischen und epikureischen Naturphilosophie",
        citation: "Nachlass I",
        firstPage: 71,
        lastPage: 77,
        corrections: [
          {
            page: 76,
            from: "Hrouνοεt hεεαι und πτ%ιμια ποινεια.",
            to: "Ἄτομοι ἀρχαί und ἄτομα στοιχεῖα.",
          },
        ],
      },
    );

    expect(units.at(-1)?.title).toBe("Anhang I.");
    expect(units.at(-1)?.parents).toEqual([
      "Zweiter Theil. Ueber die Differenz der demokritischen und epikureischen Physik im Besonderen.",
    ]);
  });

  it("leaves a quotation below a numbered section's title to the text", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-star-notes.html"),
        "utf8",
      ),
      {
        item: "ldpd_14861084_000",
        title: "Das Elend der Philosophie",
        citation: "Elend",
        firstPage: 70,
        lastPage: 74,
      },
    );

    expect(units.at(-1)?.title).toBe("§ 4. Konkurrenz und Monopol.");
    expect(units.at(-1)?.paragraphs[0]).toStartWith("„Die Konkurrenz gehört");
  });

  it("joins a word broken at a line's end the OCR marked with ¬", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-star-notes.html"),
        "utf8",
      ),
      {
        item: "ldpd_14861084_000",
        title: "Das Elend der Philosophie",
        citation: "Elend",
        firstPage: 70,
        lastPage: 75,
      },
    );

    expect(units.at(-1)?.paragraphs.join(" ")).toContain(
      "nach Herrn Proudhon der Werth",
    );
  });

  it("leaves out the notes an editor signed, the author's kept", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-star-notes.html"),
        "utf8",
      ),
      {
        item: "ldpd_14861084_000",
        title: "Das Elend der Philosophie",
        citation: "Elend",
        firstPage: 76,
        lastPage: 76,
        skipNotesSigned: ["K."],
      },
    );

    expect(units[0]?.paragraphs).toEqual([
      "Der Werth der Dinge ist der Werth der Arbeit und des Geldes, sagt Herr Proudhon.",
      "**) Proudhon, Philosophie de la misère, I, p. 50.",
    ]);
  });
});

describe("parseArchiveOcrWork, notes set apart by space", () => {
  it("reads full lines below a gap in the page's lower half as notes, each indented line opening one", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-spaced-notes.html"),
        "utf8",
      ),
      {
        item: "theorienberden01marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien I",
        firstPage: 11,
        lastPage: 12,
        skipNotesSigned: ["K."],
        spacedNotes: true,
      },
    );

    expect(units[0]?.paragraphs).toEqual([
      "Der Handel bringt der Nation einen Überschuß, der den Profit des Landes bildet. Seine Größe steht im Verhältnis zu der Arbeit der Nation und des Landes, wie der Handel selbst.¹ Der Profit der Nation ist der Handel des Landes, und die Arbeit der Nation ist sein Wert.",
      "„Die Arbeit des Landes ist der Wert der Nation und der Profit des Handels.“ (l. c. S. 63.)",
    ]);
  });
});

describe("a note that runs on below the next page's heading", () => {
  const line = (y: number, text: string): string =>
    `<span class='ocr_line' title='bbox 200 ${y} 1800 ${y + 50}; x_size 50'>${text}</span>`;
  const textPage = (leaf: number, head: number, lines: string[]): string =>
    [
      `<div class='ocr_page' id='page_${leaf}' title='bbox 0 0 2000 3000'>`,
      line(100, `— ${head} —`),
      ...lines.map((text, at) => line(300 + at * 80, text)),
      "</div>",
    ].join("\n");
  const filler = (leaf: number): string[] =>
    Array.from(
      { length: 6 },
      (_, at) =>
        `Der Vortrag auf Blatt ${leaf} geht in der Zeile ${at} weiter.`,
    );
  const hocr = `<html><body>\n${[
    textPage(0, 9, filler(0)),
    textPage(1, 10, [
      ...filler(1),
      "So endet der Satz, den die Anmerkung erklärt¹).",
      "¹) Eine Anmerkung des Übersetzers, die auf",
    ]),
    textPage(2, 11, [
      "Zweite Vorlesung.",
      ...filler(2),
      "der nächsten Seite weitergeht.",
    ]),
    textPage(3, 12, filler(3)),
  ].join("\n")}\n</body></html>`;

  it("joins the line to the note it runs on, under that note's passage", () => {
    const units = parseArchiveOcrWork(hocr, {
      item: "vortraege",
      title: "Anmerkungen",
      citation: "Vorträge",
      firstPage: 10,
      lastPage: 11,
      notesOnly: true,
      notesNamed: true,
      headings: [{ page: 11, opens: "Zweite Vorlesung", level: 1 }],
      notes: [
        { page: 10, opens: "¹) Eine Anmerkung" },
        { page: 11, opens: "der nächsten Seite", runsOn: true },
      ],
    });

    expect(units.map((unit) => unit.paragraphs)).toEqual([
      [
        "¹) Eine Anmerkung des Übersetzers, die auf der nächsten Seite weitergeht.",
      ],
    ]);
  });
});

describe("a note's passage that holds an abbreviation", () => {
  const line = (y: number, text: string): string =>
    `<span class='ocr_line' title='bbox 200 ${y} 1800 ${y + 50}; x_size 50'>${text}</span>`;
  const textPage = (leaf: number, head: number, lines: string[]): string =>
    [
      `<div class='ocr_page' id='page_${leaf}' title='bbox 0 0 2000 3000'>`,
      line(100, `— ${head} —`),
      ...lines.map((text, at) => line(300 + at * 80, text)),
      "</div>",
    ].join("\n");
  const filler = (leaf: number): string[] =>
    Array.from(
      { length: 6 },
      (_, at) =>
        `Der Vortrag auf Blatt ${leaf} geht in der Zeile ${at} weiter.`,
    );
  const hocr = `<html><body>\n${[
    textPage(0, 9, filler(0)),
    textPage(1, 10, [
      ...filler(1),
      "Sie thun im Schlaf, was sie sonst thun, wie z. B. ihre Aufgaben schreiben¹).",
      "Selten zögert sie bis zum 15. Jahr und ist dann besonders²).",
      "¹) Die Heinzelmännchen!",
      "²) Eine zweite Anmerkung.",
    ]),
    textPage(2, 11, filler(2)),
  ].join("\n")}\n</body></html>`;

  it("runs the passage on past a stop that ends an abbreviation or an ordinal", () => {
    const units = parseArchiveOcrWork(hocr, {
      item: "vortraege",
      title: "Anmerkungen",
      citation: "Vorträge",
      firstPage: 10,
      lastPage: 10,
      notesOnly: true,
      notesNamed: true,
      notes: [
        { page: 10, opens: "¹) Die Heinzel" },
        { page: 10, opens: "²) Eine zweite" },
      ],
    });

    expect(units.map((unit) => unit.title)).toEqual([
      "Sie thun im Schlaf, was sie sonst thun, wie z. B. ihre Aufgaben schreiben",
      "Selten zögert sie bis zum 15. Jahr und ist dann besonders",
    ]);
  });
});

describe("a note set to a heading, its mark a bare superscript", () => {
  const line = (y: number, text: string, size = 50): string =>
    `<span class='ocr_line' title='bbox 200 ${y} 1800 ${y + size}; x_size ${size}'>${text}</span>`;
  const hocr = `<html><body>\n${[
    [
      "<div class='ocr_page' id='page_0' title='bbox 0 0 2000 3000'>",
      line(100, "— 9 —"),
      ...Array.from({ length: 6 }, (_, at) =>
        line(
          300 + at * 80,
          `Der Vortrag auf Blatt 0 geht in der Zeile ${at} weiter.`,
        ),
      ),
      "</div>",
    ].join("\n"),
    [
      "<div class='ocr_page' id='page_1' title='bbox 0 0 2000 3000'>",
      line(100, "— 10 —"),
      line(300, "Ueber einen Fall von Wortblindheit.¹", 80),
      ...Array.from({ length: 6 }, (_, at) =>
        line(
          500 + at * 80,
          `Meine Herren, der Vortrag geht in der Zeile ${at} weiter.`,
        ),
      ),
      line(1100, "¹ Die beiden Vorlesungen sind die ersten einer Reihe."),
      line(1180, "Anmerkung des Uebersetzers."),
      "</div>",
    ].join("\n"),
  ].join("\n")}\n</body></html>`;

  it("sets the note under the heading that holds its mark", () => {
    const units = parseArchiveOcrWork(hocr, {
      item: "vorlesungen",
      title: "Anmerkungen",
      citation: "Vorlesungen",
      firstPage: 10,
      lastPage: 10,
      notesOnly: true,
      notesNamed: true,
      notesSigned: ["Anmerkung des Uebersetzers."],
      headings: [{ page: 10, opens: "Ueber einen Fall", level: 1 }],
      notes: [{ page: 10, opens: "¹ Die beiden" }],
    });

    expect(units.map((unit) => [unit.title, unit.paragraphs])).toEqual([
      [
        "Ueber einen Fall von Wortblindheit.",
        [
          "¹ Die beiden Vorlesungen sind die ersten einer Reihe. Anmerkung des Uebersetzers.",
        ],
      ],
    ]);
  });
});

describe("named notes beside specks at the page's edge", () => {
  const line = (x: number, y: number, text: string): string =>
    `<span class='ocr_line' title='bbox ${x} ${y} ${x === 20 ? 30 : 1800} ${y + 50}; x_size 50'>${text}</span>`;
  const textPage = (leaf: number, head: number, lines: string[]): string =>
    [
      `<div class='ocr_page' id='page_${leaf}' title='bbox 0 0 2000 3000'>`,
      line(200, 100, `— ${head} —`),
      ...lines,
      "</div>",
    ].join("\n");
  const filler = (leaf: number): string[] =>
    Array.from({ length: 6 }, (_, at) =>
      line(
        200,
        300 + at * 80,
        `Der Vortrag auf Blatt ${leaf} geht in der Zeile ${at} weiter.`,
      ),
    );
  const hocr = `<html><body>\n${[
    textPage(0, 9, filler(0)),
    textPage(1, 10, [
      ...filler(1),
      line(200, 800, "So schliesst der Vortrag, vorstellen kann.¹"),
      line(200, 1000, "¹ Der Kranke entzog sich bald darauf der Behandlung."),
      line(20, 1020, "I"),
      line(200, 1080, "Anmerkung des Uebersetzers."),
      line(20, 1100, "i"),
      line(200, 1140, "ELE ET"),
      line(200, 1200, "lllllll.llllllllllll AA L}"),
    ]),
    textPage(2, 11, filler(2)),
  ].join("\n")}\n</body></html>`;

  it("leaves out a line without a word the OCR read among the notes", () => {
    const units = parseArchiveOcrWork(hocr, {
      item: "vorlesungen",
      title: "Anmerkungen",
      citation: "Vorlesungen",
      firstPage: 10,
      lastPage: 10,
      notesOnly: true,
      notesNamed: true,
      notesSigned: ["Anmerkung des Uebersetzers."],
      notes: [{ page: 10, opens: "¹ Der Kranke" }],
    });

    expect(units.flatMap((unit) => unit.paragraphs)).toEqual([
      "¹ Der Kranke entzog sich bald darauf der Behandlung. Anmerkung des Uebersetzers.",
    ]);
  });
});
