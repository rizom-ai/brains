import { describe, expect, it } from "bun:test";
import { EDITOR_SCRIPT } from "../src/editor";
import { OUTLINE_LOGIC } from "../src/inspector";
import { PLACING_LOGIC, placingHandles } from "../src/placing";

interface Logic {
  nearestPlace(x: number, y: number): string;
  nearestSize(size: string, factor: number): string;
  newPicture(text: string, at: number, actor: string): string;
  placeByKey(place: string, key: string): string;
  sizeByKey(size: string, key: string): string;
}

// The logic as the page runs it: the same text, evaluated.
const logic: Logic = new Function(
  `${OUTLINE_LOGIC}\n${PLACING_LOGIC}; return { nearestPlace, nearestSize, newPicture, placeByKey, sizeByKey };`,
)();

describe("placing a picture by hand", () => {
  it("snaps where it is dropped to the nearest of the nine places", () => {
    expect(logic.nearestPlace(0.1, 0.1)).toBe("top-left");
    expect(logic.nearestPlace(0.5, 0.1)).toBe("top");
    expect(logic.nearestPlace(0.9, 0.2)).toBe("top-right");
    expect(logic.nearestPlace(0.2, 0.5)).toBe("left");
    expect(logic.nearestPlace(0.5, 0.5)).toBe("center");
    expect(logic.nearestPlace(0.8, 0.5)).toBe("right");
    expect(logic.nearestPlace(0.05, 0.95)).toBe("bottom-left");
    expect(logic.nearestPlace(0.5, 0.8)).toBe("bottom");
    expect(logic.nearestPlace(1.2, 1.4)).toBe("bottom-right");
  });

  it("snaps a pulled corner or a pinch to the nearest size", () => {
    expect(logic.nearestSize("m", 1)).toBe("m");
    expect(logic.nearestSize("m", 1.5)).toBe("l");
    expect(logic.nearestSize("m", 2.2)).toBe("xl");
    expect(logic.nearestSize("m", 0.6)).toBe("s");
    expect(logic.nearestSize("m", 0.1)).toBe("xs");
    expect(logic.nearestSize("l", 3)).toBe("full");
    expect(logic.nearestSize("full", 0.5)).toBe("xl");
    // No size said is the middle one.
    expect(logic.nearestSize("", 1.5)).toBe("l");
  });
});

describe("placing a picture by keyboard", () => {
  it("moves it one of the nine places with an arrow key, stopping at the edge", () => {
    expect(logic.placeByKey("center", "ArrowLeft")).toBe("left");
    expect(logic.placeByKey("center", "ArrowUp")).toBe("top");
    expect(logic.placeByKey("left", "ArrowDown")).toBe("bottom-left");
    expect(logic.placeByKey("top", "ArrowRight")).toBe("top-right");
    expect(logic.placeByKey("top-right", "ArrowRight")).toBe("top-right");
    expect(logic.placeByKey("bottom", "ArrowDown")).toBe("bottom");
    // No place said is the middle.
    expect(logic.placeByKey("", "ArrowUp")).toBe("top");
  });

  it("makes it a size bigger with + and smaller with −, within the six", () => {
    expect(logic.sizeByKey("m", "+")).toBe("l");
    expect(logic.sizeByKey("m", "=")).toBe("l");
    expect(logic.sizeByKey("m", "-")).toBe("s");
    expect(logic.sizeByKey("full", "+")).toBe("full");
    expect(logic.sizeByKey("xs", "-")).toBe("xs");
    expect(logic.sizeByKey("", "+")).toBe("l");
  });

  it("frames the picked picture as something to focus and move by key", () => {
    expect(placingHandles()).toMatch(
      /<div class="ps-handles" data-handles tabindex="0" role="group" aria-label="[^"]*arrow keys[^"]*"/,
    );
    expect(EDITOR_SCRIPT).toContain("placeByKey(");
  });
});

describe("a new picture", () => {
  const OUTLINE = [
    "# Title",
    "",
    "## Plain",
    "",
    "Words.",
    "",
    "## The scene",
    "",
    '<!-- .screen: role="context" -->',
    "",
    "More words.",
  ].join("\n");
  const TREE =
    '<!-- .actor: src="org-tree" alt="A tree" place="bottom-left" size="m" enter="grow" keep -->';

  it("leaves with a Plain screen, whatever its set keeps", () => {
    expect(logic.newPicture(OUTLINE, OUTLINE.indexOf("Words."), TREE)).toBe(
      '<!-- .actor: src="org-tree" alt="A tree" place="bottom-left" size="m" enter="grow" -->',
    );
  });

  it("stays on from a screen that sets the scene", () => {
    expect(
      logic.newPicture(OUTLINE, OUTLINE.indexOf("More words."), TREE),
    ).toBe(TREE);
  });

  it("is placed so in the editor", () => {
    expect(EDITOR_SCRIPT).toContain("newPicture(text.value, here(), given)");
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});
