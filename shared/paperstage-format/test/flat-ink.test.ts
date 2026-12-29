import { describe, expect, it } from "bun:test";
import {
  FLAT_INK_LOGIC,
  flatInkScript,
  inkFlatSvg,
  withCurrentFlatTones,
} from "../src/flat-ink";
import { FLAT_TONES } from "../src/piece-art";

const SVG =
  '<svg viewBox="0 0 4 4"><path fill="var(--ps-flat-ink, #18132A)" d="M0 0h4v4H0Z"/><path fill="var(--ps-flat-light, #E8D8BC)" d="M0 0h2v2H0Z"/></svg>';

describe("a flat drawing colored for its stage", () => {
  it("fills each tone in from the stage, keeping the fallback of a tone it does not set", () => {
    expect(inkFlatSvg(SVG, { "--ps-flat-ink": "rgb(1, 2, 3)" })).toBe(
      '<svg viewBox="0 0 4 4"><path fill="rgb(1, 2, 3)" d="M0 0h4v4H0Z"/><path fill="#E8D8BC" d="M0 0h2v2H0Z"/></svg>',
    );
  });

  it("serves a drawing traced in older tones with today's as its fallbacks", () => {
    const old =
      '<svg><path fill="var(--ps-flat-mid, #5B556B)" d="M0 0h1v1H0Z"/><path fill="var(--ps-flat-ink, #18132A)" d="M0 0h1v1H0Z"/></svg>';
    const mid = FLAT_TONES.find((one) => one.variable === "--ps-flat-mid");
    expect(withCurrentFlatTones(old)).toBe(
      `<svg><path fill="var(--ps-flat-mid, ${mid?.hex})" d="M0 0h1v1H0Z"/><path fill="var(--ps-flat-ink, #18132A)" d="M0 0h1v1H0Z"/></svg>`,
    );
    const unknown = '<path fill="var(--ps-flat-other, #123456)"/>';
    expect(withCurrentFlatTones(unknown)).toBe(unknown);
  });

  it("colors flat drawings only: the built-in pieces keep the flat stage's own tones", () => {
    const flat: RegExp = new Function(
      `${FLAT_INK_LOGIC}; return FLAT_DRAWING;`,
    )();
    expect(flat.test("/paperstage/drawn/drawn-a1b2c3d4e5f6--flat.svg")).toBe(
      true,
    );
    // On a dark site the light tone turns dark: a moon would go out.
    expect(flat.test("/paperstage/cutouts/flat/landscape-moon.svg")).toBe(
      false,
    );
    expect(flat.test("/paperstage/cutouts/riso/landscape-moon.svg")).toBe(
      false,
    );
    expect(flat.test("/paperstage/drawn/drawn-a1b2c3d4e5f6--print.webp")).toBe(
      false,
    );
  });

  it("ships as a page script that parses", () => {
    expect(() => new Function(flatInkScript)).not.toThrow();
    expect(
      () => new Function(`${FLAT_INK_LOGIC}; return inkFlat;`),
    ).not.toThrow();
  });
});
