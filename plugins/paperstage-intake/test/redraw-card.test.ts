import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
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

  it("knows each stage's family: one ink keeps its pictures", () => {
    const { familyOf, ONE_INK } = new Function(
      `${REDRAW_LOGIC}; return { familyOf, ONE_INK };`,
    )();
    expect(familyOf("paper")).toBe("cut-paper");
    expect(familyOf("riso")).toBe("print");
    expect(familyOf("flat")).toBe("flat");
    expect(ONE_INK).toEqual(["noir", "cyanotype"]);
  });

  it("reads the pictures' families, asks for drawings, and colors flat ones", () => {
    expect(EDITOR_SCRIPT).toContain("/paperstage/drawings?ids=");
    expect(EDITOR_SCRIPT).toContain('fetch("/paperstage/redraw"');
    expect(EDITOR_SCRIPT).toContain("inkFlat(stage)");
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});
