import { describe, expect, it } from "bun:test";
import {
  DRAWN_PIECE_ID,
  STRIP_DEPTHS,
  drawPieceInputSchema,
  DRAWN_FAMILIES,
  drawFamily,
  drawPrompt,
  drawStyle,
  drawStripPrompt,
  paperstagePieceMetadataSchema,
} from "../src";

describe("drawing a piece", () => {
  it("draws in its stage's family: cut paper, print or flat, one ink as cut paper", () => {
    expect([...DRAWN_FAMILIES]).toEqual(["cut-paper", "print", "flat"]);
    for (const stage of [
      "paper",
      "night",
      "dusk",
      "theatre",
      "noir",
      "cyanotype",
      "brand-x",
    ])
      expect(drawFamily(stage)).toBe("cut-paper");
    expect(drawFamily("riso")).toBe("print");
    expect(drawFamily("grocer")).toBe("print");
    expect(drawFamily("flat")).toBe("flat");
    expect(drawFamily("site")).toBe("flat");
  });

  it("draws one style per family: every stage in a family asks for the same drawing, but Theatre", () => {
    const kite = (stage: string): string => drawPrompt(stage, "a kite");
    for (const stage of ["night", "dusk", "noir", "cyanotype"])
      expect(kite(stage)).toBe(kite("paper"));
    expect(kite("grocer")).toBe(kite("riso"));
    expect(kite("site")).toBe(kite("flat"));
    expect(
      new Set([kite("paper"), kite("theatre"), kite("riso"), kite("flat")])
        .size,
    ).toBe(4);
  });

  it("draws Theatre's pieces in its own indigo palette, still as cut paper", () => {
    expect(drawStyle("theatre")).toBe("theatre");
    expect(drawFamily("theatre")).toBe("cut-paper");
    expect(drawStyle("paper")).toBe("cut-paper");
    expect(drawStyle("riso")).toBe("print");
    expect(drawStyle("noir")).toBe("cut-paper");
    for (const prompt of [
      drawPrompt("theatre", "a kite"),
      drawStripPrompt("theatre", "far", "hills"),
    ]) {
      expect(prompt).toContain("cut from paper");
      expect(prompt).toContain("#1F1B3D");
      expect(prompt).toContain("#E2553A");
      expect(prompt).not.toContain("#1D1611");
    }
  });

  it("draws flat as a few solid tones, with no texture or gradients", () => {
    const prompt = drawPrompt("flat", "a kite");
    expect(prompt).toContain("solid");
    expect(prompt).toContain("no texture");
    expect(prompt).toContain("no gradients");
    expect(prompt).not.toContain("paper grain");
    expect(prompt).toContain("#00FF00");
  });

  it("records the family a piece was drawn in", () => {
    const base = {
      mediaType: "image/webp",
      format: "webp",
      width: 1,
      height: 1,
    };
    expect(
      paperstagePieceMetadataSchema.parse({ ...base, family: "print" }),
    ).toMatchObject({ family: "print" });
    expect(
      paperstagePieceMetadataSchema.safeParse({ ...base, family: "one-ink" })
        .success,
    ).toBe(false);
  });

  it("draws in the stage's material and palette, then what was asked", () => {
    const prompt = drawPrompt("riso", "  a lighthouse in a storm ");
    expect(prompt).toContain("risograph");
    expect(prompt).toContain("#FF48B0");
    expect(prompt).toContain("#00FF00");
    expect(prompt.endsWith("The piece: a lighthouse in a storm")).toBe(true);
  });

  it("draws a stage it has no style for as cut paper on the green", () => {
    const prompt = drawPrompt("brand-x", "a kite");
    expect(prompt).toContain("cut from paper");
    expect(prompt).toContain("#00FF00");
  });

  it("takes only its own ids and a short description", () => {
    expect(DRAWN_PIECE_ID.test("drawn-a1b2c3d4e5f6")).toBe(true);
    expect(DRAWN_PIECE_ID.test("landscape-moon")).toBe(false);
    expect(
      drawPieceInputSchema.safeParse({
        id: "drawn-a1b2c3d4e5f6",
        prompt: "x".repeat(301),
        stage: "night",
      }).success,
    ).toBe(false);
  });
});

describe("drawing a layer of scenery", () => {
  const BASE = {
    id: "drawn-a1b2c3d4e5f6",
    prompt: "rolling hills",
    stage: "theatre",
  };

  it("is a piece unless asked for a strip, and a strip stands at a depth", () => {
    expect(drawPieceInputSchema.parse(BASE)).toMatchObject({ kind: "piece" });
    expect(
      drawPieceInputSchema.parse({ ...BASE, kind: "strip", depth: "far" }),
    ).toMatchObject({ kind: "strip", depth: "far" });
    for (const depth of STRIP_DEPTHS)
      expect(
        drawPieceInputSchema.safeParse({ ...BASE, kind: "strip", depth })
          .success,
      ).toBe(true);
  });

  it("refuses a strip with no depth or a depth it does not know, and a piece with one", () => {
    expect(
      drawPieceInputSchema.safeParse({ ...BASE, kind: "strip" }).success,
    ).toBe(false);
    expect(
      drawPieceInputSchema.safeParse({
        ...BASE,
        kind: "strip",
        depth: "behind",
      }).success,
    ).toBe(false);
    expect(
      drawPieceInputSchema.safeParse({ ...BASE, kind: "piece", depth: "far" })
        .success,
    ).toBe(false);
    expect(
      drawPieceInputSchema.safeParse({ ...BASE, kind: "backdrop" }).success,
    ).toBe(false);
  });

  it("asks for a full-width strip with a straight bottom on the green, in the stage style's palette", () => {
    const prompt = drawStripPrompt("theatre", "far", " a mountain range ");
    expect(prompt).toContain("full width");
    expect(prompt).toContain("perfectly straight");
    expect(prompt).toContain("#00FF00");
    expect(prompt).toContain("cut from paper");
    expect(drawStripPrompt("night", "far", "a mountain range")).toBe(
      drawStripPrompt("paper", "far", "a mountain range"),
    );
    expect(drawStripPrompt("flat", "far", "a mountain range")).toContain(
      "solid",
    );
    expect(prompt.endsWith("The scenery: a mountain range")).toBe(true);
    expect(drawStripPrompt("theatre", "front", "grass")).not.toBe(
      drawStripPrompt("theatre", "far", "grass"),
    );
  });
});
