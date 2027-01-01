import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArchiveOcrWork } from "../src/adapters/archive-ocr";
import { fixture, work } from "./archive-ocr-fixture";

describe("parseArchiveOcrWork on headings", () => {
  const lectures = {
    item: "freud-1940-gw-11",
    title: "Vorlesungen zur Einführung in die Psychoanalyse",
    citation: "GW XI",
    firstPage: 3,
    lastPage: 10,
  };

  async function headings(): Promise<string> {
    return readFile(
      join(import.meta.dir, "fixtures", "archive-ocr-headings.html"),
      "utf8",
    );
  }

  it("reads parts, chapters and subsections, cased as the text spells their words", async () => {
    const units = parseArchiveOcrWork(await headings(), lectures);

    expect(
      units.map((unit) => [unit.parents, unit.title, unit.section]),
    ).toEqual([
      [
        ["Erster Teil. Die Fehlleistungen", "I. Einleitung"],
        "I. Einleitung",
        "GW XI, 3",
      ],
      [
        ["Erster Teil. Die Fehlleistungen", "I. Einleitung"],
        "A. Das Rezente und das Indifferente im Traum",
        "GW XI, 4",
      ],
      [
        ["Erster Teil. Die Fehlleistungen"],
        "II. Die Traumzensur (Fortsetzung)",
        "GW XI, 6",
      ],
      [
        ["Zweiter Teil. Der Traum", "III. Der Traum"],
        "III. Der Traum",
        "GW XI, 9",
      ],
      [
        ["Zweiter Teil. Der Traum", "III. Der Traum"],
        "H. Die Träume",
        "GW XI, 10",
      ],
      [
        ["Zweiter Teil. Der Traum", "III. Der Traum"],
        "I. Die sekundäre Bearbeitung und ihre Folgen für den Traum",
        "GW XI, 10",
      ],
    ]);
  });

  it("keeps a title cased as the text spells it where the running heads repeat it in capitals", async () => {
    const hocr = (await headings())
      .replace("Die Traumzensur 6</span>", "DIE TRAUMZENSUR 6</span>")
      .replace(
        /<p class='ocr_par'><span class='ocr_line'[^>]*>\(Fortsetzung\)<\/span><\/p>/u,
        "",
      );

    expect(hocr).toContain("DIE TRAUMZENSUR 6");
    expect(hocr).not.toContain("(Fortsetzung)");
    expect(
      parseArchiveOcrWork(hocr, lectures).map((unit) => unit.title),
    ).toContain("II. Die Traumzensur");
  });

  it("leaves out a section the manifest names, such as a piece in another language", async () => {
    const units = parseArchiveOcrWork(await headings(), {
      ...lectures,
      skipHeadings: ["Die Traumzensur"],
    });
    const text = units.flatMap((unit) => unit.paragraphs).join("\n");

    expect(units.map((unit) => unit.title)).not.toContain(
      "II. Die Traumzensur (Fortsetzung)",
    );
    expect(text).not.toContain("entstellt ihn");
    expect(units.map((unit) => unit.title)).toContain("III. Der Traum");
  });

  it("numbers chapters on from where the manifest says the work begins", async () => {
    const units = parseArchiveOcrWork(await headings(), {
      ...lectures,
      firstChapter: 29,
    });

    expect(units.map((unit) => unit.title)).toContain(
      "XXX. Die Traumzensur (Fortsetzung)",
    );
  });

  it("drops the work's own title and a running head whose page number the OCR lost", async () => {
    const units = parseArchiveOcrWork(await headings(), lectures);
    const text = units.flatMap((unit) => unit.paragraphs).join("\n");

    expect(units[0]?.paragraphs[0]).toBe(
      "Meine Damen und Herren! Die Fehlleistungen sind ein Thema, über das wir sprechen werden.",
    );
    expect(units[1]?.paragraphs).toEqual([
      "Das Rezente und das Indifferente im Traum zeigen sich in jedem Fall. Das gilt auch für die Traumzensur, wie wir sehen werden, wenn wir den Traum weiter untersuchen.",
    ]);
    expect(text).not.toContain("VORLESUNGEN");
    expect(text).not.toContain("Nah");
  });

  it("reads an example's numeral in a subsection as no chapter, and a dotless i as an i", async () => {
    const units = parseArchiveOcrWork(await headings(), lectures);

    expect(units[3]?.paragraphs).toEqual([
      "Der Traum ist ein Thema für sich, und wir werden ihn nun untersuchen. Wir sehen, wie der Traum sich in jedem Fall zeigt.",
    ]);
    expect(units[4]?.paragraphs).toEqual([
      "Sie sehen nun, wie die Träume entstehen.",
      "„Ein schöner Traum“",
      "Ein neues Beispiel folgt hier, und es ist ein Traum.",
    ]);
  });

  it("leaves out a decorated page's picture and stray marks beside the text", async () => {
    const units = parseArchiveOcrWork(await headings(), lectures);
    const text = units.flatMap((unit) => unit.paragraphs).join("\n");

    expect(units[3]?.paragraphs[0]).toStartWith("Der Traum ist ein Thema");
    expect(text).not.toContain("Fear");
    expect(text).not.toContain("Br er");
  });
});

describe("parseArchiveOcrWork on an essay's sections", () => {
  it("reads sections by their numerals, however misread and wherever on the page", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-sections.html"),
        "utf8",
      ),
      {
        item: "freud-1946-gw-10",
        title: "Das Unbewußte",
        citation: "GW X",
        firstPage: 19,
        lastPage: 22,
      },
    );

    // The half-title, a picture's scraps and a stray note marker are no
    // headings; only the numbered sections are.
    expect(units.map((unit) => [unit.title, unit.section])).toEqual([
      ["GW X, 20", "GW X, 20"],
      ["I. Die Rechtfertigung des Unbewußten", "GW X, 20"],
      ["II. Unbewußte Gefühle", "GW X, 21"],
    ]);
    expect(units[1]?.paragraphs).toEqual([
      "Die Berechtigung, ein unbewußtes Seelisches anzunehmen, wird uns von vielen Seiten bestritten. Wir können darauf mit dem Hinweis antworten, daß die Annahme notwendig ist.",
    ]);
  });
});

describe("parseArchiveOcrWork, a title its running heads misread", () => {
  /** A page of text, its running head above it and its lines below. */
  const page = (leaf: number, head: string, lines: string[]): string =>
    `<div class='ocr_page' id='page_${String(leaf).padStart(6, "0")}' title='bbox 0 0 2400 3800'>
 <p class='ocr_par'><span class='ocr_line' title='bbox 400 200 2000 270; x_size 62'>${head}</span></p>
 <p class='ocr_par'>${lines
   .map(
     (text, line) =>
       `<span class='ocr_line' title='bbox ${line % 3 === 0 ? 330 : 245} ${500 + line * 100} 2150 ${580 + line * 100}; x_size 78'>${text}</span>`,
   )
   .join("\n")}</p>
</div>`;
  const text = [
    "Die Krankheit der Kinder hat man lange nicht gekannt, und",
    "die Aerzte haben die cerebralen Lähmungen der Kinder mit",
    "den Lähmungen der Erwachsenen verwechselt, bis man sie sah.",
    "Die eerebralen Formen der Lähmung sind bei Kindern häufig.",
    "Die Geschichte der Kinderlähmung ist lang, wie man sieht.",
  ];
  /** The chapter set in the text's type on its first page, its title as printed. */
  const opening = (title: string): string =>
    `<div class='ocr_page' id='page_000010' title='bbox 0 0 2400 3800'>
 <p class='ocr_par'><span class='ocr_line' title='bbox 500 400 1900 480; x_size 78'>${title}</span></p>
 <p class='ocr_par'>${text
   .map(
     (line, at) =>
       `<span class='ocr_line' title='bbox ${at % 3 === 0 ? 330 : 245} ${600 + at * 100} 2150 ${680 + at * 100}; x_size 78'>${line}</span>`,
   )
   .join("\n")}</p>
</div>`;
  const hocr = (
    title: string,
    head = "Geschichte der eerebralen Kinderlähmung.",
  ): string =>
    `<html><body>${opening(title)}${[11, 12, 13]
      .map((leaf) =>
        page(
          leaf,
          leaf % 2 === 0 ? `${leaf - 9} ${head}` : `${head} ${leaf - 9}`,
          text,
        ),
      )
      .join("")}</body></html>`;
  const work = {
    item: "halbseitige",
    title: "Klinische Studie",
    citation: "Halbseitige",
    firstPage: 1,
    lastPage: 4,
  };

  it("opens a chapter the manifest names on a line the OCR set stray marks around", () => {
    const units = parseArchiveOcrWork(
      hocr(
        "\\ Geschichte der cerebralen Kinderlähmung. _",
        "Geschichte der cerebralen Kinderlähmung.",
      ),
      {
        ...work,
        headings: [{ page: 1, opens: "Geschichte der cerebralen", level: 1 }],
      },
    );

    expect(units[0]?.title).toBe("Geschichte der cerebralen Kinderlähmung.");
  });

  it("titles a chapter by its heading as corrected, not by the heads that misread it", () => {
    const units = parseArchiveOcrWork(
      hocr("Geschichte der eerebralen Kinderlähmung."),
      {
        ...work,
        headings: [{ page: 1, opens: "Geschichte der cerebralen" }],
        corrections: [
          {
            page: 1,
            from: "Geschichte der eerebralen Kinderlähmung.",
            to: "Geschichte der cerebralen Kinderlähmung.",
          },
        ],
      },
    );

    expect(units.map((unit) => unit.title)).toEqual([
      "I. Geschichte der cerebralen Kinderlähmung.",
    ]);
  });

  it("takes the case of a heading set in capitals from its running head, though the OCR read a capital small", () => {
    const units = parseArchiveOcrWork(
      hocr(
        "GESCHICHTE DER CEREBRALEN KINDERLäHMUNG",
        "Geschichte der Cerebralen Kinderlähmung.",
      ),
      work,
    );

    expect(units.map((unit) => unit.title)).toEqual([
      "Geschichte der Cerebralen Kinderlähmung.",
    ]);
  });

  it("titles a chapter whose heading the OCR could not read by its running head, as corrected", () => {
    const units = parseArchiveOcrWork(
      hocr("GESCHICHTE DER GEREBRALFN KINDERLAHMUNG"),
      {
        ...work,
        corrections: [
          {
            page: 3,
            from: "3 Geschichte der eerebralen Kinderlähmung.",
            to: "3 Geschichte der cerebralen Kinderlähmung.",
          },
        ],
      },
    );

    expect(units.map((unit) => unit.title)).toEqual([
      "Geschichte der cerebralen Kinderlähmung.",
    ]);
  });
});

describe("parseArchiveOcrWork on a work's opening", () => {
  it("keeps an opening heading that is not the work's title", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-sections.html"),
        "utf8",
      ),
      {
        item: "freud-1952-gw-1",
        title: "Studien über Hysterie",
        citation: "GW I",
        firstPage: 20,
        lastPage: 22,
      },
    );

    expect(units[0]?.title).toBe("Das Unbewußte");
  });
});

describe("parseArchiveOcrWork on front matter", () => {
  it("cites pages before the first by their roman numbers, and starts a work there", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-front.html"),
        "utf8",
      ),
      {
        item: "freud-1942-gw-2-3",
        title: "Die Traumdeutung",
        citation: "GW II/III",
        firstPage: "V",
        lastPage: 3,
      },
    );

    expect(
      units.map((unit) => [unit.parents, unit.title, unit.section]),
    ).toEqual([
      [[], "Vorbemerkung", "GW II/III, V"],
      [[], "Vorwort zur zweiten Auflage", "GW II/III, VII"],
      [[], "I", "GW II/III, 1"],
    ]);
    expect(units[1]?.paragraphs).toEqual([
      "Daß es von diesem Buche zur zweiten Auflage kommen würde, verdanke ich nicht dem Interesse der Fachkreise.",
    ]);
  });

  it("opens a heading the manifest names on a roman page", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-front.html"),
        "utf8",
      ),
      {
        item: "freud-1942-gw-2-3",
        title: "Die Traumdeutung",
        citation: "GW II/III",
        firstPage: "V",
        lastPage: "VI",
        headings: [{ page: "VI", opens: "Der Traum ist das erste Glied" }],
      },
    );

    expect(units.map((unit) => unit.section)).toEqual([
      "GW II/III, V",
      "GW II/III, VI",
    ]);
  });

  it("titles a heading the manifest names by its level alone as the edition sets it", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-front.html"),
        "utf8",
      ),
      {
        item: "freud-1942-gw-2-3",
        title: "Die Traumdeutung",
        citation: "GW II/III",
        firstPage: "V",
        lastPage: "VI",
        headings: [
          {
            page: "VI",
            opens: "Der Traum ist das erste Glied",
            level: 1,
          },
        ],
      },
    );

    expect(units[1]?.title).toStartWith("Der Traum ist das erste Glied");
  });

  it("titles a section by the headword the manifest names, its line kept as text", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-front.html"),
        "utf8",
      ),
      {
        item: "freud-1942-gw-2-3",
        title: "Die Traumdeutung",
        citation: "GW II/III",
        firstPage: "V",
        lastPage: "VI",
        headings: [
          {
            page: "VI",
            opens: "Der Traum ist das erste Glied",
            title: "Der Traum",
          },
        ],
      },
    );

    expect(units[1]?.title).toBe("Der Traum");
    expect(units[1]?.paragraphs[0]).toStartWith(
      "Der Traum ist das erste Glied",
    );
  });

  it("ends a work within the front matter at a roman page", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-front.html"),
        "utf8",
      ),
      {
        item: "freud-1942-gw-2-3",
        title: "Die Traumdeutung",
        citation: "GW II/III",
        firstPage: "V",
        lastPage: "VI",
      },
    );

    expect(units.map((unit) => [unit.title, unit.section])).toEqual([
      ["Vorbemerkung", "GW II/III, V"],
    ]);
  });
});

describe("parseArchiveOcrWork on long chapters", () => {
  it("splits a chapter at paragraphs, each part cited from the page it starts on", async () => {
    const units = parseArchiveOcrWork(await fixture(), work, {
      entryBytes: 200,
    });

    expect(units.map((unit) => [unit.title, unit.section])).toEqual([
      ["I", "GW XIII, 3"],
      ["I", "GW XIII, 3"],
      ["I", "GW XIII, 5"],
      ["II", "GW XIII, 9"],
    ]);
    // A footnote goes with the part whose pages hold it.
    expect(units[1]?.paragraphs.at(-1)).toStartWith("¹) Vgl.");
    expect(units[2]?.paragraphs[0]).toBe("Die Ich-Analyse beginnt hier.");
  });
});

describe("parseArchiveOcrWork, titles in display type", () => {
  it("takes a title set larger than the text under its numeral, however wide", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-wide-titles.html"),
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

    expect(units.map((unit) => [unit.title, unit.section])).toEqual([
      ["I. Vom Februar bis Juni 1848.", "Klassenkämpfe, 20"],
      ["II. Vom Juni 1848 bis 13. Juni 1849.", "Klassenkämpfe, 22"],
    ]);
    expect(units[1]?.paragraphs).toEqual([
      "Der 25. Februar 1848 hatte Frankreich die Republik oktroyirt, der 25. Juni drang ihm die Revolution auf. Und Revolution bedeutete nach dem Juni: Umwälzung der bürgerlichen Gesellschaft.",
    ]);
  });
});

describe("parseArchiveOcrWork, a chapter's numeral and title on one line", () => {
  it("reads a centred line of numeral and title as the chapter's heading", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-numbered-titles.html"),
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

    expect(units.map((unit) => unit.title)).toEqual([
      "I. Die Schwefelbande.",
      "II. Die Bürstenheimer.",
    ]);
  });

  it("runs a title broken off at a hyphen on to the centred line below it", async () => {
    const hocr = (
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-numbered-titles.html"),
        "utf8",
      )
    )
      .replace(
        "<span class='ocr_line' title='bbox 620 250 1280 290; x_size 52'>II. Die Bürstenheimer.</span>",
        "<span class='ocr_line' title='bbox 560 250 1340 290; x_size 52'>II. Die Bürsten-</span>\n  <span class='ocr_line' title='bbox 830 300 1070 340; x_size 52'>heimer.</span>",
      )
      .replace("der 25. Juni drang", "der 25. Juni drang den Bürstenheimer");
    const units = parseArchiveOcrWork(hocr, {
      item: "10067670bsb",
      title: "Herr Vogt",
      citation: "Herr Vogt",
      firstPage: 20,
      lastPage: 23,
    });

    expect(units.map((unit) => unit.title)).toEqual([
      "I. Die Schwefelbande.",
      "II. Die Bürstenheimer.",
    ]);
    expect(units[1]?.paragraphs[0]).toStartWith("Der 25. Februar");
  });
});

describe("parseArchiveOcrWork, titles set in display type", () => {
  it("reads a centred line set larger than the text as a title, and the lines it runs on through", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-titles.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-2",
        title:
          "Kritische Randglossen zu dem Artikel: Der König von Preußen und die Sozialreform",
        citation: "Nachlass II",
        firstPage: 41,
        lastPage: 42,
      },
    );

    // The work's own title opens it, and is left out as the manifest gives it.
    expect(units.map((unit) => unit.title)).toEqual([
      "Nachlass II, 41",
      "Der Aufstand der Weber.",
    ]);
    expect(units[0]?.paragraphs[0]).toStartWith("Die Nr. 60 des Vorwärts");
    expect(units[1]?.paragraphs).toEqual([
      "Zunächst erinnere man sich an das Weberlied, an diese kühne Parole des Kampfes. Der Aufstand der Weber galt dem König von Preussen, nicht Ludwig XIV.",
    ]);
  });

  it("leaves out the printer's signature at the foot of a sheet, whatever volume it names", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-titles.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-2",
        title:
          "Kritische Randglossen zu dem Artikel: Der König von Preußen und die Sozialreform",
        citation: "Nachlass II",
        firstPage: 41,
        lastPage: 42,
      },
    );

    expect(units.flatMap((unit) => unit.paragraphs).join("\n")).not.toContain(
      "Lassalle",
    );
  });

  it("reads a title as wide as the text as a title where space sets it apart", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-titles.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-2",
        title:
          "Kritische Randglossen zu dem Artikel: Der König von Preußen und die Sozialreform",
        citation: "Nachlass II",
        firstPage: 41,
        lastPage: 43,
      },
    );

    expect(units.at(-1)?.title).toBe(
      "Der Kommunismus des Rheinischen Beobachters.",
    );
    expect(units.at(-1)?.paragraphs[0]).toStartWith("In Nr. 70 dieses Blattes");
  });

  it("reads a rule in the page's lower half as a section's end where the text after it is not set smaller", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-titles.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-2",
        title:
          "Kritische Randglossen zu dem Artikel: Der König von Preußen und die Sozialreform",
        citation: "Nachlass II",
        firstPage: 41,
        lastPage: 44,
      },
    );

    expect(units.at(-1)?.title).toBe(
      "I. Weltgang und Verklärung der kritischen Kritik, oder die kritische Kritik als Rudolf, Fürst von Gerolstein.",
    );
    expect(units.at(-1)?.paragraphs).toEqual([
      "Rudolf, Fürst von Gerolstein, büßt in seinem Weltgang ein doppeltes Vergehen, sein persönliches Vergehen und das der Kritik.",
    ]);
  });

  it("centres a title on the page's text column, which the scan may set off its middle, and runs it on through lines in title type", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-titles.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-2",
        title:
          "Kritische Randglossen zu dem Artikel: Der König von Preußen und die Sozialreform",
        citation: "Nachlass II",
        firstPage: 41,
        lastPage: 45,
      },
    );

    expect(units.at(-1)?.title).toBe(
      "II. Das kritische jüngste Gericht der Kritik und des Preussen, oder die Kritik als Herr Bruno.",
    );
  });

  it("reads a centred line of a number and a title as a numbered subsection", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-titles.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-2",
        title:
          "Kritische Randglossen zu dem Artikel: Der König von Preußen und die Sozialreform",
        citation: "Nachlass II",
        firstPage: 41,
        lastPage: 46,
      },
    );

    expect(
      units.slice(-2).map((unit) => [unit.parents.at(-1), unit.title]),
    ).toEqual([
      [
        "III. Die kritische Kritik als die Ruhe des Erkennens.",
        "1. Die Union ouvrière der Flora Tristan.",
      ],
      [
        "III. Die kritische Kritik als die Ruhe des Erkennens.",
        "2. Beraud über die Freudenmädchen.",
      ],
    ]);
    expect(units.at(-1)?.paragraphs).toEqual([
      "Herr Edgar, der nun einmal der sozialen Fragen sich erbarmt, und die Kritik des Preussen.",
    ]);
  });

  it("follows a title ending in a comma with its subtitle after a space", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-titles.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-2",
        title:
          "Kritische Randglossen zu dem Artikel: Der König von Preußen und die Sozialreform",
        citation: "Nachlass II",
        firstPage: 41,
        lastPage: 52,
      },
    );

    expect(units.at(-1)?.title).toBe(
      "VI. Rede über den Preussen, gehalten vor der Masse.",
    );
  });

  it("joins a title's lines with one full stop between them", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-titles.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-2",
        title:
          "Kritische Randglossen zu dem Artikel: Der König von Preußen und die Sozialreform",
        citation: "Nachlass II",
        firstPage: 41,
        lastPage: 47,
      },
    );

    expect(units.at(-1)?.title).toBe(
      "IV. Die absolute Kritik. Der Geist und die Masse.",
    );
  });

  it("reads a numbered line inside a lettered subsection as an example in the text", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-titles.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-2",
        title:
          "Kritische Randglossen zu dem Artikel: Der König von Preußen und die Sozialreform",
        citation: "Nachlass II",
        firstPage: 41,
        lastPage: 48,
      },
    );

    expect(units.at(-1)?.title).toBe("E. Die Kritik des Preussen");
    expect(units.at(-1)?.paragraphs).toContain("5. Ein Aufstand der Weber.");
  });

  it("reads a chapter named by its number and the word as a chapter", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-titles.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-2",
        title:
          "Kritische Randglossen zu dem Artikel: Der König von Preußen und die Sozialreform",
        citation: "Nachlass II",
        firstPage: 41,
        lastPage: 49,
      },
    );

    expect(units.at(-1)?.title).toBe("V. Die Masse und der Preusse.");
  });

  it("reads a title of two lines at a page's head as set apart, and a title in brackets", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-titles.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-1",
        title:
          "Kritische Randglossen zu dem Artikel: Der König von Preußen und die Sozialreform",
        citation: "Nachlass I",
        firstPage: 41,
        lastPage: 51,
      },
    );

    expect(units.slice(-2).map((unit) => unit.title)).toEqual([
      "Der leitende Artikel in der Zeitung des Preussen.",
      "[Ueber Kommunismus.]",
    ]);
    expect(units.at(-1)?.paragraphs[0]).toStartWith("Die Zeitung des Preussen");
  });

  it("leaves out a signature whose first name ends with a full stop where more names follow", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-titles.html"),
        "utf8",
      ),
      {
        item: "mehring-nachlass-1",
        title:
          "Kritische Randglossen zu dem Artikel: Der König von Preußen und die Sozialreform",
        citation: "Nachlass I",
        firstPage: 41,
        lastPage: 51,
      },
    );

    expect(units.at(-1)?.paragraphs.join(" ")).not.toContain("Lassalle");
  });
});

describe("parseArchiveOcrWork, parts and roman sections", () => {
  it("reads a part spelled Theil, and centred lines of a roman number and a title as its sections", async () => {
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
        lastPage: 73,
      },
    );

    expect(units.map((unit) => [unit.parents.at(-1), unit.title])).toEqual([
      [
        "Erster Theil. Differenz der demokritischen und epikureischen Naturphilosophie im Allgemeinen.",
        "I. Gegenstand der Abhandlung.",
      ],
      [
        "Erster Theil. Differenz der demokritischen und epikureischen Naturphilosophie im Allgemeinen.",
        "II. Urtheile über das Verhältniss der demokritischen und epikureischen Physik.",
      ],
    ]);
  });

  it("reads a numbered line as wide as the text as a section where space above sets it apart", async () => {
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
        lastPage: 74,
      },
    );

    expect(units.at(-1)?.title).toBe(
      "III. Schwierigkeiten hinsichtlich der Identität demokritischer und epikureischer Naturphilosophie.",
    );
  });

  it("reads the centred line after a chapter named in words as its title, though wider than a misread title", async () => {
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
        lastPage: 75,
      },
    );

    expect(units.at(-1)?.title).toBe(
      "I. Die Deklination des Atoms von der geraden Linie.",
    );
  });

  it("takes a line a correction sets as known words, though in another script", async () => {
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
        lastPage: 76,
        corrections: [
          {
            page: 76,
            from: "Hrouνοεt hεεαι und πτ%ιμια ποινεια.",
            to: "Ἄτομοι ἀρχαί und ἄτομα στοιχεῖα.",
          },
        ],
      },
    );

    expect(units.at(-1)?.title).toBe("II. Ἄτομοι ἀρχαί und ἄτομα στοιχεῖα.");
  });
});
