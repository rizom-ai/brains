import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArchiveOcrWork } from "../src/adapters/archive-ocr";

describe("parseArchiveOcrWork, lettered parts", () => {
  it("reads a lettered title on one line as a part, its numbered sections under it", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-lettered-parts.html"),
        "utf8",
      ),
      {
        item: "theorienberden01marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien I",
        firstPage: 1,
        lastPage: 2,
      },
    );

    expect(units.map((unit) => [unit.parents.at(-1), unit.title])).toEqual([
      [
        "A. Die Physiokraten und einige ihrer Vorgänger und Zeitgenossen.",
        "1. Sir William Petty.",
      ],
      [
        "B. Adam Smith und der Begriff der produktiven Arbeit.",
        "1. Seine Bestimmung des Wertes durch die Arbeit.",
      ],
    ]);
  });

  it("reads a section's heading low on the page as a heading, not as notes", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-spaced-notes.html"),
        "utf8",
      ),
      {
        item: "theorienberden01marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien I",
        firstPage: 13,
        lastPage: 13,
        spacedNotes: true,
      },
    );

    expect(units.at(-1)?.title).toBe("3. Sir Dudley North und John Locke.");
  });
});

describe("parseArchiveOcrWork, Kautsky's headings", () => {
  it("reads a numbered section under the running head, a wide one that ends as a title, and an appendix with its title", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-kautsky-heads.html"),
        "utf8",
      ),
      {
        item: "theorienberden01marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien I",
        firstPage: 66,
        lastPage: 68,
        spacedNotes: true,
      },
    );

    expect(units.map((unit) => unit.title)).toEqual([
      "10. Th. A. H. Schmalz und Graf de Buat.",
      "11. Die für die Zirkulation erheischte Geldmenge.",
      "Anhang zu dem Tableau.",
      "Anhang. Der Begriff der produktiven Arbeit.",
    ]);
  });

  it("reads a roman title on one line after numbered sections as a chapter, numbered by its place, not as an example", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-lettered-parts.html"),
        "utf8",
      ),
      {
        item: "theorienberden01marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien I",
        firstPage: 1,
        lastPage: 4,
      },
    );

    expect([units.at(-1)?.parents.at(-1), units.at(-1)?.title]).toEqual([
      "I. Die Grundrente.",
      "1. Rodbertus.",
    ]);
  });

  it("reads a roman title before its first numbered section as a chapter where the volume sets numerals alone", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-roman-parts.html"),
        "utf8",
      ),
      {
        item: "theorienberden01marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien I",
        firstPage: 1,
        lastPage: 5,
      },
    );

    expect(
      units
        .filter((unit) => unit.title === "1. Rodbertus.")
        .map((unit) => unit.parents.at(-1)),
    ).toEqual(["I. Die Grundrente."]);
  });

  it("leaves a roman label set smaller than the text, as a table sets it, to the text", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-roman-parts.html"),
        "utf8",
      ),
      {
        item: "theorienberden01marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien I",
        firstPage: 1,
        lastPage: 5,
      },
    );

    expect(units.map((unit) => unit.title)).not.toContain("I. Agrikultur.");
  });

  it("leaves out an editor's signed note the page sets as text", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-spaced-notes.html"),
        "utf8",
      ),
      {
        item: "theorienberden01marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien I",
        firstPage: 14,
        lastPage: 14,
        spacedNotes: true,
        skipNotesSigned: ["K."],
      },
    );

    expect(units.flatMap((unit) => unit.paragraphs)).toEqual([
      "Der Handel der Nation bringt dem Lande den Profit der Arbeit, wie der Profit des Handels.",
    ]);
  });

  it("reads a running head whose page number the OCR set in superscript", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-kautsky-heads.html"),
        "utf8",
      ),
      {
        item: "theorienberden01marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien I",
        firstPage: 66,
        lastPage: 69,
        spacedNotes: true,
      },
    );

    expect(units.flatMap((unit) => unit.paragraphs).join(" ")).not.toContain(
      "6⁹",
    );
  });
});

describe("parseArchiveOcrWork, numbered sections in order", () => {
  it("reads only sections numbered in order, titled without an ornament, and no list's item", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-section-order.html"),
        "utf8",
      ),
      {
        item: "theorienberden03marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien III",
        firstPage: 1,
        lastPage: 3,
      },
    );

    expect(units.map((unit) => [unit.parents.at(-1), unit.title])).toEqual([
      ["I. Die Kritik.", "1. Der Wert."],
      ["I. Die Kritik.", "2. Der Mehrwert."],
    ]);
  });

  it("reads an appendix's roman sections set smaller than the text, where space sets them apart", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-section-order.html"),
        "utf8",
      ),
      {
        item: "theorienberden03marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien III",
        firstPage: 4,
        lastPage: 4,
      },
    );

    expect(units.map((unit) => [...unit.parents, unit.title])).toEqual([
      ["Anhang.", "I. Proudhon über den Zins."],
      ["Anhang.", "II. Luther über den Wucher."],
    ]);
  });

  it("reads an editor's closing bracket the OCR read as an exclamation mark", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-section-order.html"),
        "utf8",
      ),
      {
        item: "theorienberden03marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien III",
        firstPage: 1,
        lastPage: 3,
      },
    );

    expect(units[0]?.paragraphs[0]).toBe(
      "Der Wert der Arbeit ist der Wert [der Ware] und die Kritik der Arbeit, wie der Wert.",
    );
  });
});

describe("parseArchiveOcrWork, datelined articles", () => {
  const articles = async (
    skipHeadings: string[] = [],
  ): Promise<ReturnType<typeof parseArchiveOcrWork>> =>
    parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-articles.html"),
        "utf8",
      ),
      {
        item: "gesammelteschrif02marxuoft",
        title: "Gesammelte Schriften",
        citation: "GS II",
        firstPage: 1,
        lastPage: 3,
        datelined: true,
        skipHeadings,
      },
    );

  it("reads a topic, its articles above their datelines, and an article's numbered parts", async () => {
    const units = await articles();

    expect(units.map((unit) => [...unit.parents, unit.title])).toEqual([
      ["Die Räumung der Donaufürstentümer.", "Reden. — Saint-Arnaud."],
      [
        "Die Räumung der Donaufürstentümer.",
        "Der Stand des russischen Krieges.",
      ],
      ["Die Räumung der Donaufürstentümer.", "Die Belagerung von Silistria."],
      [
        "Die Räumung der Donaufürstentümer.",
        "Zum englischen Militärwesen.",
        "I",
      ],
      [
        "Die Räumung der Donaufürstentümer.",
        "Zum englischen Militärwesen.",
        "II",
      ],
      [
        "Die Räumung der Donaufürstentümer.",
        "Die Handelskrise im Parlament.",
        "I",
      ],
      [
        "Die Räumung der Donaufürstentümer.",
        "Die Handelskrise im Parlament.",
        "II",
      ],
    ]);
  });

  it("keeps an article's dateline as its first paragraph", async () => {
    const units = await articles();

    expect(units[0]?.paragraphs[0]).toBe(
      "London, 9. Juni 1854 (New York Tribune, 24. Juni 1854).",
    );
  });

  it("leaves out only the article a title names, not one alike in some words", async () => {
    const units = await articles([
      "Die Desorganisation der englischen Militärverwaltung.",
    ]);

    expect(units.map((unit) => unit.parents.at(-1))).toContain(
      "Zum englischen Militärwesen.",
    );
  });

  it("leaves out an article and its parts by the article's title", async () => {
    const units = await articles([
      "Die Belagerung von Silistria.",
      "Die Handelskrise im Parlament.",
    ]);

    expect(units.map((unit) => unit.title)).toEqual([
      "Reden. — Saint-Arnaud.",
      "Der Stand des russischen Krieges.",
      "I",
      "II",
    ]);
  });
});

describe("parseArchiveOcrWork, articles opening with their dateline", () => {
  it("opens an article at a paragraph that opens with its dateline, under a group whose title the running heads repeat", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-nrz.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-3",
        title: "Aus dem literarischen Nachlass",
        citation: "Nachlass III",
        firstPage: 95,
        lastPage: 100,
        datelined: true,
      },
    );

    // The group is titled as its heading prints it; its running heads repeat it.
    expect(units.map((unit) => [...unit.parents, unit.title])).toEqual([
      ["Das Ministerium Camphausen.", "Köln, 3. Juni."],
      ["Das Ministerium Camphausen.", "Köln, 13. Juni."],
      ["Die Polendebatte in Frankfurt.", "Köln, 7. August."],
      ["Die Polendebatte in Frankfurt.", "Köln, im Januar."],
    ]);
    expect(units[0]?.paragraphs).toEqual([
      "** Köln, 3. Juni. Die Zeiten ändern sich, wir ändern uns mit ihnen, und die Herren Camphausen und Hansemann wissen davon zu erzählen.",
    ]);
  });

  it("leaves out an article by its dateline, not another of the month", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-nrz.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-3",
        title: "Aus dem literarischen Nachlass",
        citation: "Nachlass III",
        firstPage: 95,
        lastPage: 100,
        datelined: true,
        skipHeadings: ["Köln, 3. Juni."],
      },
    );

    expect(units.map((unit) => unit.title)).toEqual([
      "Köln, 13. Juni.",
      "Köln, 7. August.",
      "Köln, im Januar.",
    ]);
  });
});

describe("parseArchiveOcrWork, sections numbered with a bracket", () => {
  it("reads sections numbered 1) and lettered A. as titled, a) below them, not the notes numbered so", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(
          import.meta.dir,
          "fixtures",
          "archive-ocr-bracketed-sections.html",
        ),
        "utf8",
      ),
      {
        item: "zur-kritik-der-politischen-okonomie",
        title: "Zur Kritik der politischen Oekonomie",
        citation: "Kritik",
        firstPage: 41,
        lastPage: 44,
      },
    );

    expect(units.map((unit) => [...unit.parents, unit.title])).toEqual([
      [
        "I. Das Geld oder die einfache Cirkulation.",
        "I. Das Geld oder die einfache Cirkulation.",
      ],
      ["I. Das Geld oder die einfache Cirkulation.", "1) Maaß der Werthe."],
      [
        "I. Das Geld oder die einfache Cirkulation.",
        "B. Theorieen von der Maaßeinheit des Geldes.",
      ],
      [
        "I. Das Geld oder die einfache Cirkulation.",
        "2) Cirkulationsmittel.",
        "a) Die Metamorphose der Waaren.",
      ],
      ["I. Das Geld oder die einfache Cirkulation.", "3) Geld."],
    ]);
  });

  it("reads a numbered note set close below the text, a little smaller than it, as a note", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(
          import.meta.dir,
          "fixtures",
          "archive-ocr-bracketed-sections.html",
        ),
        "utf8",
      ),
      {
        item: "zur-kritik-der-politischen-okonomie",
        title: "Zur Kritik der politischen Oekonomie",
        citation: "Kritik",
        firstPage: 41,
        lastPage: 47,
      },
    );
    const paragraphs = units.at(-1)?.paragraphs ?? [];

    // The text runs on across the note into the next page.
    expect(paragraphs.join("\n")).toContain(
      "durch die Arbeitszeit zu messende Tauschwerthe, sondern",
    );
    expect(paragraphs).toContain(
      "1) Die Sonderbarkeit, daß die Unze Gold in England als Maaßeinheit des Geldes in nicht aliquote Theile abgetheilt ist, erklärt sich wie folgt.",
    );
    // A list's item measured as small, spaced as the text is, stays text.
    expect(paragraphs.join("\n")).toContain(
      "wo es ihnen nicht zugänglich hätte sein sollen,",
    );
  });

  it("reads the lines below a rule read as dashes and a letter or two as notes", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(
          import.meta.dir,
          "fixtures",
          "archive-ocr-bracketed-sections.html",
        ),
        "utf8",
      ),
      {
        item: "zur-kritik-der-politischen-okonomie",
        title: "Zur Kritik der politischen Oekonomie",
        citation: "Kritik",
        firstPage: 41,
        lastPage: 49,
      },
    );
    const paragraphs = units.at(-1)?.paragraphs ?? [];

    // The text runs on across the notes into the next page.
    expect(paragraphs.join("\n")).toContain(
      "das als Material des Geldes diente, war gesellschaftlich gegeben.",
    );
    expect(paragraphs.join("\n")).not.toContain("πε");
    // Unmarked, the lines are a note run on from a page the fixture leaves
    // out, not the note pages before them.
    expect(paragraphs.at(-1)).toBe(
      "measure of value as if it remained perfectly stationary. Suppose, for instance, it is reduced in value, the relations stay the same.",
    );
  });

  it("reads notes filling most of a page against the text above them, not the page's lines", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(
          import.meta.dir,
          "fixtures",
          "archive-ocr-bracketed-sections.html",
        ),
        "utf8",
      ),
      {
        item: "zur-kritik-der-politischen-okonomie",
        title: "Zur Kritik der politischen Oekonomie",
        citation: "Kritik",
        firstPage: 41,
        lastPage: 51,
      },
    );
    const paragraphs = units.at(-1)?.paragraphs ?? [];

    expect(paragraphs.join("\n")).toContain(
      "die Geldnamen der Metallgewichte von ihren allgemeinen Gewichtsnamen",
    );
    expect(paragraphs.at(-1)).toStartWith("2) Der romantische A. Müller sagt");
    expect(paragraphs.at(-1)).toEndWith("Liberalität unentgeldlich münzt.“");
  });

  it("keeps the note run on below a rule read as dashes", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(
          import.meta.dir,
          "fixtures",
          "archive-ocr-bracketed-sections.html",
        ),
        "utf8",
      ),
      {
        item: "zur-kritik-der-politischen-okonomie",
        title: "Zur Kritik der politischen Oekonomie",
        citation: "Kritik",
        firstPage: 41,
        lastPage: 49,
      },
    );
    const paragraphs = units.at(-1)?.paragraphs ?? [];
    // Unmarked, the lines are a note run on from a page the fixture leaves
    // out, not the note pages before them.
    expect(paragraphs.at(-1)).toBe(
      "measure of value as if it remained perfectly stationary. Suppose, for instance, it is reduced in value, the relations stay the same.",
    );
  });
});

describe("parseArchiveOcrWork, bracketed titles set as Kautsky sets them", () => {
  it("reads a title run on to a centred line, one set across the measure, and Greek letters below them", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-wrapped-sections.html"),
        "utf8",
      ),
      {
        item: "p1theorienberden02marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien II.1",
        firstPage: 9,
        lastPage: 12,
        // Kautsky sets his notes as large as the text.
        spacedNotes: true,
      },
    );

    const section = [
      "I. Mehrwert und Profit.",
      "2. Ricardos Theorie des Profits.",
    ];
    expect(units.map((unit) => [...unit.parents, unit.title])).toEqual([
      [...section, "a) Ricardos Darstellung vom Wert."],
      [
        ...section,
        "b) Ricardos Darstellung von Profit, Profitrate, Produktionspreisen usw.",
      ],
      [
        ...section,
        "c) Wert und Produktionspreis in der Agrikultur.",
        "c) Wert und Produktionspreis in der Agrikultur.",
      ],
      [
        ...section,
        "c) Wert und Produktionspreis in der Agrikultur.",
        "α) Ricardos Anschauungen.",
      ],
      [...section, "d) Der Mehrwert."],
      [
        ...section,
        "e) Th. Chalmers und einige Anschauungen über die Rente von A. Smith.",
      ],
      [
        ...section,
        "f) Ferrier. Smith über die Akkumulation von Kapital. Eine neue Definition der produktiven Arbeit.",
      ],
      [...section, "h) Wert der Arbeitskraft und Wert der Arbeit."],
      [
        ...section,
        "i) Einige psychische Besonderheiten der Zwangskranken — ihr Verhältnis zur Realität, zum Aberglauben und zum Tod",
      ],
    ]);
    expect(units.at(-5)?.paragraphs[0]).toContain(
      "Ricardo ist hier keineswegs theoretisch klar.",
    );
  });

  it("reads a small e above a vowel as the umlaut the volume spells, or as a speck", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-wrapped-sections.html"),
        "utf8",
      ),
      {
        item: "p1theorienberden02marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien II.1",
        firstPage: 9,
        lastPage: 12,
        spacedNotes: true,
      },
    );

    expect(units.at(-1)?.paragraphs.at(-1)).toBe(
      "Der Tauschwerth wäre ein anderer, wäre der Tauschwerth nicht der Gebrauchswerth, kein Gebrauchswerth. Der sächsische Staat, der sächsische Hof; wäre er, wäre er.",
    );
  });
});

describe("parseArchiveOcrWork, headings set in the text's type", () => {
  const read = async (
    headings?: Array<{ page: number; opens: string; numeral?: string }>,
  ): Promise<ReturnType<typeof parseArchiveOcrWork>> =>
    parseArchiveOcrWork(
      await readFile(
        join(
          import.meta.dir,
          "fixtures",
          "archive-ocr-unnumbered-chapter.html",
        ),
        "utf8",
      ),
      {
        item: "10394216bsb",
        title: "Enthüllungen über den Kommunisten-Prozeß zu Köln",
        citation: "Enthüllungen",
        firstPage: 3,
        lastPage: 4,
        ...(headings ? { headings } : {}),
      },
    );

  it("opens the headings the manifest names by their first lines: a chapter numbered by place, a numbered piece by its number", async () => {
    const units = await read([
      { page: 4, opens: "Das Begleit-Schreiben" },
      { page: 4, opens: "1) Beilage 4" },
    ]);

    expect(units.map((unit) => [unit.title, unit.section])).toEqual([
      ["I. Vorläufiges.", "Enthüllungen, 3"],
      ["II. Das Begleit-Schreiben des rothen Katechismus.", "Enthüllungen, 4"],
      ["III. Die Fraktion Willich-Schapper.", "Enthüllungen, 4"],
      [
        "1) Beilage 4 zu „Herr Vogt“ von Karl Marx, London 1860.",
        "Enthüllungen, 4",
      ],
      ["Beilagen.", "Enthüllungen, 4"],
    ]);
    expect(units[1]?.paragraphs[0]).toStartWith("Die pr. Regierung");
  });

  it("opens a section above the line the manifest names with the numeral the scan lost", async () => {
    const units = await read([
      { page: 3, opens: "Paris war das einzige", numeral: "II" },
      { page: 4, opens: "1) Beilage 4", numeral: "IV" },
    ]);

    expect(
      units.map((unit) => [...unit.parents, unit.title].join(" > ")),
    ).toEqual([
      "I. Vorläufiges.",
      "II",
      "III. Die Fraktion Willich-Schapper.",
      "IV",
      // The appendices close the work beside its chapters.
      "Beilagen.",
    ]);
    expect(units[1]?.paragraphs[0]).toStartWith("Paris war das einzige");
  });

  it("titles a heading without the mark of the note it carries", async () => {
    const units = parseArchiveOcrWork(
      (
        await readFile(
          join(
            import.meta.dir,
            "fixtures",
            "archive-ocr-unnumbered-chapter.html",
          ),
          "utf8",
        )
      )
        .replace(">chismus.</span>", ">chismus *).</span>")
        .replace("Vorläufiges.", "Vorläufiges¹)."),
      {
        item: "10394216bsb",
        title: "Enthüllungen über den Kommunisten-Prozeß zu Köln",
        citation: "Enthüllungen",
        firstPage: 3,
        lastPage: 4,
        headings: [{ page: 4, opens: "Das Begleit-Schreiben" }],
      },
    );

    expect(units.map((unit) => unit.title).slice(0, 2)).toEqual([
      "I. Vorläufiges.",
      "II. Das Begleit-Schreiben des rothen Katechismus.",
    ]);
  });

  it("reads the line as text where the manifest names none", async () => {
    const units = await read();

    expect(units.map((unit) => unit.title)).toEqual([
      "I. Vorläufiges.",
      "II. Die Fraktion Willich-Schapper.",
      "Beilagen.",
    ]);
  });
});

describe("parseArchiveOcrWork, headings the manifest names by level and label", () => {
  /** A line of the page, set at the margin in the text's type, or in from it. */
  const line = (text: string, y: number, x = 245): string =>
    `<span class='ocr_line' title='bbox ${x} ${y} 2150 ${y + 80}; x_size 78'>${text}</span>`;
  const paragraph = (y: number): string =>
    [
      line("Die Kinder leiden an einer Lähmung der einen Seite, die", y, 330),
      line("schon früh beginnt und lange anhält, wie man es sieht.", y + 100),
    ].join("\n");
  const page = (leaf: number, lines: string[]): string =>
    `<div class='ocr_page' id='page_${String(leaf).padStart(6, "0")}' title='bbox 0 0 2400 3800'>
 <p class='ocr_par'>${lines.join("\n")}</p>
</div>`;
  const hocr = `<html><body>${[
    page(10, [
      line("Einleitung. Nosographische Stellung.", 500),
      paragraph(600),
      line("IIa. Geschichte der Lähmung.", 900),
      paragraph(1000),
    ]),
    page(11, [
      line("2 Typische Fälle der Lähmung.", 200, 900),
      line("A. Typische Fälle der Lähmung.", 500),
      paragraph(600),
      line("B. Leichte Fälle der Lähmung.", 900),
      paragraph(1000),
    ]),
    page(12, [
      line("XI—XVI. 3", 200, 1800),
      line("B. Leichte Fälle der Lähmung.", 300),
      paragraph(500),
      line("IIIb. Klinik der Lähmung.", 900),
      paragraph(1000),
      line("Pathologie der Lähmung.", 1300),
      paragraph(1400),
    ]),
    // Its running head carries the words of the heading below it.
    page(13, [
      line("KLINIK DER STARRE 4", 200, 900),
      line("KLINIK DER STARRE", 500),
      paragraph(600),
    ]),
  ].join("")}</body></html>`;

  it("opens chapters labelled as printed or unnumbered, and lettered sections, numbering on from the labels", () => {
    const units = parseArchiveOcrWork(hocr, {
      item: "infantile",
      title: "Die infantile Cerebrallähmung",
      citation: "Infantile",
      firstPage: 1,
      lastPage: 4,
      headings: [
        { page: 1, opens: "Einleitung. Nosographische", level: 1 },
        { page: 1, opens: "IIa. Geschichte", level: 1, label: "IIa" },
        { page: 2, opens: "A. Typische Fälle", level: 2, label: "A" },
        { page: 2, opens: "B. Leichte Fälle", level: 2, label: "B" },
        // A heading set high on its page is no running head.
        { page: 3, opens: "B. Leichte Fälle", level: 2, label: "B" },
        { page: 3, opens: "IIIb. Klinik", level: 1, label: "IIIb" },
        { page: 3, opens: "Pathologie der Lähmung" },
        { page: 4, opens: "KLINIK DER STARRE" },
      ],
    });

    expect(
      units.map((unit) => [...unit.parents, unit.title].join(" > ")),
    ).toEqual([
      "Einleitung. Nosographische Stellung.",
      "IIa. Geschichte der Lähmung. > IIa. Geschichte der Lähmung.",
      "IIa. Geschichte der Lähmung. > A. Typische Fälle der Lähmung.",
      "IIa. Geschichte der Lähmung. > B. Leichte Fälle der Lähmung.",
      "IIa. Geschichte der Lähmung. > B. Leichte Fälle der Lähmung.",
      "IIIb. Klinik der Lähmung.",
      "IV. Pathologie der Lähmung.",
      "V. Klinik der Starre",
    ]);
    expect(units[4]?.paragraphs[0]).toStartWith("Die Kinder leiden");
  });
});
