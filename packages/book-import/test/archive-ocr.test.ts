import { describe, expect, it } from "bun:test";
import { pageText, parseArchiveOcrWork } from "../src/adapters/archive-ocr";
import { fixture, work } from "./archive-ocr-fixture";

describe("parseArchiveOcrWork", () => {
  it("splits a work at its chapter numerals, each cited by volume and page", async () => {
    const units = parseArchiveOcrWork(await fixture(), work);

    expect(units.map((unit) => [unit.title, unit.section, unit.page])).toEqual([
      ["I", "GW XIII, 3", "GW XIII, 3"],
      ["II", "GW XIII, 9", "GW XIII, 9"],
    ]);
    expect(units[0]?.source).toBe(
      "https://archive.org/details/freud-1940-gw-13/page/n12",
    );
  });

  it("reads paragraphs by their indent, across pages, joining broken words", async () => {
    const [first] = parseArchiveOcrWork(await fixture(), work);

    expect(first?.paragraphs.slice(0, 3)).toEqual([
      "In der psychoanalytischen Theorie nehmen wir unbedenklich an, daß der Ablauf der seelischen Vorgänge automatisch durch das Lustprinzip reguliert wird. Wir führen den ökonomischen Gesichtspunkt in unsere Arbeit ein.",
      "Es hat dabei für uns kein Interesse, zu untersuchen, inwieweit wir uns mit der Aufstellung des Lustprinzips einem bestimmten, historisch festgelegten System angenähert haben.¹) Wir gelangen zu solchen Annahmen bei dem Bemühen, von den Tatsachen einerseits Beschreibung und Rechenschaft zu geben.",
      "Die Ich-Analyse beginnt hier.",
    ]);
    // Low on a curved page: a dipping measured size is still body text, and a
    // word pushed below its line still belongs to it.
    expect(first?.paragraphs[3]).toBe(
      "Ein Satz unten auf der Seite läuft weiter, und am Rand rutscht ein Wort nach unten.",
    );
  });

  it("keeps the author's footnotes as notes after the chapter", async () => {
    const [first] = parseArchiveOcrWork(await fixture(), work);

    expect(first?.paragraphs.at(-1)).toBe(
      "¹) Vgl. Zur Psychoanalyse der Kriegsneurosen. Mit Beiträgen von Ferenczi, Abraham, Simmel und E. Jones, 1919.",
    );
  });

  it.each(["² l. c.", "² A. a. O.", "²) l. c."])(
    "keeps a note that only refers back, its mark set in superscript: %s",
    async (note) => {
      const hocr = (await fixture()).replace(
        ">Ferenczi, Abraham, Simmel und E. Jones, 1919.</span>",
        `>Ferenczi, Abraham, Simmel und E. Jones, 1919.</span>\n  <span class='ocr_line' title='bbox 182 4010 700 4070; x_size 60'>${note}</span>`,
      );
      const paragraphs = parseArchiveOcrWork(hocr, {
        ...work,
        notes: [
          { page: 4, opens: "ı) Vgl." },
          { page: 4, opens: note },
        ],
      }).flatMap((unit) => unit.paragraphs);

      expect(paragraphs).toContain(note);
    },
  );

  it("runs a page opening in lower case on the sentence left open above a note read as text", async () => {
    const hocr = (await fixture())
      .replace(
        ">.seits Beschreibung und Rechenschaft zu geben.</span>",
        ">.seits Beschreibung und Rechenschaft zu</span>\n  <span class='ocr_line' title='bbox 180 810 2400 890; x_size 78'>1 Eine Anmerkung. K.</span>",
      )
      .replace(
        /<span class='ocr_line' title='bbox 92 3740[\s\S]*?Jones, 1919\.<\/span>/u,
        "",
      )
      .replace(
        "<span class='ocr_line' title='bbox 220 480 2500 560; x_size 79'>Die Ich-</span>",
        "<span class='ocr_line' title='bbox 130 480 2500 560; x_size 79'>geben, wie man sieht.</span>",
      );
    const paragraphs = parseArchiveOcrWork(hocr, work).flatMap(
      (unit) => unit.paragraphs,
    );

    expect(paragraphs.join("\n")).toContain(
      "Rechenschaft zu geben, wie man sieht.",
    );
    expect(paragraphs).toContain("1 Eine Anmerkung. K.");
  });

  it.each([
    "Freud, XI. ß",
    "Freud, X1. y",
    "Freud, XVI. B",
    "Freud, XI ’",
    "Freud, x1. 22",
    "Freud, XIIE, ri",
    "Freud, X]1t. 14",
    "G Freud XVII",
    "H Freud XVIl",
    "D Freud XVU",
  ])(
    "leaves out Freud's signature whose sheet number the OCR misread: %s",
    async (signature) => {
      const hocr = (await fixture()).replace(
        ">.seits Beschreibung und Rechenschaft zu geben.</span>",
        `>.seits Beschreibung und Rechenschaft zu geben.</span>\n  <span class='ocr_line' title='bbox 180 4250 1400 4300; x_size 50'>${signature}</span>`,
      );
      const paragraphs = parseArchiveOcrWork(hocr, work).flatMap(
        (unit) => unit.paragraphs,
      );

      expect(paragraphs.join("\n")).not.toMatch(/Freud,? ?[XxIVl]/);
    },
  );

  it.each(["Marx-Engels' Schriften. II. 2", "Marx-Engels' Schriften. IJ."])(
    "leaves out a signature that names its book after hyphened authors: %s",
    async (signature) => {
      const hocr = (await fixture()).replace(
        ">.seits Beschreibung und Rechenschaft zu geben.</span>",
        `>.seits Beschreibung und Rechenschaft zu geben.</span>\n  <span class='ocr_line' title='bbox 180 4250 1400 4300; x_size 50'>${signature}</span>`,
      );
      const paragraphs = parseArchiveOcrWork(hocr, work).flatMap(
        (unit) => unit.paragraphs,
      );

      expect(paragraphs.join("\n")).not.toContain("Schriften");
    },
  );

  it("reads a capital umlaut the OCR doubled with its small letter as the capital", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, 1919. üÜber das Ich; äÄra.",
    );

    expect(pageText(hocr, 4)).toContain("Jones, 1919. Über das Ich; Ära.");
  });

  it("reads an apostrophe the OCR doubled, straight and curved, as one, and leaves a prime's two strokes", async () => {
    const hocr = (await fixture()).replace(
      "Jones, 1919.",
      "Jones, 1919. qu'’il England’'s B''",
    );

    expect(pageText(hocr, 4)).toContain("Jones, 1919. qu’il England’s B''");
  });

  it.each(["RL Ba ln a EEE", "Sb an rl a a kn a SEE", "Eee EEE EEE EEE"])(
    "leaves out a rule the OCR read as letters, without a word among them: %s",
    async (scraps) => {
      const hocr = (await fixture()).replace(
        ">.seits Beschreibung und Rechenschaft zu geben.</span>",
        `>.seits Beschreibung und Rechenschaft zu geben.</span>\n  <span class='ocr_line' title='bbox 92 3650 1200 3700; x_size 40'>${scraps}</span>`,
      );
      const read = parseArchiveOcrWork(hocr, work)
        .flatMap((unit) => unit.paragraphs)
        .join("\n");

      expect(read).not.toContain(scraps.split(" ")[0]);
      expect(read).toContain("Rechenschaft zu geben.");
    },
  );

  it("keeps a short abbreviation in capitals standing alone, set in from the margin", async () => {
    const hocr = (await fixture()).replace(
      ">.seits Beschreibung und Rechenschaft zu geben.</span>",
      ">.seits Beschreibung und Rechenschaft zu geben.</span>\n  <span class='ocr_line' title='bbox 600 810 800 890; x_size 78'>USW.</span>",
    );
    const read = parseArchiveOcrWork(hocr, work)
      .flatMap((unit) => unit.paragraphs)
      .join("\n");

    expect(read).toContain("USW.");
  });

  it("keeps a citation set alone at the right, though it holds no word", async () => {
    const hocr = (await fixture()).replace(
      ">.seits Beschreibung und Rechenschaft zu geben.</span>",
      ">.seits Beschreibung und Rechenschaft zu geben.</span>\n  <span class='ocr_line' title='bbox 1800 810 2400 890; x_size 78'>(I. c. S. 114, 115.)</span>",
    );
    const paragraphs = parseArchiveOcrWork(hocr, work).flatMap(
      (unit) => unit.paragraphs,
    );

    expect(paragraphs.join("\n")).toContain("(l. c. S. 114, 115.)");
  });

  it("leaves out a running head the scan set a little low, by its page's number", async () => {
    const hocr = (await fixture()).replace(
      "bbox 1500 300 2450 370; x_size 61'>Jenseits des Lustprinzips 5",
      "bbox 1500 452 2450 475; x_size 61'>Jenseits des Lustprinzips 5",
    );
    const paragraphs = parseArchiveOcrWork(hocr, work).flatMap(
      (unit) => unit.paragraphs,
    );

    expect(paragraphs.join("\n")).not.toContain("Lustprinzips 5");
    expect(paragraphs.join("\n")).toContain("Die Ich-Analyse beginnt");
  });

  it("runs a noun opening the page on the sentence left open above a note signed after a quotation", async () => {
    const hocr = (await fixture())
      .replace(
        ">.seits Beschreibung und Rechenschaft zu geben.</span>",
        ">.seits Beschreibung und Rechenschaft zu</span>\n  <span class='ocr_line' title='bbox 180 810 2400 890; x_size 78'>Im Manuskript steht „Gabe“. K.</span>",
      )
      .replace(
        /<span class='ocr_line' title='bbox 92 3740[\s\S]*?Jones, 1919\.<\/span>/u,
        "",
      )
      .replace(
        "<span class='ocr_line' title='bbox 220 480 2500 560; x_size 79'>Die Ich-</span>",
        "<span class='ocr_line' title='bbox 130 480 2500 560; x_size 79'>Rede stehen, wie man sieht.</span>",
      );
    const paragraphs = parseArchiveOcrWork(hocr, work).flatMap(
      (unit) => unit.paragraphs,
    );

    expect(paragraphs.join("\n")).toContain(
      "Rechenschaft zu Rede stehen, wie man sieht.",
    );
    expect(paragraphs).toContain("Im Manuskript steht „Gabe“. K.");
  });

  it("reads a line the manifest names as running on the note before as that note's", async () => {
    const [first] = parseArchiveOcrWork(await fixture(), {
      ...work,
      notes: [{ page: 5, opens: "läuft weiter", runsOn: true }],
    });

    expect(first?.paragraphs.at(-1)).toContain("E. Jones, 1919. läuft weiter");
  });

  it("runs a note on only from the page before, not from a note pages back", async () => {
    const hocr = (await fixture())
      .replace(
        "<span class='ocr_line' title='bbox 86 1920 2400 2000; x_size 78'>wir uns mit der Aufstellung des Lustprinzips einem bestimmten,</span>",
        "<span class='ocr_line' title='bbox 86 1920 2400 2000; x_size 78'>wir uns mit der Aufstellung des Lustprinzips einem bestimmten,</span>\n  <span class='ocr_line' title='bbox 90 3700 700 3712; x_size 10'>————————</span>\n  <span class='ocr_line' title='bbox 182 3760 1200 3810; x_size 50'>¹) Erste Anmerkung.</span>",
      )
      .replace(
        "<span class='ocr_line' title='bbox 182 3870 2400 3930; x_size 60'>ı) Vgl. Zur Psychoanalyse der Kriegsneurosen. Mit Beiträgen von</span>",
        "",
      )
      .replace(
        "<span class='ocr_line' title='bbox 90 3940 2400 4000; x_size 59'>Ferenczi, Abraham, Simmel und E. Jones, 1919.</span>",
        "",
      )
      .replace(
        "<span class='ocr_line' title='bbox 130 3830 2500 3910; x_size 79'>nach unten.</span>",
        "<span class='ocr_line' title='bbox 130 3830 2500 3910; x_size 79'>nach unten.</span>\n  <span class='ocr_line' title='bbox 90 4000 700 4012; x_size 10'>————————</span>\n  <span class='ocr_line' title='bbox 182 4060 1400 4110; x_size 50'>fortgesetzt von einer anderen Seite.</span>",
      );
    const [first] = parseArchiveOcrWork(hocr, work);

    expect(first?.paragraphs).toContain("¹) Erste Anmerkung.");
    expect(first?.paragraphs).toContain("fortgesetzt von einer anderen Seite.");
  });

  it("drops running heads, rules and printer's signatures, and pages outside the work", async () => {
    const units = parseArchiveOcrWork(await fixture(), work);
    const text = units.flatMap((unit) => unit.paragraphs).join("\n");

    expect(units[1]?.paragraphs).toEqual([
      "Nach schweren mechanischen Erschütterungen ist ein Zustand beschrieben worden.",
      "Ein volles Verständnis ist bisher nicht erzielt worden.",
    ]);
    expect(text).not.toContain("Jenseits des Lustprinzips");
    expect(text).not.toContain("Freud, XIII");
    expect(text).not.toContain("anderes Werk");
    expect(text).not.toContain("JENSEITS");
    expect(text).not.toContain("NRLNEE");
  });
});

describe("parseArchiveOcrWork on notes left out", () => {
  it("leaves out the notes the manifest names by page and opening, such as an editor's", async () => {
    const [first] = parseArchiveOcrWork(await fixture(), {
      ...work,
      skipNotes: [{ page: 4, opens: "¹) Vgl. Zur Psychoanalyse" }],
    });

    expect(first?.paragraphs.join("\n")).not.toContain("Kriegsneurosen");
  });

  it("stops on a note left out that names no note", async () => {
    const hocr = await fixture();
    expect(() =>
      parseArchiveOcrWork(hocr, {
        ...work,
        skipNotes: [{ page: 3, opens: "¹) Vgl. Zur Psychoanalyse" }],
      }),
    ).toThrow('No note "¹) Vgl. Zur Psychoanalyse" on page 3 to leave out');
  });
});

describe("parseArchiveOcrWork on a work that opens mid-page", () => {
  it("reads its first page from the line it opens with, after another's end", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      opensWith: "Es hat dabei für uns",
    });
    const text = units.flatMap((unit) => unit.paragraphs).join("\n");

    expect(units[0]?.paragraphs[0]).toStartWith(
      "Es hat dabei für uns kein Interesse",
    );
    expect(text).not.toContain("In der psychoanalytischen Theorie");
  });

  it("corrects any line of its first page, the one it opens with too", async () => {
    const hocr = (await fixture()).replace(
      ">Es hat dabei für uns kein Interesse,",
      ">Es hat dahei für uns kein Interesse,",
    );
    const units = parseArchiveOcrWork(hocr, {
      ...work,
      opensWith: "Es hat dabei für uns",
      corrections: [
        {
          page: 3,
          from: "In der psychoanalytischen Theorie nehmen",
          to: "In der psychoanalytischen Theorie, nehmen",
        },
        { page: 3, from: "Es hat dahei für uns", to: "Es hat dabei für uns" },
      ],
    });
    const text = units.flatMap((unit) => unit.paragraphs).join("\n");

    expect(units[0]?.paragraphs[0]).toStartWith(
      "Es hat dabei für uns kein Interesse",
    );
    expect(text).not.toContain("psychoanalytischen Theorie");
  });

  it("opens with the line a correction leaves out, as a title the manifest gives", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      opensWith: "Es hat dabei für uns",
      corrections: [
        {
          page: 3,
          from: "Es hat dabei für uns kein Interesse, zu untersuchen, inwieweit",
          to: "",
        },
      ],
    });
    const text = units.flatMap((unit) => unit.paragraphs).join("\n");

    expect(text).not.toContain("psychoanalytischen Theorie");
    expect(text).not.toContain("kein Interesse");
  });

  it("stops on an opening line its first page does not hold", async () => {
    const hocr = await fixture();

    expect(() =>
      parseArchiveOcrWork(hocr, { ...work, opensWith: "Nicht da" }),
    ).toThrow('No line opening "Nicht da" on page 3');
  });
});

describe("parseArchiveOcrWork on notes set to another's text", () => {
  it("keeps the notes alone, each under the passage it is set to", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      notesOnly: true,
    });

    expect(units.map((unit) => [unit.title, unit.page])).toEqual([
      [
        "Es hat dabei für uns kein Interesse, zu untersuchen, inwieweit wir uns mit der Aufstellung des Lustprinzips einem bestimmten, historisch festgelegten System angenähert haben.",
        "GW XIII, 4",
      ],
    ]);
    expect(units[0]?.paragraphs).toEqual([
      "¹) Vgl. Zur Psychoanalyse der Kriegsneurosen. Mit Beiträgen von Ferenczi, Abraham, Simmel und E. Jones, 1919.",
    ]);
  });

  it("finds a note's passage in the section before, where a heading falls between", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      notesOnly: true,
      headings: [{ page: 4, opens: "zu solchen Annahmen", level: 1 }],
    });

    expect(units.map((unit) => unit.title)).toEqual([
      "Es hat dabei für uns kein Interesse, zu untersuchen, inwieweit wir uns mit der Aufstellung des Lustprinzips einem bestimmten, historisch festgelegten System angenähert haben.",
    ]);
  });

  it("finds no notes but those the manifest names, where it names them all", async () => {
    expect(
      parseArchiveOcrWork(await fixture(), {
        ...work,
        notesOnly: true,
        notesNamed: true,
      }),
    ).toEqual([]);
    expect(
      parseArchiveOcrWork(await fixture(), {
        ...work,
        notesOnly: true,
        notesNamed: true,
        notes: [{ page: 4, opens: "ı) Vgl. Zur" }],
      }),
    ).toHaveLength(1);
  });

  it("keeps only the notes signed as the manifest names", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      notesOnly: true,
      notesSigned: ["Anmerkung des Übersetzers."],
    });

    expect(units).toEqual([]);
  });
});

describe("parseArchiveOcrWork on a work that closes mid-page", () => {
  it("reads its last page up to the line it closes with, before another begins", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      closesWith: "Ein volles Verständnis",
    });
    const text = units.flatMap((unit) => unit.paragraphs).join("\n");

    expect(text).toContain("Ein volles Verständnis ist bisher");
    expect(text).not.toContain("nicht erzielt worden");
  });

  it("stops on a closing line its last page does not hold", async () => {
    const hocr = await fixture();

    expect(() =>
      parseArchiveOcrWork(hocr, { ...work, closesWith: "Nicht da" }),
    ).toThrow('No line opening "Nicht da" on page 10');
  });
});

describe("parseArchiveOcrWork on pages left out", () => {
  it("leaves out the pages the manifest names, such as an editors' note", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      skipPages: [4],
    });
    const text = units.flatMap((unit) => unit.paragraphs).join("\n");

    expect(text).not.toContain("historisch festgelegten");
    expect(text).not.toContain("Kriegsneurosen");
    expect(text).toContain("Die Ich-Analyse beginnt hier.");
  });
});

describe("parseArchiveOcrWork on a page whose paragraphs the manifest names", () => {
  it("opens a paragraph at the lines it names on that page, and at no other", async () => {
    const units = parseArchiveOcrWork(await fixture(), {
      ...work,
      paragraphs: [
        { page: 5, opens: "Ein Satz" },
        { page: 5, opens: "läuft weiter" },
      ],
    });

    expect(units[0]?.paragraphs.slice(1, 4)).toEqual([
      "Es hat dabei für uns kein Interesse, zu untersuchen, inwieweit wir uns mit der Aufstellung des Lustprinzips einem bestimmten, historisch festgelegten System angenähert haben.¹) Wir gelangen zu solchen Annahmen bei dem Bemühen, von den Tatsachen einerseits Beschreibung und Rechenschaft zu geben. Die Ich-Analyse beginnt hier.",
      "Ein Satz unten auf der Seite",
      "läuft weiter, und am Rand rutscht ein Wort nach unten.",
    ]);
  });
});

/** One page's paragraph of lines, read as a work. */
const paragraphOf = (lines: string[]): string => {
  const page = (leaf: number): string =>
    `<div class='ocr_page' id='page_${leaf}' title='bbox 0 0 3300 5300'><span class='ocr_pageno'>${leaf + 1}</span>
 <p class='ocr_par'>${lines
   .map(
     (text, index) =>
       `<span class='ocr_line' title='bbox ${index === 0 ? 400 : 300} ${1000 + index * 90} 3000 ${1080 + index * 90}; x_size 70'>${text}</span>`,
   )
   .join("\n")}</p>
</div>`;
  return parseArchiveOcrWork(`<html><body>${page(0)}</body></html>`, {
    item: "dash",
    title: "Dash",
    citation: "D",
    firstPage: 1,
    lastPage: 1,
  })
    .flatMap((unit) => unit.paragraphs)
    .join("\n");
};

describe("parseArchiveOcrWork, a dash at a line's end", () => {
  it("joins a dash set close to its word to the next line's word, where the work sets its dashes so", () => {
    expect(
      paragraphOf([
        "The operations—which had begun in May—were",
        "renewed in the autumn of that year, and were",
        "carried on with vigor—",
        "one by one the forts fell.",
      ]),
    ).toContain("carried on with vigor—one by one");
  });

  it("sets a dash apart from both words, where the work sets its dashes apart", () => {
    expect(
      paragraphOf([
        "Die Lage war schwierig — doch wir gingen weiter",
        "und kamen — trotz allem — bald an das Ziel",
        "unserer Reise, wie es geplant war—",
        "und blieben dort lange Zeit.",
      ]),
    ).toContain("wie es geplant war — und blieben");
  });
});

describe("parseArchiveOcrWork, a line at a body page's head opening with I", () => {
  it("keeps the line and the lines above it, no roman running head", () => {
    expect(
      paragraphOf([
        "of the patient, as we shall see in what follows.",
        "I wish to expound in a few words what the term",
        "has come to mean in Psycho-analysis alone.",
      ]),
    ).toBe(
      "of the patient, as we shall see in what follows. I wish to expound in a few words what the term has come to mean in Psycho-analysis alone.",
    );
  });

  it("reads the page's first line, its number misread as I, as its running head", () => {
    expect(
      paragraphOf([
        "der Starre nach Little. I",
        "der cerebralen Kinderlähmung angeführt haben (siehe unten).",
      ]),
    ).toBe("der cerebralen Kinderlähmung angeführt haben (siehe unten).");
  });
});

describe("parseArchiveOcrWork, straight quotes set apart from their words", () => {
  it("closes a paragraph's quotes on the words they quote", () => {
    expect(
      paragraphOf([
        "I wish to expound what the term &quot; unconscious &quot; has come",
        "to mean. The first stage is the &quot; negative &quot; ; we designate",
        "it by the name &quot; The Unconscious,&quot; for want of a better term.",
      ]),
    ).toBe(
      'I wish to expound what the term "unconscious" has come to mean. The first stage is the "negative" ; we designate it by the name "The Unconscious," for want of a better term.',
    );
  });

  it("leaves a paragraph whose quotes do not pair, a quotation running on from the one before", () => {
    // The lines as hOCR sets them, their quotes encoded.
    const lines = ["the word &quot; unconscious and", "what follows it."];
    expect(paragraphOf(lines)).toBe(
      'the word " unconscious and what follows it.',
    );
  });

  it("leaves a paragraph whose quotes pair in number but not in place, one quotation ending and another opening", () => {
    expect(
      paragraphOf([
        "as developed in his dialogue.&quot; It impresses upon the",
        "Government that &quot; the Emperor would on no account",
      ]),
    ).toBe(
      'as developed in his dialogue." It impresses upon the Government that " the Emperor would on no account',
    );
  });
});

describe("parseArchiveOcrWork, a numeral that opens a paragraph", () => {
  it("keeps the numeral of a paragraph that fills the column, a list's in the text", () => {
    const lines = [
      "Citizens,—The General Council of the Association consider it their duty to",
      "communicate publicly to you evidence on the conduct, during the French",
      "Civil War, of Mr. Washburne, the American Ambassador.",
      "I. The following statement is made by Mr. Robert Reid, a Scotchman who",
      "has lived for seventeen years in Paris, and acted during the Civil War as a",
      "correspondent for the London Daily Telegraph and the New York Herald.",
    ];
    const page = `<div class='ocr_page' id='page_0' title='bbox 0 0 3300 5300'><span class='ocr_pageno'>1</span>
 <p class='ocr_par'>${lines
   .map(
     (text, index) =>
       `<span class='ocr_line' title='bbox ${index === 0 || index === 3 ? 400 : 300} ${1000 + index * 90} 3000 ${1080 + index * 90}; x_size 70'>${text}</span>`,
   )
   .join("\n")}</p>
</div>`;
    const units = parseArchiveOcrWork(`<html><body>${page}</body></html>`, {
      item: "numeral",
      title: "Numeral",
      citation: "N",
      firstPage: 1,
      lastPage: 1,
    });

    expect(units.flatMap((unit) => unit.paragraphs)).toEqual([
      "Citizens,—The General Council of the Association consider it their duty to communicate publicly to you evidence on the conduct, during the French Civil War, of Mr. Washburne, the American Ambassador.",
      "I. The following statement is made by Mr. Robert Reid, a Scotchman who has lived for seventeen years in Paris, and acted during the Civil War as a correspondent for the London Daily Telegraph and the New York Herald.",
    ]);
  });
});
