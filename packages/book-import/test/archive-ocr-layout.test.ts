import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  pageText,
  parseArchiveOcrWork,
  workPages,
  withVolumeReading,
} from "../src/adapters/archive-ocr";

describe("parseArchiveOcrWork, a title in display type across the column", () => {
  it("reads it apart from the text by the space its tall lines leave, less than a line's height", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-title.html"),
        "utf8",
      ),
      {
        item: "lohnarbeitundka00marxgoog",
        title: "Lohnarbeit und Kapital",
        citation: "Lohnarbeit",
        firstPage: 19,
        lastPage: 22,
      },
    );

    expect(units.map((unit) => unit.title)).toEqual([
      "Lohnarbeit, 19",
      "Wodurch wird der Preis einer Ware bestimmt?",
    ]);
    // A note set nearly as large as the text stands apart from the
    // paragraph running on across the page.
    expect(units.at(-1)?.paragraphs.join("\n")).toContain(
      "bestimmt wird, ist dreiseitig.",
    );
  });

  it("reads notes set in from the margin and short of the line as notes, not a heading", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-title.html"),
        "utf8",
      ),
      {
        item: "lohnarbeitundka00marxgoog",
        title: "Lohnarbeit und Kapital",
        citation: "Lohnarbeit",
        firstPage: 19,
        lastPage: 22,
      },
    );
    const paragraphs = units.at(-1)?.paragraphs ?? [];

    // The text runs on across the notes into the next page.
    expect(paragraphs.join("\n")).toContain(
      "Der Kapitalist kauft mit einem Teil seines vorhandenen Vermögens",
    );
    expect(paragraphs).toContain(
      "1) Marx schrieb: womit er 12 Stunden Arbeit kaufte. K.",
    );
    // A note whose digit the OCR lost still opens with its bracket.
    expect(paragraphs).toContain(") Marx schrieb: Für soviel Arbeit. K.");
  });

  it("reads a note set nearly as large as the text below a rule's space, and runs a broken word on past a note measured large", async () => {
    const units = parseArchiveOcrWork(
      await readFile(
        join(import.meta.dir, "fixtures", "archive-ocr-display-title.html"),
        "utf8",
      ),
      {
        item: "lohnarbeitundka00marxgoog",
        title: "Lohnarbeit und Kapital",
        citation: "Lohnarbeit",
        firstPage: 19,
        lastPage: 25,
      },
    );
    const paragraphs = units.flatMap((unit) => unit.paragraphs);
    const text = paragraphs.join("\n");

    expect(text).toContain(
      "Der Verkaufspreis der Ware teilt sich für den Kapitalisten in drei Teile",
    );
    expect(paragraphs).toContain(
      "1) Marx schrieb: der relative Arbeitslohn dagegen den Preis der unmittelbaren Arbeit im Verhältnis zum Preise der aufgehäuften Arbeit, den Wert der Kapitalisten und Arbeiter. K.",
    );
    // The next page ends the word the text broke; the note between ends a
    // sentence.
    expect(text).toContain("wirklich so unzertrennlich verbunden");
    expect(paragraphs).toContain("1) Marx schrieb: der Tauschwert. K.");
  });
});

describe("parseArchiveOcrWork, glosses in the margin", () => {
  const work = {
    item: "p1theorienberden02marxuoft",
    title: "Theorien über den Mehrwert",
    citation: "Theorien II.1",
    firstPage: 17,
    lastPage: 17,
    spacedNotes: true,
  };
  const paragraph =
    "Die Neigung, dem Sexualobjekt Schmerz zuzufügen und ihr Gegenstück, diese häufigste und bedeutsamste aller Perversionen, ist von v. Krafft-Ebing benannt worden.";

  it("leaves a gloss out of the text where the edition sets them", async () => {
    const hocr = await readFile(
      join(import.meta.dir, "fixtures", "archive-ocr-wrapped-sections.html"),
      "utf8",
    );
    const units = parseArchiveOcrWork(hocr, { ...work, marginalia: true });

    expect(units.flatMap((unit) => unit.paragraphs)).toEqual([paragraph]);
  });
});

describe("parseArchiveOcrWork, formulas restored from the scan", () => {
  it("keeps a page of equations a correction restored, though few of their tokens are words", async () => {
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
            to: "niemand weiß, wohin er ging.\n1. A. R. = I. W. — P. P. = y.\n2. D. R. = M. W. — I. W. = x.\n3. G. R. = A. R. + D. R. = y + x.\n4. M. W. — P. P. = y + x.\n5. M. W. = y + x + P. P.",
          },
        ],
        paragraphs: [
          { page: 15, opens: "Wie Frazer" },
          { page: 15, opens: "1. A. R." },
          { page: 15, opens: "2. D. R." },
          { page: 15, opens: "3. G. R." },
          { page: 15, opens: "4. M. W." },
          { page: 15, opens: "5. M. W." },
        ],
      },
    );

    expect(units[0]?.paragraphs.at(-1)).toBe("5. M. W. = y + x + P. P.");
  });
});

describe("parseArchiveOcrWork, pages alike", () => {
  const body = [
    "Abraham, Karl, Klinische Beiträge zur Psychoanalyse aus den Jahren",
    "Adler, Alfred, Über den nervösen Charakter, Grundzüge einer vergleichenden",
    "Individualpsychologie und Psychotherapie, Wiesbaden bei Bergmann",
    "Andreas-Salomé, Lou, Narzißmus als Doppelrichtung, Imago siebenter Jahrgang",
    "Bleuler, Eugen, Dementia praecox oder Gruppe der Schizophrenien, Leipzig",
    "Breuer, Josef, und Freud, Studien über Hysterie, Wien bei Deuticke",
    "Ferenczi, Sándor, Entwicklungsstufen des Wirklichkeitssinnes, Zeitschrift",
    "Jones, Ernest, Papers on Psycho-Analysis, London bei Baillière, Tindall",
    "Jung, Carl Gustav, Wandlungen und Symbole der Libido, Jahrbuch für",
    "Rank, Otto, Der Künstler, Ansätze zu einer Sexualpsychologie, Wien",
    "Reik, Theodor, Probleme der Religionspsychologie, erster Teil, Leipzig",
    "Sachs, Hanns, Gemeinsame Tagträume, Vortrag auf dem sechsten Kongreß",
    "Silberer, Herbert, Probleme der Mystik und ihrer Symbolik, Heller",
    "Stekel, Wilhelm, Nervöse Angstzustände und ihre Behandlung, Berlin",
    "Tausk, Viktor, Über die Entstehung des Beeinflussungsapparates",
    "Wittels, Fritz, Sigmund Freud, der Mann, die Lehre, die Schule",
    "Pfister, Oskar, Die psychanalytische Methode, Pädagogium, Klinkhardt",
    "Putnam, James, Addresses on Psychoanalysis, International Library",
  ];
  const page = (leaf: number, head: string): string =>
    `<div class='ocr_page' id='page_${String(leaf).padStart(6, "0")}' title='bbox 0 0 4000 6000'>
 <p class='ocr_par'><span class='ocr_line' title='bbox 1900 300 2100 400; x_size 85'>${head}</span></p>
 <p class='ocr_par'>${body.map((text, line) => `<span class='ocr_line' title='bbox ${line % 3 === 0 ? 560 : 451} ${800 + line * 120} 3550 ${900 + line * 120}; x_size 90'>${text}</span>`).join("\n")}</p>
</div>`;
  const paragraphs = (heads: [string, string]): string[] =>
    parseArchiveOcrWork(
      `<html><body>${page(0, heads[0])}${page(1, heads[1])}</body></html>`,
      {
        item: "register",
        title: "Verzeichnis",
        citation: "Register",
        firstPage: 466,
        lastPage: 467,
      },
    ).flatMap((unit) => unit.paragraphs);

  it("keeps pages alike in their words whose heads number them apart, as an index's are", () => {
    expect(paragraphs(["466", "467"])).toHaveLength(12);
  });
});

describe("a volume set in two columns", () => {
  /** A line of words, each placed where the OCR read it. */
  const line = (y: number, words: Array<[number, string]>): string => {
    const right = (words.at(-1)?.[0] ?? 0) + 300;
    return `<span class='ocr_line' title='bbox ${words[0]?.[0] ?? 0} ${y} ${right} ${y + 50}; x_size 50'>${words
      .map(
        ([x, word]) =>
          `<span class='ocrx_word' title='bbox ${x} ${y} ${x + 280} ${y + 50}'>${word}</span>`,
      )
      .join(" ")}</span>`;
  };
  const column = (
    x: number,
    side: string,
    y: number,
  ): Array<[number, string]> => [
    [x, side],
    [x + 300, "Spalte"],
    [x + 600, `Zeile${y}`],
  ];
  const page = (leaf: number, left: number): string =>
    [
      `<div class='ocr_page' id='page_${leaf}' title='bbox 0 0 2000 3000'>`,
      line(100, [[100, String(left)]]),
      line(100, [[800, "STICHWORT."]]),
      line(100, [[1700, String(left + 1)]]),
      ...Array.from({ length: 8 }, (_, row) => {
        const y = 300 + row * 80;
        // The OCR runs the third row of both columns together, and on the
        // fourth the right column starts left of where it mostly does.
        return row === 2
          ? line(y, [...column(100, "Links", y), ...column(1100, "Rechts", y)])
          : row === 4
            ? [
                line(y, column(100, "Links", y)),
                // A right column's line set out left of the others.
                line(y, [
                  [1000, "Rechts"],
                  [1300, "Spalte"],
                  [1600, `Zeile${y}`],
                ]),
              ].join("\n")
            : row === 3
              ? line(y, [
                  [100, "Links"],
                  [400, "Spalte"],
                  [700, "breit"],
                  [1040, "Rechts"],
                  [1340, "Spalte"],
                  [1640, `Zeile${y}`],
                ])
              : [
                  line(y, column(100, "Links", y)),
                  line(y, column(1100, "Rechts", y)),
                ].join("\n");
      }),
      "</div>",
    ].join("\n");
  const hocr = withVolumeReading(
    `<html><body>\n${[page(0, 719), page(1, 721), page(2, 723), page(3, 725)].join("\n")}\n</body></html>`,
    { columns: true },
  );

  it("reads each page down its left column, then its right", () => {
    const lines = pageText(hocr, 723).split("\n");

    expect(lines.slice(0, 8).every((text) => text.startsWith("Links"))).toBe(
      true,
    );
    expect(lines.slice(8).every((text) => text.startsWith("Rechts"))).toBe(
      true,
    );
    expect(lines).toHaveLength(16);
    expect(workPages(hocr, { firstPage: 721, lastPage: 725 })).toEqual([
      721, 723, 725,
    ]);
  });
});

describe("parseArchiveOcrWork, a work that ends in verse", () => {
  const lines = [
    "Es bleibt mir nur noch übrig, den Grundgedanken dieser",
    "Untersuchung kurz zu wiederholen und zu begründen.",
    "Simonidis fragm. 37.",
    "– ⏑ ⏑ – ⏑ ⏑ –́ ⏑",
    "ὅτε λάρνακι δαιδαλέᾳ",
    "ἄνεμός τ’ ἐμάνη πνείων",
  ];
  const prose = [
    "Die Thränen, mit denen Danae ihren Schmerzenserguss",
    "einleitet, versiegen allmählich, wie sie das Kind anschaut.",
    "Indem sie sich aber vertrauensvoll an Zeus wendet, hat sie",
    "aufgehört zu klagen. Was will also Hartung damit sagen?",
  ];
  /** A page under its running head, its lines one below the other. */
  const page = (leaf: number, number: number, text: string[]): string =>
    `<div class='ocr_page' id='page_${String(leaf).padStart(6, "0")}' title='bbox 0 0 2400 3800'>
 <p class='ocr_par'><span class='ocr_line' title='bbox 1000 200 1400 270; x_size 62'>— ${number} —</span></p>
 <p class='ocr_par'>${text
   .map(
     (line, at) =>
       `<span class='ocr_line' title='bbox ${at === 0 ? 330 : 245} ${500 + at * 100} ${/[⏑ὅἄ]/u.test(line) ? 1500 : 2150} ${580 + at * 100}; x_size 78'>${line}</span>`,
   )
   .join("\n")}</p>
</div>`;
  const hocr = `<html><body>${page(10, 65, prose)}${page(11, 66, prose)}${page(12, 67, lines)}</body></html>`;
  const work = {
    item: "werk17",
    title: "Der Danae Klage",
    citation: "GOA XVII",
    firstPage: 65,
    lastPage: 67,
  };

  it("keeps its lines and their metrical schemes from the line the manifest names", () => {
    const units = parseArchiveOcrWork(hocr, {
      ...work,
      verseFrom: { page: 67, opens: "Simonidis fragm." },
    });
    const text = units.flatMap((unit) => unit.paragraphs).join("\n\n");

    expect(text).toContain(
      "Es bleibt mir nur noch übrig, den Grundgedanken dieser Untersuchung",
    );
    expect(text).toContain(
      "Simonidis fragm. 37.  \n– ⏑ ⏑ – ⏑ ⏑ –́ ⏑  \nὅτε λάρνακι δαιδαλέᾳ  \nἄνεμός τ’ ἐμάνη πνείων",
    );
  });
});
