import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import { PLAY_CSS, PLAY_LOGIC, PLAY_SCRIPT } from "../src/play";
import { PASTE_FORM } from "../src";

interface Step {
  s: number;
  face: number;
  beat: number;
  recall?: number;
}

interface Logic {
  playStart(steps: Step[], screen: number): number;
  playEnd(steps: Step[], position: number): number;
}

// The logic as the page runs it: the same text, evaluated.
const logic: Logic = new Function(
  `${PLAY_LOGIC}; return { playStart, playEnd };`,
)();

// The opening, a screen of two presses that turns over, a recall of the
// opening, and a last screen.
const STEPS: Step[] = [
  { s: 0, face: 0, beat: 0 },
  { s: 1, face: 0, beat: 0 },
  { s: 1, face: 0, beat: 1 },
  { s: 1, face: 1, beat: 0 },
  { s: 1, face: 1, beat: 0, recall: 2 },
  { s: 3, face: 0, beat: 0 },
];

const editor = (markdown = "# A talk\n\n## One\n"): string =>
  renderEditor(formDefinitionSchema.parse(PASTE_FORM.definition), {
    token: "t",
    draft: { markdown },
  });

describe("where Play starts", () => {
  it("starts at the first press of the screen the editor is on", () => {
    expect(logic.playStart(STEPS, 0)).toBe(0);
    expect(logic.playStart(STEPS, 1)).toBe(1);
    expect(logic.playStart(STEPS, 3)).toBe(5);
  });

  it("starts a recall where it plays", () => {
    expect(logic.playStart(STEPS, 2)).toBe(4);
  });

  it("starts from the top when the screen does not play", () => {
    expect(logic.playStart(STEPS, 9)).toBe(0);
    expect(logic.playStart([], 1)).toBe(0);
  });
});

describe("where the editor lands after Play", () => {
  it("is the screen the stage ended on, whatever its press", () => {
    expect(logic.playEnd(STEPS, 0)).toBe(0);
    expect(logic.playEnd(STEPS, 2)).toBe(1);
    expect(logic.playEnd(STEPS, 3)).toBe(1);
    expect(logic.playEnd(STEPS, 5)).toBe(3);
  });

  it("is the recall's own screen when it ended on one", () => {
    expect(logic.playEnd(STEPS, 4)).toBe(2);
  });

  it("is the opening when the stage stands nowhere", () => {
    expect(logic.playEnd(STEPS, 42)).toBe(0);
    expect(logic.playEnd([], 0)).toBe(0);
  });
});

describe("Play in the editor", () => {
  it("puts Play beside ⋯ in the bar, named for a screen reader", () => {
    const bar = /<header class="ps-bar">([\s\S]*?)<\/header>/.exec(
      editor(),
    )?.[1];
    expect(bar).toBeDefined();
    const play = bar?.indexOf("data-play-open") ?? -1;
    const more = bar?.indexOf("data-menu-toggle") ?? -1;
    expect(play).toBeGreaterThan(-1);
    expect(play).toBeLessThan(more);
    expect(bar).toMatch(/<button[^>]*data-play-open[^>]*aria-label="Play"/);
  });

  it("has a full-screen stage with a way out, hidden until Play", () => {
    const html = editor();
    expect(html).toMatch(/<div class="ps-play"[^>]*data-play[^>]*hidden/);
    expect(html).toMatch(/<button[^>]*data-play-close[^>]*aria-label="Close"/);
    expect(html).toContain("position: fixed");
  });

  it("plays the draft in its own stage, without sending anything", () => {
    expect(EDITOR_SCRIPT).toContain(PLAY_SCRIPT);
    for (const piece of [
      "playStart(",
      "playEnd(",
      "live.render(playStage",
      '"Escape"',
      "overflow",
    ])
      expect(PLAY_SCRIPT).toContain(piece);
    for (const sends of ["fetch(", "submit", "requestFullscreen"])
      expect(PLAY_SCRIPT).not.toContain(sends);
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });

  it("settles a later Play entry before measuring its threads, leaving the opening animated", () => {
    const start = EDITOR_SCRIPT.indexOf("const settleStage =");
    const end = EDITOR_SCRIPT.indexOf(
      "afterInspect.push(settleHandles)",
      start,
    );
    const run = new Function(
      "p",
      `${EDITOR_SCRIPT.slice(start, end)}; settleStage(p);`,
    );
    const calls: string[] = [];
    const animation = (name: string, endTime: number): object => ({
      playState: "running",
      effect: { getComputedTiming: () => ({ endTime }) },
      finish: () => calls.push(name),
    });
    run({
      root: {
        getAnimations: () => [
          animation("entrance", 940),
          animation("loop", Infinity),
        ],
      },
      routeThreads: () => calls.push("threads"),
    });
    expect(calls).toEqual(["entrance", "threads"]);
    expect(PLAY_SCRIPT).toContain("if (p.position > 0) settleStage(p)");
  });

  it("keeps a delayed preview from replacing the active player after typing", () => {
    const start = EDITOR_SCRIPT.indexOf("const play = () => {");
    const end = EDITOR_SCRIPT.indexOf("const effects =", start);
    const delayed = new Function(
      "playing",
      "keepDraft",
      "paint",
      `${EDITOR_SCRIPT.slice(start, end)}; play();`,
    );
    let saved = false;
    delayed(
      true,
      () => {
        saved = true;
      },
      () => undefined,
    );
    expect(saved).toBe(true);
    expect(PLAY_SCRIPT).toContain("goTo(ended, p?.position)");
  });

  it("hides the stage's own Present inside Play, keeping its other controls", () => {
    // The library's Present is the bar's one button without a class.
    expect(PLAY_CSS).toContain(
      ".ps-play .ps-controls .ps-meta > button:not([class]) { display: none; }",
    );
    expect(PLAY_CSS).not.toMatch(
      /\.ps-play[^{]*\.ps-(nav|more|dots|dot)\b[^{]*\{[^}]*display: none/,
    );
  });

  it("offers Save as video under ⋯, after Save as PDF, recording the draft as Play plays it", () => {
    const rows = /<div class="ps-menu__rows">([\s\S]*?)<\/div>/.exec(
      editor(),
    )?.[1];
    expect(rows).toBeDefined();
    const pdf = rows?.indexOf("data-menu-pdf") ?? -1;
    const video = rows?.indexOf("data-menu-video") ?? -1;
    expect(pdf).toBeGreaterThan(-1);
    expect(video).toBeGreaterThan(pdf);
    expect(rows).toContain("Save as video");
    expect(EDITOR_SCRIPT).toContain("recordPlay()");
    for (const piece of ["openPlay();", "saveVideo()", "closePlay();"])
      expect(PLAY_SCRIPT).toContain(piece);
  });

  it("leaves Escape to the stage while a video's panel or recording is open", () => {
    expect(PLAY_SCRIPT).toContain("p?.recording || p?.video");
  });

  it("drops Present, which Play takes the place of", () => {
    expect(editor()).not.toContain("data-present");
  });
});

describe("the menu's Make", () => {
  it("has no line under it", () => {
    expect(editor()).not.toContain("ps-menu__fine");
    expect(editor()).not.toContain("You get a link to present or send.");
  });
});
