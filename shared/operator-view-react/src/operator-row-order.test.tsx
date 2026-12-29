/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { renderToStaticMarkup } from "react-dom/server";
import type { RuntimeStudioWorkspaceData } from "@brains/sdk/internal/service-runtime";
import { operatorViewStylexCSS } from "@brains/operator-view-react";
import { OperatorViewRenderer } from "./operator-view-renderer";
import { OperatorTextLink } from "./operator-record";

const row = (
  badgePlacement?: "trailing" | "copy",
): RuntimeStudioWorkspaceData => ({
  view: {
    blocks: [
      {
        type: "list",
        id: "act-now",
        empty: "None.",
        items: [
          {
            id: "fund-1",
            title: "Ask whether a late entry is accepted",
            metadata: ["Civic Data Challenge", "call"],
            badges: [
              { label: "deadline 30 Nov · 12 days late", tone: "error" },
            ],
            ...(badgePlacement ? { badgePlacement } : {}),
            links: [
              {
                label: "Open",
                target: {
                  kind: "entity",
                  entityType: "opportunity",
                  id: "fund-1",
                },
              },
            ],
            actionsLabel: "More",
            leadActions: 1,
            actions: [
              { actionId: "done", label: "Done…", input: { id: "fund-1" } },
              { actionId: "pass", label: "Pass…", input: { id: "fund-1" } },
            ],
          },
        ],
      },
    ],
  },
});

type HappyElement = NonNullable<
  ReturnType<Window["document"]["querySelector"]>
>;

function parts(data: RuntimeStudioWorkspaceData): {
  window: Window;
  trailing: HappyElement;
  copy: HappyElement;
} {
  const window = new Window();
  const doc = window.document;
  doc.head.innerHTML = `<style>${operatorViewStylexCSS}</style>`;
  doc.body.innerHTML = renderToStaticMarkup(
    <OperatorViewRenderer
      data={data}
      onAction={async () => ({})}
      onOpenEntity={() => {}}
    />,
  );
  const trailing = doc.querySelector("[data-record-trailing]");
  const copy = doc.querySelector("li strong")?.parentElement;
  if (!trailing || !copy) throw new Error("Row structure missing");
  return { window, trailing, copy };
}

// Reading order across the row's side: the moves, then where to go.
const sideText = (trailing: HappyElement): string[] =>
  [...trailing.querySelectorAll("[data-record-badge], button, summary, a")]
    // A menu reads as its trigger; what it holds is not on the row.
    .filter(
      (element) =>
        element.tagName === "SUMMARY" || element.closest("details") === null,
    )
    .map((element) => element.textContent.trim())
    .filter((text, index, all) => text !== "" && all.indexOf(text) === index);

test("a row's moves come before its links, and the links are last", () => {
  const { trailing } = parts(row());
  expect(sideText(trailing)).toEqual([
    "deadline 30 Nov · 12 days late",
    "Done…",
    "More",
    "Open",
  ]);
});

test("a row can keep its toned badges under its copy, as its fact", () => {
  const { trailing, copy } = parts(row("copy"));
  expect(copy.textContent).toContain("deadline 30 Nov · 12 days late");
  expect(
    copy.querySelector("[data-record-badge]")?.getAttribute("data-tone"),
  ).toBe("error");
  expect(sideText(trailing)).toEqual(["Done…", "More", "Open"]);
});

test("beside a row's moves, its links are the quietest thing on it", () => {
  const { trailing } = parts(row("copy"));
  const open = [...trailing.querySelectorAll("a, button")].find(
    (link) => link.textContent.trim() === "Open",
  );
  const quiet = new Window().document;
  quiet.body.innerHTML = renderToStaticMarkup(
    <OperatorTextLink emphasis="quiet" onClick={() => {}}>
      Open
    </OperatorTextLink>,
  );
  expect(open?.className).toBe(quiet.querySelector("button")?.className);
});
