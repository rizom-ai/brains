import { describe, expect, it } from "bun:test";
import { FLAT_INK_LOGIC, flatInkScript, inkFlatSvg } from "../src/flat-ink";

const SVG =
  '<svg viewBox="0 0 4 4"><path fill="var(--ps-flat-ink, #18132A)" d="M0 0h4v4H0Z"/><path fill="var(--ps-flat-light, #E8D8BC)" d="M0 0h2v2H0Z"/></svg>';

describe("a flat drawing colored for its stage", () => {
  it("fills each tone in from the stage, keeping the fallback of a tone it does not set", () => {
    expect(inkFlatSvg(SVG, { "--ps-flat-ink": "rgb(1, 2, 3)" })).toBe(
      '<svg viewBox="0 0 4 4"><path fill="rgb(1, 2, 3)" d="M0 0h4v4H0Z"/><path fill="#E8D8BC" d="M0 0h2v2H0Z"/></svg>',
    );
  });

  it("ships as a page script that parses", () => {
    expect(() => new Function(flatInkScript)).not.toThrow();
    expect(
      () => new Function(`${FLAT_INK_LOGIC}; return inkFlat;`),
    ).not.toThrow();
  });
});
