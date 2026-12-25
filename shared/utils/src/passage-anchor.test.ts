import { describe, expect, it } from "bun:test";
import {
  PASSAGE_CONTEXT,
  locatePassage,
  makePassageAnchor,
  movePassage,
  type PassageRange,
} from "./passage-anchor";

const NOTE = [
  "# Lantern night: running order",
  "",
  "Doors open at six. The choir begins on the quay at eight.",
  "",
  "The lanterns go out at eleven, before the last ferry.",
  "",
  "Volunteers meet at the boathouse to bring the boats in.",
  "",
].join("\n");

function rangeOf(text: string, words: string, nth = 0): PassageRange {
  const starts = [...text.matchAll(new RegExp(escape(words), "g"))].map(
    (match) => match.index,
  );
  const from = starts[nth];
  if (from === undefined) throw new Error(`"${words}" is not in the text`);
  return { from, to: from + words.length };
}

function escape(words: string): string {
  return words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wordsAt(text: string, range: PassageRange | undefined): string {
  return range ? text.slice(range.from, range.to) : "(nowhere)";
}

describe("making an anchor", () => {
  it("keeps the words and some of what stands on either side", () => {
    const anchor = makePassageAnchor(NOTE, rangeOf(NOTE, "at eleven"));
    expect(anchor.quote).toBe("at eleven");
    expect(NOTE).toContain(`${anchor.before}at eleven${anchor.after}`);
    expect(anchor.before.endsWith("The lanterns go out ")).toBe(true);
    expect(anchor.after.startsWith(", before the last ferry.")).toBe(true);
    expect(anchor.before.length).toBeLessThanOrEqual(PASSAGE_CONTEXT);
    expect(anchor.after.length).toBeLessThanOrEqual(PASSAGE_CONTEXT);
  });

  it("has less to keep at the edges of the text", () => {
    expect(makePassageAnchor("One two", { from: 0, to: 3 })).toEqual({
      quote: "One",
      before: "",
      after: " two",
    });
  });

  it("refuses a range that holds no words", () => {
    expect(() => makePassageAnchor(NOTE, { from: 4, to: 4 })).toThrow();
    expect(() => makePassageAnchor(NOTE, { from: 9, to: 4 })).toThrow();
    expect(() => makePassageAnchor("a  b", { from: 1, to: 3 })).toThrow();
    expect(() =>
      makePassageAnchor(NOTE, { from: 0, to: NOTE.length + 1 }),
    ).toThrow();
  });
});

describe("finding a passage again", () => {
  it("finds it where it was", () => {
    const range = rangeOf(NOTE, "before the last ferry");
    expect(locatePassage(NOTE, makePassageAnchor(NOTE, range))).toEqual(range);
  });

  it("finds it after text was added above it", () => {
    const anchor = makePassageAnchor(NOTE, rangeOf(NOTE, "at eleven"));
    const longer = `A new opening paragraph.\n\n${NOTE}`;
    expect(wordsAt(longer, locatePassage(longer, anchor))).toBe("at eleven");
    expect(locatePassage(longer, anchor)).toEqual(rangeOf(longer, "at eleven"));
  });

  it("tells the same words apart by what stands around them", () => {
    const text = "We meet at six. We eat at six. We leave at six.";
    const anchor = makePassageAnchor(text, rangeOf(text, "at six", 1));
    const edited = `Later than planned. ${text}`;
    expect(locatePassage(edited, anchor)).toEqual(rangeOf(edited, "at six", 1));
  });

  it("takes the first of several when nothing around them tells them apart", () => {
    const anchor = { quote: "at six", before: "", after: "" };
    const text = "We meet at six. We eat at six.";
    expect(locatePassage(text, anchor)).toEqual(rangeOf(text, "at six", 0));
  });

  it("finds it after a word in it was corrected", () => {
    const anchor = makePassageAnchor(
      NOTE,
      rangeOf(NOTE, "The lanterns go out at eleven, before the last ferry."),
    );
    const edited = NOTE.replace("at eleven", "at half past eleven");
    expect(wordsAt(edited, locatePassage(edited, anchor))).toBe(
      "The lanterns go out at half past eleven, before the last ferry.",
    );
  });

  it("finds it when it is written with other marks than it was selected with", () => {
    // Selected in the rendered page, found in the Markdown it was drawn from.
    const source =
      "The **lanterns** go out at _eleven_, before the last ferry.";
    const anchor = {
      quote: "The lanterns go out at eleven",
      before: "",
      after: "",
    };
    expect(wordsAt(source, locatePassage(source, anchor))).toBe(
      // With the mark that closes what the passage opens.
      "The **lanterns** go out at _eleven_",
    );
  });

  it("finds it when a line break in it became a space", () => {
    const anchor = makePassageAnchor(
      "go out at eleven,\nbefore the last ferry",
      { from: 0, to: 39 },
    );
    const text = "They go out at eleven, before the last ferry leaves.";
    expect(wordsAt(text, locatePassage(text, anchor))).toBe(
      "go out at eleven, before the last ferry",
    );
  });

  it("takes a word that replaced another whole", () => {
    const anchor = {
      quote: "Volunteers meet at the boathouse",
      before: "",
      after: "",
    };
    const text = "Volunteers meet at the harbor office to bring the boats in.";
    expect(wordsAt(text, locatePassage(text, anchor))).toBe(
      "Volunteers meet at the harbor",
    );
  });

  it("does not find a passage that is gone", () => {
    const anchor = makePassageAnchor(
      NOTE,
      rangeOf(NOTE, "The lanterns go out at eleven, before the last ferry."),
    );
    const edited = NOTE.replace(
      "The lanterns go out at eleven, before the last ferry.",
      "Everything ends when the harbor master says so.",
    );
    expect(locatePassage(edited, anchor)).toBeUndefined();
    expect(locatePassage("", anchor)).toBeUndefined();
  });

  it("does not take a few shared letters for a short passage", () => {
    expect(
      locatePassage("The choir sings.", {
        quote: "ferry",
        before: "",
        after: "",
      }),
    ).toBeUndefined();
  });

  it("gives up on a text too long to search for a changed passage", () => {
    const anchor = { quote: "x".repeat(2000), before: "", after: "" };
    expect(locatePassage("y".repeat(200_000), anchor)).toBeUndefined();
  });
});

describe("finding words read off the page in the entry's Markdown", () => {
  const marked = NOTE.replace("at eleven,", "at **eleven**,").replace(
    "The choir",
    "_The choir_",
  );
  const found = (quote: string): string | undefined => {
    const range = locatePassage(marked, { quote, before: "", after: "" });
    return range && marked.slice(range.from, range.to);
  };

  it("takes in the mark that closes what the passage opens", () => {
    expect(found("The lanterns go out at eleven")).toBe(
      "The lanterns go out at **eleven**",
    );
  });

  it("takes in the mark that opens what the passage closes", () => {
    expect(found("The choir begins on the quay")).toBe(
      "_The choir_ begins on the quay",
    );
  });

  it("leaves marks alone that stand around the whole passage", () => {
    expect(found("eleven")).toBe("eleven");
  });
});

describe("following a passage through an edit", () => {
  const passage = "The lanterns go out at eleven, before the last ferry.";

  function moved(edited: string, words = passage): string {
    return wordsAt(edited, movePassage(NOTE, edited, rangeOf(NOTE, words)));
  }

  it("stays put when nothing changed", () => {
    const range = rangeOf(NOTE, passage);
    expect(movePassage(NOTE, NOTE, range)).toEqual(range);
  });

  it("shifts with text added or removed above it", () => {
    expect(moved(`Intro.\n\n${NOTE}`)).toBe(passage);
    expect(moved(NOTE.replace("Doors open at six. ", ""))).toBe(passage);
  });

  it("is untouched by an edit below it", () => {
    expect(moved(NOTE.replace("boathouse", "harbor office"))).toBe(passage);
  });

  it("takes in words changed inside it", () => {
    expect(moved(NOTE.replace("at eleven", "at half past eleven"))).toBe(
      "The lanterns go out at half past eleven, before the last ferry.",
    );
  });

  it("follows a sentence that was rewritten where it stood", () => {
    const edited = NOTE.replace(
      passage,
      "The harbor lights stay on until the last ferry has left.",
    );
    expect(moved(edited)).toBe(
      "The harbor lights stay on until the last ferry has left.",
    );
  });

  it("follows edits in several places at once", () => {
    const edited = NOTE.replace(
      "Doors open at six",
      "Doors open at half past five",
    )
      .replace("at eleven", "at midnight")
      .replace("boathouse", "harbor office");
    expect(moved(edited)).toBe(
      "The lanterns go out at midnight, before the last ferry.",
    );
    expect(moved(edited, "Volunteers meet at the boathouse")).toBe(
      "Volunteers meet at the harbor office",
    );
  });

  it("follows edits far apart in a long text", () => {
    const line = "The lanterns go out at eleven, before the last ferry leaves.";
    const long = Array.from({ length: 1500 }, (_, index) =>
      line.replace("eleven", `eleven-${index}`),
    ).join("\n\n");
    const edited = long
      .replace("eleven-10,", "midnight,")
      .replace("eleven-900,", "half past eleven,")
      .replace("eleven-1400,", "one,");
    const words = "go out at eleven-900, before";
    expect(
      wordsAt(edited, movePassage(long, edited, rangeOf(long, words))),
    ).toBe("go out at half past eleven, before");
    const untouched = "go out at eleven-500, before";
    expect(
      wordsAt(edited, movePassage(long, edited, rangeOf(long, untouched))),
    ).toBe(untouched);
  });

  it("keeps to its own words when the edit touches only its neighbor", () => {
    expect(
      moved(NOTE.replace("at eleven", "at midnight"), "before the last ferry"),
    ).toBe("before the last ferry");
  });

  it("is lost when its paragraph is removed", () => {
    const edited = NOTE.replace(`${passage}\n\n`, "");
    expect(movePassage(NOTE, edited, rangeOf(NOTE, passage))).toBeUndefined();
  });

  it("is lost when the text around it was replaced by far more than it held", () => {
    const edited = `${"A wholly different text about something else. ".repeat(20)}`;
    expect(
      movePassage(NOTE, edited, rangeOf(NOTE, "at eleven")),
    ).toBeUndefined();
  });
});
