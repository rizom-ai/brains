import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PAPERSTAGE_SHELVES, setPieces } from "@brains/paperstage-format";
import { paperstageSetMarkdown } from "../src/lib/paperstage-set-markdown";

/**
 * The paperstage brain's published sets as they go on the shelves: a copy of
 * its content with each general piece given its shelf. The Rizom-specific
 * pieces stay on Rizom's own talks.
 */
const FOLDER = join(import.meta.dir, "fixtures", "shelved-sets");
const sets = readdirSync(FOLDER)
  .filter((name) => name.endsWith(".md"))
  .map((name) => {
    const raw = readFileSync(join(FOLDER, name), "utf8");
    const [, front = "", body = ""] =
      /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw) ?? [];
    const frontmatter = Object.fromEntries(
      front
        .split("\n")
        .filter((line) => /^[a-z]+:/.test(line))
        .map((line) => {
          const [key = "", ...rest] = line.split(":");
          return [key, rest.join(":").trim().replace(/^"|"$/g, "")];
        }),
    );
    const decoded = paperstageSetMarkdown.decode({
      content: body,
      frontmatter,
    });
    return {
      name,
      title: decoded.metadata.title ?? "",
      pieces: setPieces(body),
    };
  });
const pieces = sets.flatMap((set) => set.pieces);
const shelfOf = (id: string): string | undefined =>
  pieces.find((piece) => piece.id === id)?.shelf;

const RIZOM_ONLY = [
  "ag-agent",
  "ag-claw",
  "ag-glider-1",
  "ag-glider-2",
  "ag-glider-3",
  "ag-glider-4",
  "ag-glider-5",
  "brain-branches",
  "brain-sky",
  "brain-soil-notes",
  "brain-star",
  "brain-trunk",
];

describe("the paperstage brain's sets on the shelves", () => {
  it("are its six published sets", () => {
    expect(sets.map((set) => set.title).sort()).toEqual([
      "A brain's grove",
      "Agents and people",
      "Classroom",
      "Living organizations",
      "Pitch props",
      "Riso landscape",
    ]);
  });

  it("fill every shelf", () => {
    for (const shelf of PAPERSTAGE_SHELVES)
      expect(pieces.some((piece) => piece.shelf === shelf)).toBe(true);
  });

  it("keep the Rizom-specific pieces off the shelves, and shelve every other", () => {
    for (const id of RIZOM_ONLY) expect(shelfOf(id)).toBeUndefined();
    const unshelved = pieces
      .filter((piece) => piece.shelf === undefined)
      .map((piece) => piece.id);
    expect(unshelved.sort()).toEqual([...RIZOM_ONLY].sort());
  });

  it("put Classroom and the landscape on the shelves whole", () => {
    for (const set of sets.filter((one) =>
      ["Classroom", "Riso landscape"].includes(one.title),
    ))
      expect(set.pieces.every((piece) => piece.shelf !== undefined)).toBe(true);
  });

  it("sort pieces by what they show", () => {
    expect(shelfOf("org-tree")).toBe("nature");
    expect(shelfOf("ag-person-left")).toBe("people");
    expect(shelfOf("pit-skyline")).toBe("city");
    expect(shelfOf("org-machine")).toBe("work");
    expect(shelfOf("ag-phone")).toBe("objects");
    expect(shelfOf("les-stars")).toBe("sky");
  });

  it("place each piece as before: the shelf stays out of its actor", () => {
    for (const piece of pieces) expect(piece.actor).not.toContain("shelf=");
  });
});
