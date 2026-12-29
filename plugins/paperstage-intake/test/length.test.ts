import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import { LENGTH_LOGIC } from "../src/draft";
import { PASTE_FORM } from "../src";
import { PASTE_MAX_LENGTH } from "../src/state";

interface Said {
  over: boolean;
  say: string;
}

const lengthSay: (length: number) => Said = new Function(
  `${LENGTH_LOGIC}; return lengthSay;`,
)();

const playDelay: (length: number) => number = new Function(
  `${LENGTH_LOGIC}; return playDelay;`,
)();

describe("an outline's length", () => {
  it("is not counted while it is far from the limit", () => {
    expect(lengthSay(0)).toEqual({ over: false, say: "" });
    expect(lengthSay(40_000)).toEqual({ over: false, say: "" });
  });

  it("is counted near the limit", () => {
    expect(PASTE_MAX_LENGTH).toBe(60_000);
    expect(lengthSay(55_000)).toEqual({
      over: false,
      say: "55,000 of 60,000 characters",
    });
    expect(lengthSay(60_000).over).toBe(false);
  });

  it("past the limit says by how much, and holds Make back", () => {
    expect(lengthSay(70_000)).toEqual({
      over: true,
      say: "70,000 of 60,000 characters: shorten it by 10,000 to make it",
    });
  });

  it("plays a long outline after a longer pause, never more than a second and a half", () => {
    expect(playDelay(1_000)).toBe(250);
    expect(playDelay(50_000)).toBeGreaterThan(250);
    expect(playDelay(500_000)).toBe(1_500);
  });

  it("shows its count beside the outline, and Make checks it before asking for a token", () => {
    const html = renderEditor(
      formDefinitionSchema.parse(PASTE_FORM.definition),
      { token: "t" },
    );
    expect(html).toContain("data-length-count");
    const submit = EDITOR_SCRIPT.slice(
      EDITOR_SCRIPT.indexOf('form.addEventListener("submit"'),
    );
    expect(submit.indexOf("lengthSay(text.value.length)")).toBeGreaterThan(0);
    expect(submit.indexOf("lengthSay(text.value.length)")).toBeLessThan(
      submit.indexOf("/token"),
    );
  });
});

describe("a long outline as it is typed", () => {
  it("paints its colors once a frame, not in the input event", () => {
    expect(EDITOR_SCRIPT).toContain(
      'text.addEventListener("input", paintSoon)',
    );
    expect(EDITOR_SCRIPT).not.toContain(
      'text.addEventListener("input", paint)',
    );
    expect(EDITOR_SCRIPT).toContain("requestAnimationFrame(paintWords)");
  });
});
