import { describe, expect, it } from "bun:test";
import {
  closeScores,
  comparable,
  distinctive,
  isStartVerb,
  literal,
  namedNoteIndex,
} from "../src/note-matching";

interface Hit {
  entity: { entityType: string; content: string };
  score?: number;
}

const note = (content: string, score?: number): Hit => ({
  entity: { entityType: "note", content },
  ...(score !== undefined && { score }),
});

describe("note matching", () => {
  it("compares whole words, ignoring case, punctuation and Markdown", () => {
    expect(comparable("**Yoga** starts: at 8!")).toBe(" yoga starts at 8 ");
    expect(comparable("Yoga starts").includes(" yoga ")).toBe(true);
    expect(comparable("Yogaclass").includes(" yoga ")).toBe(false);
  });

  it("keeps currency signs in literal values, unpadded", () => {
    expect(literal("Tea: $5.")).toBe("tea $5");
    expect(literal("Opens 5:20")).toBe("opens 5 20");
  });

  it("treats only near-equal numeric scores as close", () => {
    expect(closeScores(0.8, 0.805)).toBe(true);
    expect(closeScores(0.8, 0.82)).toBe(false);
    expect(closeScores(0.8, undefined)).toBe(false);
  });

  it("recognizes start verbs as whole words in each supported language", () => {
    for (const word of ["start", "starts", "begin", "begins", "begint"])
      expect(isStartVerb(word)).toBe(true);
    expect(isStartVerb("started")).toBe(false);
    expect(isStartVerb("restarts")).toBe(false);
  });

  it("counts a shorter word only as the subject of a start statement", () => {
    expect(distinctive("swimming", undefined)).toBe(true);
    expect(distinctive("lesson", "starts")).toBe(true);
    expect(distinctive("lesson", "begint")).toBe(true);
    expect(distinctive("lesson", "is")).toBe(false);
    expect(distinctive("yoga", "starts")).toBe(false);
  });

  it("picks the single near-tied note naming the asked activity, else the first", () => {
    const pilates = note(
      "The gym opens at six. Pilates starts by the pool.",
      0.81,
    );
    const hits = [
      pilates,
      note("The hall opens at five. Swimming starts in lane two.", 0.805),
    ];
    expect(namedNoteIndex(hits, "Where does swimming start?")).toBe(1);
    expect(namedNoteIndex(hits, "When does it open?")).toBe(0);
    expect(namedNoteIndex(hits, "")).toBe(0);
    // A distant score is not a tie, so the first hit stays.
    expect(
      namedNoteIndex(
        [pilates, note("Swimming starts in lane two.", 0.5)],
        "Where does swimming start?",
      ),
    ).toBe(0);
    // Two candidates naming it are ambiguous.
    expect(
      namedNoteIndex(
        [...hits, note("Swimming starts outside.", 0.809)],
        "Where does swimming start?",
      ),
    ).toBe(0);
  });
});
