import { describe, expect, it } from "bun:test";
import type { EntitySummary } from "./api";
import {
  pickedInListOrder,
  pickedLine,
  refineActionLabel,
  refineNotice,
  refineSiteWarning,
  togglePick,
  type RefineNotice,
  type RefineOutcome,
} from "./refine";
import { refineRead } from "./refine-machine";

const entry = (
  id: string,
  frontmatter: Record<string, unknown> = {},
): EntitySummary => ({
  id,
  entityType: "refined-note",
  frontmatter,
  updated: "2026-11-16T00:00:00.000Z",
});

const outcome: RefineOutcome = {
  sourceType: "note",
  entryLabel: "Note",
  sourceLabel: "Notes",
  count: 3,
  targetType: "refined-note",
  targetLabel: "Refined Note",
  entityId: "dashboard-drop-off",
};

/** What is said once the entry was read, in the collection it lands in. */
const told = (
  followed: RefineOutcome,
  read: EntitySummary | null,
): RefineNotice | null =>
  refineNotice(
    refineRead({ kind: "writing", outcome: followed }, read),
    "refined-note",
  );

describe("picking entries to refine", () => {
  it("adds an entry that is not picked and drops one that is", () => {
    expect(togglePick([], "a")).toEqual(["a"]);
    expect(togglePick(["a", "b"], "a")).toEqual(["b"]);
  });

  it("names the picked entries in the order the list shows them", () => {
    expect(
      pickedInListOrder(["c", "a"], [entry("a"), entry("b"), entry("c")]),
    ).toEqual(["a", "c"]);
  });

  it("forgets a picked entry the list no longer shows", () => {
    expect(pickedInListOrder(["a", "gone"], [entry("a")])).toEqual(["a"]);
  });

  it("says how many are picked of how many", () => {
    expect(pickedLine(3, 4)).toBe("3 picked of 4");
  });

  it("names the action by what is picked", () => {
    expect(refineActionLabel(1, "Note", "Notes")).toBe("Refine note");
    expect(refineActionLabel(3, "Note", "Notes")).toBe("Refine 3 notes");
    expect(refineActionLabel(2, "FAQ", "FAQs")).toBe("Refine 2 FAQs");
  });
});

describe("what Studio says after a refine was confirmed", () => {
  it("says the brain is writing while the entry is a placeholder", () => {
    expect(
      told(outcome, entry("dashboard-drop-off", { status: "generating" })),
    ).toEqual({
      state: "writing",
      tone: "info",
      text: "Refining 3 notes into one. The originals will stay in Notes.",
    });
  });

  it("says so when the entry is gone before it was written", () => {
    expect(told(outcome, null)).toEqual({
      state: "failed",
      tone: "error",
      text: "The refined note was deleted before the brain had written it. Your 3 notes are still in Notes.",
    });
  });

  it("keeps the end it read, whatever happens to the entry after", () => {
    const written = refineRead(
      { kind: "writing", outcome },
      entry("dashboard-drop-off", { title: "Push beats pull" }),
    );
    expect(refineRead(written, null)).toBe(written);
  });

  it("names the refined note once the brain has written it", () => {
    expect(
      told(outcome, entry("dashboard-drop-off", { title: "Push beats pull" })),
    ).toEqual({
      state: "done",
      tone: "success",
      text: "Refined 3 notes into “Push beats pull”. The originals are still in Notes.",
    });
  });

  it("says the entries are kept when the brain could not write it", () => {
    expect(
      told(
        outcome,
        entry("dashboard-drop-off", {
          status: "failed",
          error: "Model unavailable",
        }),
      ),
    ).toEqual({
      state: "failed",
      tone: "error",
      text: "The brain could not write the refined note: Model unavailable. Your 3 notes are still in Notes.",
    });
  });

  it("speaks of one entry as that entry, not as one of a number", () => {
    const one = { ...outcome, count: 1 };

    expect(
      refineNotice({ kind: "writing", outcome: one }, "refined-note")?.text,
    ).toBe("Refining the note. The original will stay in Notes.");
    expect(
      told(one, entry("dashboard-drop-off", { title: "Push beats pull" }))
        ?.text,
    ).toBe(
      "Refined the note into “Push beats pull”. The original is still in Notes.",
    );
    expect(
      told(one, entry("dashboard-drop-off", { status: "failed" }))?.text,
    ).toBe(
      "The brain could not write the refined note. Your note is still in Notes.",
    );
  });

  it("says nothing in any other collection", () => {
    expect(refineNotice({ kind: "writing", outcome }, "note")).toBeNull();
    expect(refineNotice({ kind: "none" }, "refined-note")).toBeNull();
  });
});

describe("refining entries that are on the site", () => {
  const draft = entry("a", { status: "draft" });
  const live = entry("b", { status: "published" });
  const switched = entry("c", { published: true });

  it("says nothing when none of them is on the site", () => {
    expect(refineSiteWarning([draft])).toBeNull();
  });

  it("names how many are on the site and that they stay there", () => {
    expect(refineSiteWarning([live])).toBe(
      "The original will stay on the site.",
    );
    expect(refineSiteWarning([draft, live, switched])).toBe(
      "2 originals will stay on the site.",
    );
    expect(refineSiteWarning([draft, live])).toBe(
      "1 original will stay on the site.",
    );
  });
});
