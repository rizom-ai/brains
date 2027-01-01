import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pageText, parseArchiveOcrWork } from "../src/adapters/archive-ocr";
import { fixture, work } from "./archive-ocr-fixture";

describe("parseArchiveOcrWork with corrections", () => {
  it("replaces a line's misread words on the page the correction names", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      corrections: [{ page: 5, from: "rutscht ein", to: "rückt ein" }],
    });

    expect(units[0]?.paragraphs[3]).toBe(
      "Ein Satz unten auf der Seite läuft weiter, und am Rand rückt ein Wort nach unten.",
    );
  });

  it("lets a later correction fix what an earlier one wrote", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      corrections: [
        { page: 5, from: "rutscht ein", to: "ruckt ein" },
        { page: 5, from: "Rand ruckt", to: "Rand rückt" },
      ],
    });

    expect(units[0]?.paragraphs[3]).toBe(
      "Ein Satz unten auf der Seite läuft weiter, und am Rand rückt ein Wort nach unten.",
    );
  });

  it("drops a line a correction empties", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      corrections: [{ page: 5, from: "nach unten.", to: "" }],
    });

    expect(units[0]?.paragraphs[3]).toBe(
      "Ein Satz unten auf der Seite läuft weiter, und am Rand rutscht ein Wort",
    );
  });

  it("fixes one place: the line that is the correction's text, else the first that holds it", async () => {
    const page = pageText(await fixture(), 5, [
      { page: 5, from: "nach unten.", to: "hinab." },
      { page: 5, from: "e", to: "E" },
    ]);

    expect(page.split("\n")).toEqual([
      "DiE Ich-",
      "Analyse beginnt hier.",
      "Ein Satz unten auf der Seite",
      "läuft weiter, und am Rand rutscht ein Wort",
      "hinab.",
    ]);
  });

  it("gives a line the lines the OCR lost below it, where a whole line's correction holds several", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      corrections: [
        {
          page: 5,
          from: "Ein Satz unten auf der Seite",
          to: "Ein Satz unten auf der Seite\nund eine verlorene Zeile\nund noch eine",
        },
      ],
      paragraphs: [
        { page: 5, opens: "Ein Satz" },
        { page: 5, opens: "und eine" },
        { page: 5, opens: "und noch" },
      ],
    });

    expect(units[0]?.paragraphs.slice(2, 5)).toEqual([
      "Ein Satz unten auf der Seite",
      "und eine verlorene Zeile",
      "und noch eine läuft weiter, und am Rand rutscht ein Wort nach unten.",
    ]);
  });

  it("reads a table's row read from the scan as text, however it opens and wherever it stands", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      corrections: [{ page: 3, from: "I", to: "I | 100 | 60" }],
      paragraphs: [
        { page: 3, opens: "I |" },
        { page: 3, opens: "In der psychoanalytischen" },
        { page: 3, opens: "Es hat dabei" },
      ],
    });

    expect(units[0]?.paragraphs[0]).toBe(
      "|  |  |  |\n| --- | --- | --- |\n| I | 100 | 60 |",
    );
  });

  it("fixes a heading's line before the heading is read, where no text line is the correction's", async () => {
    const page = pageText(await fixture(), 3, [
      { page: 3, from: "I", to: "II" },
    ]);

    expect(page.split("\n").slice(0, 2)).toEqual([
      "II",
      "In der psychoanalytischen Theorie nehmen wir unbedenklich",
    ]);
  });

  it("stops on a correction that finds nothing to fix", async () => {
    const hocr = await fixture();

    expect(() =>
      parseArchiveOcrWork(hocr, {
        ...work,
        corrections: [{ page: 5, from: "nicht da", to: "da" }],
      }),
    ).toThrow('No "nicht da" on page 5 to correct');
  });

  it("reads a page's text with its corrections", async () => {
    expect(
      pageText(await fixture(), 5, [
        { page: 5, from: "rutscht ein", to: "rückt ein" },
      ]),
    ).toContain("rückt ein");
  });
});

describe("parseArchiveOcrWork on a scan's flaws", () => {
  it("numbers chapters in order whatever the OCR read", async () => {
    const units = parseArchiveOcrWork(await fixture(), work);

    expect(units.map((unit) => unit.title)).toEqual(["I", "II"]);
  });

  it("reads a line the OCR split at the same height as one line, and drops edge noise", async () => {
    const [, second] = parseArchiveOcrWork(await fixture(), work);

    expect(second?.paragraphs).toEqual([
      "Nach schweren mechanischen Erschütterungen ist ein Zustand beschrieben worden.",
      "Ein volles Verständnis ist bisher nicht erzielt worden.",
    ]);
  });

  it("takes a speck below the page middle for no rule, so the smaller text below it stays text", async () => {
    const hocr = (await fixture()).replace(
      "<span class='ocr_line' title='bbox 130 3710 2300 3815; x_size 66'>",
      "<span class='ocr_line' title='bbox 2585 3690 2598 3705; x_size 20'>*</span>\n  <span class='ocr_line' title='bbox 130 3710 2300 3815; x_size 66'>",
    );
    const units = parseArchiveOcrWork(hocr, work);

    expect(units.flatMap((unit) => unit.paragraphs).join("\n")).toContain(
      "Ein Satz unten auf der Seite läuft weiter",
    );
  });

  it("reads a year the OCR set in letters as figures", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, igog, 190g, igoi, 18gi, 188g und ig19; ig, iglu.",
    );

    expect(pageText(hocr, 4)).toContain(
      "Jones, 1909, 1909, 1901, 1891, 1889 und 1919; ig, iglu.",
    );
  });

  it("reads a year the OCR set with a g between its figures", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, 18g91, Ende 18g92 und I, 19g13, ig918. ig119, ig111) ig235; 1g, 17g01; um ii Uhr, ig Jahre, io Tage, die ii.",
    );

    expect(pageText(hocr, 4)).toContain(
      "Jones, 1891, Ende 1892 und I, 1913, 1918. 1919, 1911) ig235; 1g, 17g01; um 11 Uhr, 19 Jahre, 10 Tage, die ii.",
    );
  });

  it("reads loco citato and a page the OCR set as 1. c. and p- as l. c. and p.", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, 1. c., p- 270; 1.c. p- XLV; 1. Teil, 21. c., Typ- 3.",
    );

    expect(pageText(hocr, 4)).toContain(
      "Jones, l. c., p. 270; l.c. p. XLV; 1. Teil, 21. c., Typ- 3.",
    );
  });

  it("reads a double hyphen standing before a figure as an equals sign, before a word as a ditto mark", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, 5 + 10 ⸗ 15; ½ ⸗ Thee; Ver⸗",
    );

    expect(pageText(hocr, 4)).toContain("Jones, 5 + 10 = 15; ½ ⸗ Thee; Ver⸗");
  });

  it("reads a double hyphen inside a word as a hyphen, at the line's end as its break", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, (N. O.⸗Z., 1855), 10⸗, 20fache, (Netto-⸗) Ver⸗",
    );

    expect(pageText(hocr, 4)).toContain(
      "Jones, (N. O.-Z., 1855), 10-, 20fache, (Netto-) Ver⸗",
    );
  });

  it("leaves out an umlaut standing alone, a speck the facing page left", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "ö Jones, 1919. ů böse ö",
    );

    expect(pageText(hocr, 4)).toContain("Jones, 1919. böse");
    expect(pageText(hocr, 4)).not.toMatch(/(?<![\p{L}])[öů](?![\p{L}])/u);
  });

  it("leaves out an underscore standing alone, a speck", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "_ Jones, daß _ der, Völkern, __ Reichen, so diesmal _",
    );

    expect(pageText(hocr, 4)).toContain(
      "Jones, daß der, Völkern, Reichen, so diesmal",
    );
  });

  it("leaves out letters the facing page showed through between words, one letter over and over", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, nach EEE Hause, ee nn RR, S. 12 ff., pp. 3.",
    );

    expect(pageText(hocr, 4)).toContain("Jones, nach Hause, S. 12 ff., pp. 3.");
  });

  it("keeps a word's end that opens a line, though it reads like a misread word", async () => {
    const hocr = (await fixture()).replace(
      "Analyse beginnt .hier.",
      "sel‘, das Traumbuch.",
    );

    expect(pageText(hocr, 5)).toContain("sel‘, das Traumbuch.");
  });

  it("reads the italic Vbw and W, Ich, β), Zoë and daß the OCR misread", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, das Ybw, /bw, 7bw und Fbw, latenten YDw, solche vdw, System W#-Bw und W# als, dem lIchideal; ß) In, bei Krau ß), daß; Zo& Bertgang, Zo6&, Zo@, Zo£ und Zoë@; dab er, dal das, dal3 sie, dab „der, Dal Monte; er mub, dab",
    );

    expect(pageText(hocr, 4)).toContain(
      "Jones, das Vbw, Vbw, Vbw und Vbw, latenten Vbw, solche vbw, System W-Bw und W als, dem Ichideal; β) In, bei Krau ß), daß; Zoë Bertgang, Zoë, Zoë, Zoë und Zoë; daß er, daß das, daß sie, daß „der, Dal Monte; er muß, daß",
    );
  });

  it("reads W read as a backslash and V, a backslash before a word, Es read as Fs, und and wir misread", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, \\Vie Sie wissen, \\nur so. \\Wenn die \\WViederkehr, \\Fuß und Ges. \\Werke; Fs gibt Kunst nnd Sprache uud wif; er sel ünd äus, zü, äuf äb äls.",
    );

    expect(pageText(hocr, 4)).toContain(
      "Jones, Wie Sie wissen, nur so. Wenn die Wiederkehr, Fuß und Ges. Werke; Es gibt Kunst und Sprache und wir; er sei und aus, zu, auf ab als.",
    );
  });

  it("leaves out a backslash standing alone, a pencil mark, and reads one before a bracket as a note", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "\\ Jones, 1919. \\ und \\ \\) Über",
    );

    expect(pageText(hocr, 4)).toContain("Jones, 1919. und ¹) Über");
    expect(pageText(hocr, 4)).not.toContain("\\");
  });

  it("reads dgl. and an initial O the OCR set without their stop or with a zero, and Sch split from its word", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, Melonen u. dgl, um; u. dgl m.; u. dgl. so; Anna O0. und O0. Rank; Dgl, O0.5. Sch wierigkeiten, Sch wester.",
    );

    expect(pageText(hocr, 4)).toContain(
      "Jones, Melonen u. dgl., um; u. dgl. m.; u. dgl. so; Anna O. und O. Rank; Dgl, O0.5. Schwierigkeiten, Schwester.",
    );
  });

  it("reads loco citato the OCR set in capitals as l. c., not a name's initials", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, I. c. S. 1; I. C. S. 2; l. C. S. 3; J. c. S. 4; 1. C. S. 5; J. C. L. Sismondi.",
    );

    expect(pageText(hocr, 4)).toContain(
      "Jones, l. c. S. 1; l. c. S. 2; l. c. S. 3; l. c. S. 4; l. c. S. 5; J. C. L. Sismondi.",
    );
  });

  it("reads a quotation mark the OCR set as two single ones as one double", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, ‚‚Sinn‘‘ und ‚Wort‘, (,,So 1, 2, 1919.",
    );

    expect(pageText(hocr, 4)).toContain(
      "Jones, „Sinn“ und ‚Wort‘, („So 1, 2, 1919.",
    );
  });

  it("reads a quotation the OCR closed with a single mark as closed with a double one", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, „Totem und Tabu‘ und „Angst‘, ein „Besseren‘ geben!“, „nicht ‘den und ‚Wort‘, dem Wort ‚„Asien‘ hinzu.",
    );

    expect(pageText(hocr, 4)).toContain(
      "Jones, „Totem und Tabu“ und „Angst“, ein „Besseren‘ geben!“, „nicht ‘den und ‚Wort‘, dem Wort ‚„Asien‘ hinzu.",
    );
  });

  it("reads a first the OCR set as i before a month or a volume's part as 1", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, i. Mai 1919, i. Aufl., i. Teil; d. i. Mai.",
    );

    expect(pageText(hocr, 4)).toContain(
      "Jones, 1. Mai 1919, 1. Aufl., 1. Teil; d. i. Mai.",
    );
  });
});

describe("parseArchiveOcrWork, leaves scanned at two sizes", () => {
  it("reads every page at one scale, its running head below a wide margin", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-two-scales.html"),
        "utf8",
      ),
      {
        item: "enthullungen-1885",
        title: "Enthüllungen über den Kommunistenprozeß zu Köln",
        citation: "Enthüllungen",
        firstPage: 18,
        lastPage: 20,
        headings: [{ page: 20, opens: "1) Beilage 4" }],
      },
    );

    expect(units.map((unit) => [unit.title, unit.section])).toEqual([
      ["I. Vorläufiges.", "Enthüllungen, 18"],
      ["II. Das Archiv Dietz.", "Enthüllungen, 20"],
      [
        "1) Beilage 4 zu „Herr Vogt“ von Karl Marx, London 1860.",
        "Enthüllungen, 20",
      ],
    ]);
    // A piece numbered with a bracket stands below the section numbered in
    // roman above it.
    expect(units[2]?.parents).toEqual(["II. Das Archiv Dietz."]);
    expect(units[0]?.paragraphs).toHaveLength(6);
  });
});

describe("parseArchiveOcrWork, a page set with wide leading", () => {
  it("reads no line of the text as a title for the space every line leaves", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-leaded.html"),
        "utf8",
      ),
      {
        item: "bub_gb_d0M6AAAAcAAJ",
        title: "Herr Vogt",
        citation: "Herr Vogt",
        firstPage: 4,
        lastPage: 4,
      },
    );

    expect(units.map((unit) => unit.title)).toEqual(["Herr Vogt, 4"]);
    expect(units[0]?.paragraphs.join("\n")).toContain(
      "Nr. 41 über Vogt's Pamphlet: „Mein Prozeß gegen die Allgemeine Zeitung“.",
    );
  });
});

describe("parseArchiveOcrWork, a page scanned askew", () => {
  it("opens a paragraph only where a line is set in from the lines about it", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-skewed.html"),
        "utf8",
      ),
      {
        item: "freud-1940-gw-13",
        title: "Eine Teufelsneurose im siebzehnten Jahrhundert",
        citation: "GW XIII",
        firstPage: 333,
        lastPage: 333,
      },
    );
    const paragraphs = units.flatMap((unit) => unit.paragraphs);

    expect(paragraphs).toHaveLength(3);
    expect(paragraphs[0]).toEndWith("gegen den Vater gerichtet.");
    expect(paragraphs[1]).toStartWith(
      "Dieselbe Ambivalenz beherrscht nach unserer Auffassung das",
    );
    // A line set in that opens in lower case runs on the line above.
    expect(paragraphs[2]).toBe(
      "3. „Die Befreiung der Arbeit erfordert die Erhebung der zu Gemeingut der Gesellschaft und die Regelung der Gesammtarbeit mit gerechter Vertheilung des Arbeitsertrags.“",
    );
  });

  it("reads a column beside a picture by its own margin, not the text's across the page below", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-skewed.html"),
        "utf8",
      ),
      {
        item: "freud-1940-gw-13",
        title: "Eine Kindheitserinnerung des Leonardo da Vinci",
        citation: "GW XIII",
        firstPage: 335,
        lastPage: 335,
      },
    );
    const paragraphs = units.flatMap((unit) => unit.paragraphs);

    expect(paragraphs).toHaveLength(3);
    expect(paragraphs[1]).toStartWith("Die weibliche Brust zeigt zwei Mängel");
    expect(paragraphs[1]).toContain(
      "wahrscheinlich nach Leonardos Meinung die Milch",
    );
    // Below a paragraph's short last line, a line set in at all opens the next.
    expect(paragraphs[2]).toStartWith(
      "Wenn man von wenig bekannten inneren Antrieben",
    );
  });
});

describe("parseArchiveOcrWork, a scan whose lines curve", () => {
  it("opens a paragraph only below a sentence's end, where the line above stops short or the line is set in", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-curved.html"),
        "utf8",
      ),
      {
        item: "ldpd_13048930_000",
        title: "Der Bürgerkrieg in Frankreich",
        citation: "Bürgerkrieg",
        firstPage: 1,
        lastPage: 2,
        opensWith: "Am 4. September",
        curved: true,
      },
    );

    // A paragraph whose last line runs full, its next line set in no further
    // than the curve moves lines, stays joined: In einem Brief, below a quotation.
    expect(
      units.flatMap((unit) =>
        unit.paragraphs.map((paragraph) => paragraph.slice(0, 20)),
      ),
    ).toEqual([
      "Am 4. September 187⁰",
      "V. Das erste, was si",
      "D Die erste Frage, d",
      "Also: Am selben Aben",
    ]);
  });
});

describe("parseArchiveOcrWork, a poem", () => {
  it("keeps each line of verse, and opens a stanza below the space it leaves", () => {
    const line = (x: number, y: number, text: string): string =>
      `<span class='ocr_line' title='bbox ${x} ${y} ${x + 1000} ${y + 80}; x_size 80'>${text}</span>`;
    const hocr = `<html><body><div class='ocr_page' id='page_0' title='bbox 0 0 3000 4500'><span class='ocr_pageno'>604</span>
 <p class='ocr_par'>${[
   line(880, 1260, "Spielmann streicht die Geigen,"),
   line(880, 1348, "Die lichtbraunen Haare sich neigen,"),
   line(1030, 1434, "Trägt einen Säbel an der Seit’,"),
   line(880, 1610, "„Spielmann, Spielmann, was streichst du so sehr,"),
   line(1030, 1698, "Zerreißt dir ja deinen Bogen.“"),
 ].join("\n")}</p>
</div></body></html>`;

    const units = parseArchiveOcrWork(hocr, {
      item: "mew-40",
      title: "Wilde Lieder",
      citation: "MEW 40",
      firstPage: 604,
      lastPage: 604,
      verse: true,
    });

    expect(units.flatMap((unit) => unit.paragraphs)).toEqual([
      "Spielmann streicht die Geigen,  \nDie lichtbraunen Haare sich neigen,  \nTrägt einen Säbel an der Seit’,",
      "„Spielmann, Spielmann, was streichst du so sehr,  \nZerreißt dir ja deinen Bogen.“",
    ]);
  });
});

describe("parseArchiveOcrWork, a dictionary's articles", () => {
  it("titles an article by the headword the manifest names, the line staying its text, though it names the line's paragraph too", () => {
    const line = (x: number, y: number, text: string): string =>
      `<span class='ocr_line' title='bbox ${x} ${y} ${x + 1300} ${y + 60}; x_size 60'>${text}</span>`;
    const hocr = `<html><body><div class='ocr_page' id='page_0' title='bbox 0 0 1500 3000'><span class='ocr_pageno'>105</span>
 <p class='ocr_par'>${[
   line(100, 200, "the Austrians, and was pillaged by the French."),
   line(140, 270, "ARMADA, Spanish, the great naval arma-"),
   line(100, 340, "ment sent by King Philip II. of Spain, in 1588."),
   line(140, 410, "The fleet consisted of 130 vessels."),
   line(140, 480, "AYACUCHO, a department of Peru, where"),
   line(100, 550, "the Spaniards were defeated in 1824."),
 ].join("\n")}</p>
</div></body></html>`;

    const units = parseArchiveOcrWork(hocr, {
      item: "cyclopaedia",
      title: "Articles",
      citation: "Cyclopaedia",
      firstPage: 105,
      lastPage: 105,
      opensWith: "ARMADA",
      headings: [
        { page: 105, opens: "ARMADA, Spanish", title: "Armada" },
        { page: 105, opens: "AYACUCHO", title: "Ayacucho" },
      ],
      // Its articles set no paragraphs in: only a headword opens one.
      paragraphs: [
        { page: 105, opens: "ARMADA" },
        { page: 105, opens: "AYACUCHO" },
      ],
    });

    expect(
      units.map((unit) => [unit.title, unit.paragraphs.join(" / ")]),
    ).toEqual([
      [
        "Armada",
        "ARMADA, Spanish, the great naval armament sent by King Philip II. of Spain, in 1588. The fleet consisted of 130 vessels.",
      ],
      [
        "Ayacucho",
        "AYACUCHO, a department of Peru, where the Spaniards were defeated in 1824.",
      ],
    ]);
  });
});

describe("parseArchiveOcrWork, signs the Fraktur model misreads", () => {
  it("reads a plus, an equals sign and a pound after a figure as the print sets them", async () => {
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

    expect(units.at(-1)?.paragraphs.at(-2)).toBe(
      "Das Kapital 80 c + 20 v gibt 110 = 100 + 10 £, Hope & Co., Ab6& 4; 130 £ (10), 300 £; von 1820 „Principles“ 1696“ seit.",
    );
  });
});

describe("parseArchiveOcrWork, a table read anew from the scan", () => {
  it("reads its rows as text, not a title however large the OCR read them, and the text below them as text, not notes", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-wrapped-sections.html"),
        "utf8",
      ),
      {
        item: "p1theorienberden02marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien II.1",
        firstPage: 13,
        lastPage: 13,
        spacedNotes: true,
        corrections: [
          {
            page: 13,
            from: "Klasse Kapital Tonnen Rente 5 100 60 2 70 0",
            to: "Klasse | Kapital | Tonnen\nI | 100 | 60\nII | 100 | 65",
          },
        ],
        paragraphs: [
          { page: 13, opens: "Ricardo geht" },
          { page: 13, opens: "Klasse |" },
          { page: 13, opens: "I |" },
          { page: 13, opens: "II |" },
        ],
      },
    );

    expect(units.map((unit) => unit.title)).toEqual(["Theorien II.1, 13"]);
    expect(units[0]?.paragraphs.slice(4)).toEqual([
      // Its rows one markdown table, the row without figures its head.
      "| Klasse | Kapital | Tonnen |\n| --- | --- | --- |\n| I | 100 | 60 |\n| II | 100 | 65 |",
      "Würde diese Tabelle nun umgekehrt dargestellt nach Ricardos absteigender Linie, also von III begonnen und zugleich angenommen, daß der zuerst bebaute fruchtbarere Boden keine Rente zahlt.",
    ]);
  });
});

describe("parseArchiveOcrWork, a page of a table alone", () => {
  it("reads the page, its rows read anew from the scan, as no picture, and a line the manifest names as opening a paragraph as no heading", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-wrapped-sections.html"),
        "utf8",
      ),
      {
        item: "p1theorienberden02marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien II.1",
        firstPage: 14,
        lastPage: 14,
        spacedNotes: true,
        corrections: [
          {
            page: 14,
            from: "III 100 81½j 13023 130½23 175⁵ 15/½5 0",
            to: "III | 100 | 81",
          },
          {
            page: 14,
            from: "B. Zweite Klasse II tritt ein. Entstehung der Rente.",
            to: "B. Zweite Klasse II tritt ein. Entstehung der Rente auf Boden III.",
          },
          {
            page: 14,
            from: "II 100 67½/63 1237½¹ 123, 1½s 14½3 0",
            to: "II | 100 | 67",
          },
          {
            page: 14,
            from: "Totals 200 1II%% 2 266¹ù-",
            to: "Total | 200 | 148",
          },
        ],
        paragraphs: [
          { page: 14, opens: "Gang der Rente" },
          { page: 14, opens: "III |" },
          { page: 14, opens: "B. Zweite" },
          { page: 14, opens: "II |" },
          { page: 14, opens: "Total |" },
        ],
      },
    );

    expect(units.flatMap((unit) => unit.paragraphs)).toEqual([
      "Gang der Rente",
      // A table without a head of its own has an empty one; a lettered caption
      // between its rows is one of them.
      "|  |  |  |\n| --- | --- | --- |\n| III | 100 | 81 |\n| B. Zweite Klasse II tritt ein. Entstehung der Rente auf Boden III. |  |  |\n| II | 100 | 67 |\n| Total | 200 | 148 |",
    ]);
  });
});

describe("parseArchiveOcrWork on a page whose note the manifest names", () => {
  it("reads the notes from the line it names, set as the text is, and opens no other note there", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      spacedNotes: true,
      notes: [{ page: 5, opens: "Die Ich-" }],
    });

    // No other line on that page opens a note, however set in.
    expect(units[0]?.paragraphs.slice(-2)).toEqual([
      "¹) Vgl. Zur Psychoanalyse der Kriegsneurosen. Mit Beiträgen von Ferenczi, Abraham, Simmel und E. Jones, 1919.",
      "Die Ich-Analyse beginnt hier. Ein Satz unten auf der Seite läuft weiter, und am Rand rutscht ein Wort nach unten.",
    ]);
  });
});

describe("parseArchiveOcrWork, a note read by eye", () => {
  it("keeps a note a correction read from the scan, however few its words: l. c.", () => {
    const line = (y: number, size: number, text: string): string =>
      `<span class='ocr_line' title='bbox 100 ${y} 2000 ${y + size}; x_size ${size}'>${text}</span>`;
    const hocr = `<html><body><div class='ocr_page' id='page_0' title='bbox 0 0 2100 3300'><span class='ocr_pageno'>278</span>
 <p class='ocr_par'>${line(100, 60, "Eine ähnliche Bevorzugung des Zentrums wäre vielleicht für den")}
 ${line(170, 60, "Trismus geltend zu machen, der, wegen der vermuthlichen Innervation")}
 ${line(240, 60, "der Kaumuskeln von beiden Hemisphären, keinen Hinweis geben kann.")}</p>
 <p class='ocr_par'>${line(2900, 40, "%) Vergl. zu diesem Absatze Nothnagel’s Topische Diagnostik.")}
 <span class='ocr_line' title='bbox 160 2960 400 3000; x_size 40'>I0O</span>
 ${line(3020, 40, "ı2) Vergl. Wernicke II, p. 60 u. A.")}</p>
</div></body></html>`;
    const units = parseArchiveOcrWork(hocr, {
      item: "wmw-1884-hirnblutung",
      title: "Ein Fall von Hirnblutung",
      citation: "WMW 1884",
      firstPage: 278,
      lastPage: 278,
      corrections: [
        {
          page: 278,
          from: "%) Vergl. zu diesem Absatze Nothnagel’s Topische Diagnostik.",
          to: "⁹) Vergl. zu diesem Absatze Nothnagel’s Topische Diagnostik.",
        },
        { page: 278, from: "I0O", to: "¹⁰) l. c." },
        {
          page: 278,
          from: "12) Vergl. Wernicke II, p. 60 u. A.",
          to: "¹¹) Vergl. Wernicke II, p. 60 u. A.",
        },
      ],
      notes: [
        { page: 278, opens: "⁹) Vergl." },
        { page: 278, opens: "¹⁰) l. c." },
        { page: 278, opens: "¹¹) Vergl." },
      ],
    });

    expect(units.flatMap((unit) => unit.paragraphs).slice(-3)).toEqual([
      "⁹) Vergl. zu diesem Absatze Nothnagel’s Topische Diagnostik.",
      "¹⁰) l. c.",
      "¹¹) Vergl. Wernicke II, p. 60 u. A.",
    ]);
  });
});

describe("parseArchiveOcrWork, bars the OCR read", () => {
  it("reads a bar as the letter or figure it stands for, else as a speck, and keeps a table's", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-wrapped-sections.html"),
        "utf8",
      ),
      {
        item: "p1theorienberden02marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien II.1",
        firstPage: 15,
        lastPage: 15,
        spacedNotes: true,
        corrections: [
          {
            page: 15,
            from: "niemand weiß, wohin er ging.",
            to: "niemand weiß, wohin er ging.\nJahr | Ort | Dauer\nund damit ist es aus.",
          },
        ],
        paragraphs: [{ page: 15, opens: "Wie Frazer" }],
      },
    );

    expect(units[0]?.paragraphs).toEqual([
      "Wie Frazer, l. c., p. 106, schreibt, kam er 1847 aus der Herzegowina zurück und blieb dort bis 1905, wie er sagt. Seither ist er nicht wiedergekommen, so heißt es, und niemand weiß, wohin er ging.",
      "| Jahr | Ort | Dauer |\n| --- | --- | --- |",
      // No line runs on a table's row.
      "und damit ist es aus.",
    ]);
  });
});

describe("parseArchiveOcrWork, the page edge's shadow", () => {
  it("drops a glyph the OCR read at the scan's edge, and keeps a word there", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-wrapped-sections.html"),
        "utf8",
      ),
      {
        item: "p1theorienberden02marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien II.1",
        firstPage: 16,
        lastPage: 16,
        spacedNotes: true,
      },
    );

    expect(units[0]?.paragraphs).toEqual([
      "Wenn dann die wirklichen Arbeiter daran Theil zu nehmen versuchten, um gegen diese Demonstrationen in ihre eignen Hände zu protestiren, verbot man ihnen den Eintritt.",
    ]);
  });
});

describe("parseArchiveOcrWork, a table of two columns", () => {
  it("writes rows of two cells, however long, as a markdown table", async () => {
    const left =
      "Entscheidung, ob Einer ein Böser sei: Les assises du crime, Assisen für das Verbrechen. Das öffentliche Ministerium signalisirt die Verbrechen des Angeklagten.";
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-wrapped-sections.html"),
        "utf8",
      ),
      {
        item: "p1theorienberden02marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien II.1",
        firstPage: 15,
        lastPage: 15,
        spacedNotes: true,
        corrections: [
          {
            page: 15,
            from: "niemand weiß, wohin er ging.",
            to: `niemand weiß, wohin er ging.\nBestehende Justiz. | Kritisch ergänzende Justiz.\n${left} | Entscheidung, ob Einer ein Guter sei.`,
          },
        ],
        paragraphs: [{ page: 15, opens: "Wie Frazer" }],
      },
    );

    expect(units[0]?.paragraphs.at(-1)).toBe(
      `| Bestehende Justiz. | Kritisch ergänzende Justiz. |\n| --- | --- |\n| ${left} | Entscheidung, ob Einer ein Guter sei. |`,
    );
  });
});

describe("parseArchiveOcrWork, the printer's signature", () => {
  it("drops a line that closes several pages alike, its sheet number aside", async () => {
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
        lastPage: 11,
        spacedNotes: true,
      },
    );
    const text = units.flatMap((unit) => unit.paragraphs);

    expect(text.some((paragraph) => paragraph.includes("Marx, Theorien"))).toBe(
      false,
    );
    expect(
      text.some((paragraph) =>
        paragraph.includes("Ricardo ist hier keineswegs"),
      ),
    ).toBe(true);
  });
});

describe("parseArchiveOcrWork, a signature the OCR misread", () => {
  it("drops it short as it is, its numeral in small letters or a speck after", async () => {
    const hocr = await readFile(
      join(import.meta.dir, "fixtures", "archive-ocr-wrapped-sections.html"),
      "utf8",
    );
    const signed = [
      "Freud, Vol. VII.",
      "Freud, Vol. vIl. er",
      "Freud, Vol. VII. 3:",
    ];
    let at = 0;
    const alike = hocr.replace(
      /(<span class='ocr_line'[^>]*>)(niemand weiß, wohin er ging\.|Totals 200[^<]*|Boden keine Rente zahlt\.)(<\/span>)/gu,
      (_, open: string, text: string, close: string) =>
        `${open}${text}${close}\n  <span class='ocr_line' title='bbox 400 5300 1400 5400; x_size 90'>${signed[at++]}</span>`,
    );
    const units = parseArchiveOcrWork(alike, {
      item: "p1theorienberden02marxuoft",
      title: "Theorien über den Mehrwert",
      citation: "Theorien II.1",
      firstPage: 13,
      lastPage: 15,
      spacedNotes: true,
    });
    const text = units.flatMap((unit) => unit.paragraphs).join(" ");

    expect(text).not.toContain("Freud, Vol");
  });
});

describe("parseArchiveOcrWork, a page's last line that is no signature", () => {
  it("keeps a line of text, though other pages close alike, unless it names the book and counts the sheet", async () => {
    const hocr = await readFile(
      join(import.meta.dir, "fixtures", "archive-ocr-wrapped-sections.html"),
      "utf8",
    );
    // Pages 13, 14 and 15 close with the same words, as text may.
    const alike = hocr.replace(
      /(<span class='ocr_line'[^>]*>)(niemand weiß, wohin er ging\.|Totals 200[^<]*|Boden keine Rente zahlt\.)(<\/span>)/gu,
      "$1$2$3\n  <span class='ocr_line' title='bbox 400 4900 3050 5030; x_size 104'>Psychoanalyse, die einerseits physiologische Denkweise</span>",
    );
    const units = parseArchiveOcrWork(alike, {
      item: "p1theorienberden02marxuoft",
      title: "Theorien über den Mehrwert",
      citation: "Theorien II.1",
      firstPage: 13,
      lastPage: 15,
      spacedNotes: true,
    });
    const text = units.flatMap((unit) => unit.paragraphs).join(" ");

    expect(text.split("physiologische Denkweise").length - 1).toBe(3);
  });
});

describe("parseArchiveOcrWork, a compound's first part set apart", () => {
  it("keeps its hyphen where the next line opens with und, oder or bis", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-wrapped-sections.html"),
        "utf8",
      ),
      {
        item: "p1theorienberden02marxuoft",
        title: "Theorien über den Mehrwert",
        citation: "Theorien II.1",
        firstPage: 15,
        lastPage: 15,
        spacedNotes: true,
        corrections: [
          {
            page: 15,
            from: "niemand weiß, wohin er ging.",
            to: "niemand weiß, wohin er ging, ob ins Kredit-\nund Bankwesen, drei-\nbis vierfach ver-\nschuldet.",
          },
        ],
        paragraphs: [{ page: 15, opens: "Wie Frazer" }],
      },
    );

    expect(units[0]?.paragraphs.at(-1)).toEndWith(
      "wohin er ging, ob ins Kredit- und Bankwesen, drei- bis vierfach verschuldet.",
    );
  });
});
