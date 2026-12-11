import { describe, expect, it } from "bun:test";
import { DRAWN_FAMILIES } from "../src/pieces";
import {
  familyDrawingFrom,
  familyDrawingId,
  familyDrawingUrl,
  pictureFamily,
  redrawPieceInputSchema,
  redrawPrompt,
  resolveFamilyImages,
} from "../src/drawings";

describe("a piece's drawing in another family", () => {
  it("is named for the piece and the family, and read back from its name", () => {
    expect(familyDrawingId("org-tree", "print")).toBe("org-tree--print");
    expect(familyDrawingId("drawn-a1b2c3d4e5f6", "flat")).toBe(
      "drawn-a1b2c3d4e5f6--flat",
    );
    expect(familyDrawingFrom("org-tree--cut-paper")).toEqual({
      from: "org-tree",
      family: "cut-paper",
    });
    expect(familyDrawingFrom("org-tree")).toBeUndefined();
    expect(familyDrawingFrom("org-tree--noir")).toBeUndefined();
  });

  it("is served as WebP, or as SVG when flat", () => {
    expect(familyDrawingUrl("org-tree--print")).toBe(
      "/paperstage/drawn/org-tree--print.webp",
    );
    expect(familyDrawingUrl("org-tree--flat")).toBe(
      "/paperstage/drawn/org-tree--flat.svg",
    );
  });

  it("is asked for by a piece and a family that has drawings of its own", () => {
    expect(
      redrawPieceInputSchema.safeParse({ from: "org-tree", family: "flat" })
        .success,
    ).toBe(true);
    expect(
      redrawPieceInputSchema.safeParse({ from: "org-tree", family: "one-ink" })
        .success,
    ).toBe(false);
    expect(
      redrawPieceInputSchema.safeParse({ from: "../x", family: "print" })
        .success,
    ).toBe(false);
    // A drawing is never redrawn from another drawing.
    expect(
      redrawPieceInputSchema.safeParse({
        from: "org-tree--print",
        family: "flat",
      }).success,
    ).toBe(false);
    expect(DRAWN_FAMILIES).toEqual(["cut-paper", "print", "flat"]);
  });
});

describe("the redraw prompt", () => {
  it("keeps the piece and changes only its technique, on the green ground", () => {
    const prompt = redrawPrompt("print");
    expect(prompt).toStartWith(
      "Redraw this exact piece in a different technique. Keep the subject, its pose, proportions, silhouette and composition identical",
    );
    expect(prompt).toContain("risograph");
    expect(prompt).toContain("chroma-green background (#00FF00)");
  });

  it("asks a flat drawing for exactly the four tones it is traced in", () => {
    const prompt = redrawPrompt("flat");
    for (const tone of ["#18132A", "#5B556B", "#B8410C", "#E8D8BC"])
      expect(prompt).toContain(tone);
    expect(prompt).toContain("no gradients");
  });
});

describe("pictures on a stage", () => {
  it("are of the family of the stage they were drawn for; a one-ink stage's are cut paper", () => {
    expect(pictureFamily("riso")).toBe("print");
    expect(pictureFamily("site")).toBe("flat");
    expect(pictureFamily("noir")).toBe("cut-paper");
    expect(pictureFamily(undefined)).toBe("cut-paper");
    expect(pictureFamily("rizom")).toBe("cut-paper");
  });

  it("show each piece's drawing for the stage's family where it has one, else the piece", () => {
    const images = {
      "org-tree": "/images/org-tree.png",
      bin: "/images/bin.png",
    };
    const drawings = {
      "org-tree": { print: "/paperstage/drawn/org-tree--print.webp" },
    };
    expect(resolveFamilyImages(images, drawings, "riso")).toEqual({
      "org-tree": "/paperstage/drawn/org-tree--print.webp",
      bin: "/images/bin.png",
    });
    expect(resolveFamilyImages(images, drawings, "paper")).toEqual(images);
    // One ink keeps the cut-paper pictures, which its own ink recolors.
    expect(resolveFamilyImages(images, drawings, "noir")).toEqual(images);
  });
});
