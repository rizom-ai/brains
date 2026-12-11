/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Window } from "happy-dom";
import { OperatorViewRenderer } from "@brains/operator-view-react";
import type { RuntimeStudioOperatorPanelBlock } from "@brains/sdk/internal/service-runtime";

function render(
  block: Extract<RuntimeStudioOperatorPanelBlock, { type: "list" }>,
): Window["document"] {
  const window = new Window();
  window.document.body.innerHTML = renderToStaticMarkup(
    <OperatorViewRenderer
      data={{ view: { blocks: [block] } }}
      onAction={async () => undefined}
      onOpenEntity={() => undefined}
    />,
  );
  return window.document;
}

test("a gallery leads each card with its picture, and keeps its actions in view", () => {
  const doc = render({
    type: "list",
    id: "pieces",
    empty: "Nothing drawn yet.",
    presentation: "gallery",
    items: [
      {
        id: "drawn-a",
        title: "A lighthouse",
        metadata: ["Night", "In Lighthouses"],
        picture: { src: "/paperstage/drawn/drawn-a.webp", alt: "A lighthouse" },
        actions: [
          { actionId: "hide", label: "Hide", input: { id: "drawn-a" } },
          { actionId: "pin", label: "Pin", input: { id: "drawn-a" } },
        ],
      },
      { id: "drawn-b", title: "A kite" },
    ],
  });
  const cards = [...doc.querySelectorAll("[data-gallery-card]")];
  expect(cards).toHaveLength(2);
  const picture = cards[0]?.querySelector("img");
  expect(picture?.getAttribute("src")).toBe("/paperstage/drawn/drawn-a.webp");
  expect(picture?.getAttribute("alt")).toBe("A lighthouse");
  expect(picture?.getAttribute("loading")).toBe("lazy");
  expect(cards[0]?.textContent).toContain("A lighthouse");
  expect(cards[0]?.textContent).toContain("In Lighthouses");
  // Both actions show on the card, not folded into a menu.
  const buttons = [...(cards[0]?.querySelectorAll("button") ?? [])].map(
    (button) => button.textContent,
  );
  expect(buttons).toEqual(["Hide", "Pin"]);
  expect(cards[1]?.querySelector("img")).toBeNull();
});
