import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import { cutoutResponse } from "../src/page";
import { REDRAW_LOGIC } from "../src/redraw-card";
import { PASTE_FORM } from "../src";

describe("drawing a talk's pictures in another family, in the editor", () => {
  it("offers it under the stages in How it looks, with no help line", () => {
    const html = renderEditor(
      formDefinitionSchema.parse(PASTE_FORM.definition),
      {
        token: "t",
      },
    );
    const stages = html.indexOf('class="ps-menu__stages"');
    const card = html.indexOf("data-redraw ");
    expect(stages).toBeGreaterThan(-1);
    expect(card).toBeGreaterThan(stages);
    expect(html).toContain("Keep them");
  });

  it("knows each stage's family", () => {
    const { familyOf } = new Function(
      `${REDRAW_LOGIC}; return { familyOf };`,
    )();
    expect(familyOf("paper")).toBe("cut-paper");
    expect(familyOf("riso")).toBe("print");
    expect(familyOf("flat")).toBe("flat");
    expect(familyOf("site")).toBe("flat");
    expect(familyOf("noir")).toBe("cut-paper");
  });

  it("shows each picture as the stage does: its family's drawing, or inked on one ink", () => {
    type Pictures = (
      look: string,
      pieces: string[],
      served: Record<string, string>,
      families: Record<string, { drawings: Record<string, string> }>,
      cutout: (look: string, id: string) => string,
    ) => Record<string, string>;
    const { picturesFor }: { picturesFor: Pictures } = new Function(
      `${REDRAW_LOGIC}; return { picturesFor };`,
    )();
    const served = { tree: "/images/tree.png", "drawn-a1": "/drawn/a1.webp" };
    const families = {
      tree: { drawings: { print: "/drawn/tree--print.webp" } },
      moon: { drawings: {} },
    };
    const cutout = (look: string, id: string): string =>
      `/cutouts/${look}/${id}.svg`;
    expect(picturesFor("riso", ["moon"], served, families, cutout)).toEqual({
      moon: "/cutouts/riso/moon.svg",
      tree: "/drawn/tree--print.webp",
      "drawn-a1": "/drawn/a1.webp",
    });
    expect(picturesFor("paper", ["moon"], served, families, cutout)).toEqual({
      moon: "/cutouts/paper/moon.svg",
      tree: "/images/tree.png",
      "drawn-a1": "/drawn/a1.webp",
    });
    expect(picturesFor("noir", ["moon"], served, families, cutout)).toEqual({
      moon: "/cutouts/noir/moon.svg",
      tree: "/paperstage/inked/noir/tree.webp",
      "drawn-a1": "/paperstage/inked/noir/drawn-a1.webp",
    });
  });

  it("shows the strip's thumbnails, and finds a picked picture, as the stage shows them", () => {
    expect(EDITOR_SCRIPT).toContain(
      'const thumbOf = (src) => stageImages(named())[src] || "";',
    );
    expect(EDITOR_SCRIPT).toContain("shownIds.get(address)");
  });

  it("asks for a redraw from the stage it is on", () => {
    expect(EDITOR_SCRIPT).toContain(
      "JSON.stringify({ ids, family, stage: named() })",
    );
  });

  it("serves the built-in pieces in the flat tones for a flat stage", async () => {
    const served = cutoutResponse("cutouts/flat/landscape-moon.svg");
    expect(served?.status).toBe(200);
    expect(await served?.text()).toContain("var(--ps-flat-light");
    expect(cutoutResponse("cutouts/plain/landscape-moon.svg")).toBeNull();
  });

  it("reads the pictures' families, asks for drawings, and colors flat ones", () => {
    expect(EDITOR_SCRIPT).toContain("/paperstage/drawings?ids=");
    expect(EDITOR_SCRIPT).toContain('fetch("/paperstage/redraw"');
    expect(EDITOR_SCRIPT).toContain("inkFlat(stage)");
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});
