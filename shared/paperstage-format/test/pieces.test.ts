import { describe, expect, it } from "bun:test";
import { DRAWN_PIECE_ID, drawPieceInputSchema, drawPrompt } from "../src";

describe("drawing a piece", () => {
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
