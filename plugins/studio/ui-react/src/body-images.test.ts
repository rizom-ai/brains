import { describe, expect, it } from "bun:test";
import { EditorState } from "@codemirror/state";
import {
  imageFiles,
  imageMarkdown,
  imageWordsFromFile,
  insertImages,
} from "./body-images";

describe("images in the writing", () => {
  it("writes an image entry as Markdown the site and the vault both read", () => {
    expect(imageMarkdown({ id: "sensor-wall", alt: "Sensor wall" })).toBe(
      "![Sensor wall](entity://image/sensor-wall)",
    );
    // Brackets in the words would end the image early.
    expect(imageMarkdown({ id: "a b", alt: "Wall [dusk]" })).toBe(
      "![Wall dusk](entity://image/a%20b)",
    );
  });

  it("puts each image on its own line, with the cursor after the last", () => {
    const state = EditorState.create({
      doc: "Before after",
      selection: { anchor: 6 },
    });
    const next = state.update(
      insertImages(state, [
        { id: "one", alt: "One" },
        { id: "two", alt: "Two" },
      ]),
    ).state;
    expect(next.doc.toString()).toBe(
      "Before\n\n![One](entity://image/one)\n\n![Two](entity://image/two)\n\n after",
    );
    expect(
      next.doc.sliceString(
        next.selection.main.head - 2,
        next.selection.main.head,
      ),
    ).toBe("\n\n");
  });

  it("on an empty line, puts the image there", () => {
    const state = EditorState.create({
      doc: "Intro\n\n",
      selection: { anchor: 7 },
    });
    const next = state.update(
      insertImages(state, [{ id: "one", alt: "One" }]),
    ).state;
    expect(next.doc.toString()).toBe("Intro\n\n![One](entity://image/one)\n\n");
  });

  it("takes only image files from what is pasted or dropped", () => {
    const files = [
      new File(["x"], "wall.png", { type: "image/png" }),
      new File(["x"], "notes.txt", { type: "text/plain" }),
    ];
    expect(imageFiles(files).map((file) => file.name)).toEqual(["wall.png"]);
  });

  it("names an uploaded image by its file, as words", () => {
    expect(imageWordsFromFile("sensor-wall_at-dusk.PNG")).toBe(
      "Sensor wall at dusk",
    );
    expect(imageWordsFromFile("IMG_2041.jpg")).toBe("IMG 2041");
  });
});
