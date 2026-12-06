import { describe, expect, it } from "bun:test";
import { parseAttributes, parseStoryfold, sideOf, slugify } from "../src/parse";

const EXAMPLE = `# How a brain works

What you know, as plain files, working for you.

## Your knowledge, as files you own

<!-- .screen: id="files" role="context" move="stay" -->

Notes, essays and decisions in markdown.

> note: say this slowly
> and wait

## A brain reads them

It answers.

<!-- .actor: id="head" src="head-cutout" alt="A head" place="bottom-right" size="m" -->
<!-- .actor: src="lid.svg" on="head" place="top" size="full" enter="hinge" beat="1" -->

<!-- .place: right beat="2" enter="pop" -->

Every answer goes back to a file.

### What runs underneath

MCP, A2A and any model.

## Rented, or owned

<!-- .screen: role="counter" clear -->

A platform keeps your knowledge.

<!-- .actor: src="vault.svg" place="bottom" leave="1" exit="squash" -->

<!-- .back -->

Your files stay yours.

<!-- .recall: files -->
`;

describe("parseStoryfold", () => {
  const model = parseStoryfold(EXAMPLE);

  it("reads the curtain, the screens in order and the details behind them", () => {
    expect(model.screens.map((s) => s.id)).toEqual([
      "curtain",
      "files",
      "a-brain-reads-them",
      "rented-or-owned",
    ]);
    const reads = model.screens[2];
    expect(reads?.details.map((d) => d.id)).toEqual([
      "a-brain-reads-them--what-runs-underneath",
    ]);
    expect(reads?.details[0]?.faces[0]?.parts[0]).toMatchObject({
      kind: "block",
      heading: true,
      markdown: "### What runs underneath",
    });
  });

  it("names a screen by its id or its heading, and gives each heading a block", () => {
    const files = model.screens[1];
    expect(files).toMatchObject({
      id: "files",
      label: "Your knowledge, as files you own",
      role: "context",
      move: "stay",
    });
    expect(files?.faces[0]?.parts[0]).toMatchObject({
      heading: true,
      markdown: "## Your knowledge, as files you own",
      place: "center",
    });
  });

  it("keeps speaker notes out of the parts", () => {
    const files = model.screens[1];
    expect(files?.notes).toEqual(["say this slowly\nand wait"]);
    const text = files?.faces[0]?.parts.map((p) =>
      p.kind === "block" ? p.markdown : "",
    );
    expect(text?.join("\n")).not.toContain("note:");
  });

  it("places text and actors, counts beats, and nests an actor on another", () => {
    const parts = model.screens[2]?.faces[0]?.parts ?? [];
    expect(parts.map((p) => [p.kind, p.place, p.beat])).toEqual([
      ["block", "center", 0],
      ["block", "center", 0],
      ["actor", "bottom-right", 0],
      ["actor", "top", 1],
      ["block", "right", 2],
    ]);
    expect(parts[3]).toMatchObject({
      on: "head",
      enter: "hinge",
      size: "full",
    });
    expect(parts[4]).toMatchObject({ enter: "pop" });
    expect(model.screens[2]?.faces[0]?.beats).toBe(2);
  });

  it("strips directives from text blocks", () => {
    const parts = model.screens[1]?.faces[0]?.parts ?? [];
    for (const part of parts) {
      if (part.kind === "block") expect(part.markdown).not.toContain("<!--");
    }
  });

  it("splits a counter at its back, and counts leaving as a beat", () => {
    const counter = model.screens[3];
    expect(counter?.role).toBe("counter");
    expect(counter?.clear).toBe(true);
    expect(counter?.faces).toHaveLength(2);
    expect(counter?.faces[0]?.beats).toBe(1);
    expect(counter?.faces[1]?.parts[0]).toMatchObject({
      markdown: "Your files stay yours.",
    });
  });

  it("puts a recall on the path after the screen it follows", () => {
    expect(model.path).toEqual([
      { screen: 0 },
      { screen: 1 },
      { screen: 2 },
      { screen: 3 },
      { screen: 1, recall: true },
    ]);
    expect(model.warnings).toEqual([]);
  });

  it("skips a recall that names no screen, and says which line", () => {
    const result = parseStoryfold(
      "## One\n\nhi\n\n<!-- .recall: nowhere -->\n",
    );
    expect(result.path).toEqual([{ screen: 0 }]);
    expect(result.warnings).toEqual([
      'Line 5: recall "nowhere" names no screen; skipped.',
    ]);
  });

  it("never throws: unknown values fall back and are reported", () => {
    const result = parseStoryfold(
      [
        "## One",
        '<!-- .screen: role="bogus" move="spin" heading="nowhere" -->',
        '<!-- .actor: place="nowhere" -->',
        '<!-- .place: right beat="x" enter="teleport" -->',
        "Text.",
        "<!-- .unknown: whatever -->",
        "## Two",
        '<!-- .screen: role="counter" -->',
        "No back.",
        "## Three",
        "Front.",
        "<!-- .back -->",
        "Back.",
      ].join("\n"),
    );
    expect(result.screens[0]).toMatchObject({ role: "claim", move: "open" });
    expect(result.screens[1]?.faces).toHaveLength(1);
    expect(result.screens[2]?.faces).toHaveLength(1);
    expect(result.warnings).toEqual([
      'Unknown role "bogus", using "claim".',
      'Unknown move "spin", using "open".',
      'Unknown heading place "nowhere", using "center".',
      'Unknown place "nowhere", using "center".',
      "An actor without src was ignored.",
      'Beat "x" is not a whole number, using 0.',
      'Unknown move "teleport", using the default.',
      'Counter "Two" has no <!-- .back -->; it does not turn.',
      '"Three" has a back side but is not a counter; its back is shown after the front.',
    ]);
  });

  it("leaves headings inside code fences alone", () => {
    const result = parseStoryfold("## Code\n\n```md\n## Not a screen\n```\n");
    expect(result.screens.map((s) => s.title)).toEqual(["Code"]);
  });

  it("makes repeated headings unique, and has no curtain when nothing precedes the first screen", () => {
    const result = parseStoryfold("## Same\n\na\n\n## Same\n\nb\n");
    expect(result.screens.map((s) => s.id)).toEqual(["same", "same-2"]);
    expect(result.path).toEqual([{ screen: 0 }, { screen: 1 }]);
  });
});

describe("layers", () => {
  const model = parseStoryfold(
    [
      "## One",
      '<!-- .place: left keep id="files" -->',
      "Files.",
      '<!-- .actor: src="pile" id="pile" from="top" keep -->',
      "## Two",
      "Two.",
      '<!-- .remove: files beat="1" -->',
      "<!-- .remove: pile -->",
    ].join("\n"),
  );

  it("reads a layer's name, its edge and whether it is kept", () => {
    const parts = model.screens[0]?.faces[0]?.parts ?? [];
    expect(parts[1]).toMatchObject({
      kind: "block",
      id: "files",
      keep: true,
      place: "left",
    });
    expect(parts[1]).not.toHaveProperty("from");
    expect(parts[2]).toMatchObject({
      kind: "actor",
      id: "pile",
      keep: true,
      from: "top",
    });
  });

  it("reads removal cues, and counts their beats", () => {
    const face = model.screens[1]?.faces[0];
    expect(face?.removes).toEqual([
      { name: "files", beat: 1 },
      { name: "pile", beat: 0 },
    ]);
    expect(face?.beats).toBe(1);
    const text = face?.parts.map((part) =>
      part.kind === "block" ? part.markdown : "",
    );
    expect(text?.join("")).not.toContain("remove");
  });

  it("slides a layer from its own edge; centred layers rise", () => {
    expect(sideOf("top-left")).toBe("left");
    expect(sideOf("bottom-right")).toBe("right");
    expect(sideOf("top")).toBe("top");
    expect(sideOf("center")).toBe("bottom");
  });

  it("warns when a thread or a removal names no layer in the storyfold", () => {
    const result = parseStoryfold(
      [
        "## One",
        '<!-- .place: left keep id="files" -->',
        "Files.",
        '<!-- .thread: id="link" from="files" to="ghost" -->',
        "## Two",
        '<!-- .thread: from="files" to="link" -->',
        "<!-- .remove: link -->",
        "<!-- .remove: nowhere -->",
      ].join("\n"),
    );
    expect(result.warnings).toEqual([
      'Thread "files" to "ghost": "ghost" names no layer; it will not show.',
      'Remove "nowhere" names no layer; it does nothing.',
    ]);
  });

  it("finds a layer named on another screen", () => {
    expect(model.warnings).toEqual([]);
  });

  it("reports an unknown edge and a nameless removal", () => {
    const result = parseStoryfold(
      '## A\n<!-- .place: from="above" -->\nA.\n<!-- .remove: -->\n',
    );
    expect(result.warnings).toEqual([
      'Unknown side "above", using the default.',
      "A remove without a layer name was ignored.",
    ]);
  });
});

describe("attributes and slugs", () => {
  it("reads quoted values and bare words", () => {
    const attrs = parseAttributes("role=\"counter\" clear move='lift'");
    expect(attrs["role"]).toBe("counter");
    expect(attrs["clear"]).toBe("true");
    expect(attrs["move"]).toBe("lift");
    expect(attrs.words).toEqual(["clear"]);
  });

  it("slugs headings with emphasis and punctuation", () => {
    expect(
      slugify("The model is fine. The _context_ was never written down."),
    ).toBe("the-model-is-fine-the-context-was-never-written-down");
    expect(slugify("***")).toBe("screen");
  });
});

describe("the Rizom theatre: threads, views, depth, joints", () => {
  const model = parseStoryfold(`# Title

<!-- .screen: view="down" -->

## Roots

<!-- .screen: view="up" -->

<!-- .actor: id="roots" src="rhizome" alt="Roots" place="bottom" size="full" depth="back" -->
<!-- .actor: id="arm" src="arm" alt="An arm" on="roots" place="top" size="full" enter="raise" -->
<!-- .thread: id="up" from="roots" to="you" straight beat="1" keep -->
<!-- .thread: from="roots" to="team" -->

<!-- .place: top-left depth="front" -->

Words with an _accent_.

## Level

Nothing new.
`);
  const roots = model.screens[1];
  const parts = roots?.faces[0]?.parts ?? [];

  it("reads a thread as a layer joining two named layers", () => {
    const threads = parts.filter((part) => part.kind === "thread");
    expect(threads).toHaveLength(2);
    const [up, plain] = threads;
    expect(up).toMatchObject({
      kind: "thread",
      id: "up",
      ends: ["roots", "you"],
      straight: true,
      beat: 1,
      keep: true,
    });
    expect(plain).toMatchObject({ ends: ["roots", "team"], beat: 0 });
    expect(plain && "straight" in plain && plain.straight).toBeFalsy();
    expect(roots?.faces[0]?.beats).toBe(1);
  });

  it("ignores a thread without both ends, and says so", () => {
    const broken = parseStoryfold(`## A\n\n<!-- .thread: from="a" -->\n`);
    expect(
      broken.screens[0]?.faces[0]?.parts.some((p) => p.kind === "thread"),
    ).toBe(false);
    expect(broken.warnings).toContain(
      "A thread needs from and to; it was ignored.",
    );
  });

  it("reads where a screen looks; a screen that names none holds the last", () => {
    expect(model.screens.map((s) => s.view)).toEqual(["down", "up", undefined]);
    const bad = parseStoryfold(`## A\n\n<!-- .screen: view="sideways" -->\n`);
    expect(bad.warnings).toContain(
      'Unknown view "sideways", using the default.',
    );
  });

  it("reads a part's depth, and the puppet moves", () => {
    const actors = parts.filter((part) => part.kind === "actor");
    expect(actors[0]).toMatchObject({ id: "roots", depth: "back" });
    expect(actors[1]).toMatchObject({ enter: "raise" });
    expect(actors[1] && "depth" in actors[1]).toBe(false);
    const block = parts.find((part) => part.kind === "block" && !part.heading);
    expect(block).toMatchObject({ place: "top-left", depth: "front" });
  });
});

describe("quoted values", () => {
  it("ends a value at its own quote, so an apostrophe may stand inside double quotes", () => {
    const attrs = parseAttributes(`alt="Teammates' trunks" place='left' keep`);
    expect(attrs["alt"]).toBe("Teammates' trunks");
    expect(attrs["place"]).toBe("left");
    expect(attrs.words).toEqual(["keep"]);
  });
});
