/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Window } from "happy-dom";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { OperatorViewRenderer } from "./operator-view-renderer";
import { CSS_COMPONENTS } from "./operator-view-host";
import type { RuntimeStudioOperatorPanelBlock } from "@brains/sdk/internal/service-runtime";

type MatrixCell = Extract<
  RuntimeStudioOperatorPanelBlock,
  { type: "matrix" }
>["cells"][number];

/*
 * A matrix card reads top down: its title, what it is, the date or state
 * that matters, where it came from; then its own link and its moves on one
 * line at the foot, the same in every column.
 */
describe("OperatorViewRenderer matrix cards", () => {
  let restoreGlobals: RestoreGlobals;
  let windowInstance: Window;
  let root: Root;
  let container: HTMLElement;

  beforeEach(async () => {
    windowInstance = new Window({
      url: "https://brain.test/studio/workspaces/board",
    });
    restoreGlobals = installDomGlobals(windowInstance, {
      Event: windowInstance.Event,
      MutationObserver: windowInstance.MutationObserver,
      NodeFilter: windowInstance.NodeFilter,
      CustomEvent: windowInstance.CustomEvent,
      getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
      requestAnimationFrame:
        windowInstance.requestAnimationFrame.bind(windowInstance),
      cancelAnimationFrame:
        windowInstance.cancelAnimationFrame.bind(windowInstance),
    });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await render(false);
  });

  async function render(
    compactMatrix: boolean,
    done: Partial<MatrixCell> = {},
    matrixColumn?: { saved: string | null; save: (id: string | null) => void },
  ): Promise<void> {
    await act(async () =>
      root.render(
        <OperatorViewRenderer
          components={{ ...CSS_COMPONENTS, compactMatrix, matrixColumn }}
          data={{
            view: {
              blocks: [
                {
                  type: "matrix",
                  id: "board",
                  columns: 2,
                  cells: [
                    {
                      id: "drafting",
                      label: "Drafting",
                      empty: "Nothing being written.",
                      items: [
                        {
                          id: "kestrel",
                          title: "Kestrel Digital Heritage call",
                          metadata: ["call", "Kestrel Fund", "€60k"],
                          badges: [
                            {
                              label: "deadline 8 Dec · 3 days late",
                              tone: "error",
                            },
                          ],
                          links: [
                            {
                              label: "Open in editor",
                              target: {
                                kind: "entity",
                                entityType: "note",
                                id: "k",
                              },
                            },
                            {
                              label: "from Kestrel newsletter",
                              target: {
                                kind: "entity",
                                entityType: "mail",
                                id: "m",
                              },
                            },
                          ],
                          actionsLabel: "Move",
                          actions: [
                            {
                              actionId: "back",
                              label: "Back to in",
                              input: { id: "kestrel" },
                            },
                            {
                              actionId: "lose",
                              label: "Lost",
                              input: { id: "kestrel" },
                            },
                          ],
                        },
                      ],
                    },
                    {
                      id: "done",
                      label: "Done",
                      empty: "Nothing finished.",
                      items: [],
                      ...done,
                    },
                  ],
                },
              ],
            },
          }}
          onAction={async () => ({})}
          onOpenEntity={() => {}}
          onLaunch={() => {}}
          query={{}}
          onQueryChange={() => {}}
        />,
      ),
    );
  }

  afterEach(async () => {
    await act(async () => root.unmount());
    await windowInstance.happyDOM.abort();
    windowInstance.close();
    restoreGlobals();
  });

  const card = (): HTMLElement => {
    const row = container.querySelector<HTMLElement>(
      'li[data-row-id="kestrel"]',
    );
    if (!row) throw new Error("Expected the card");
    return row;
  };
  const foot = (): HTMLElement => {
    const trailing = card().querySelector<HTMLElement>(
      '[data-record-trailing="true"]',
    );
    if (!trailing) throw new Error("Expected the card's foot");
    return trailing;
  };

  it("puts the card's badges under what it is, not among its controls", () => {
    const badge = card().querySelector('[data-record-badge="true"]');
    expect(badge?.textContent).toBe("deadline 8 Dec · 3 days late");
    expect(badge?.getAttribute("data-tone")).toBe("error");
    expect(foot().querySelector('[data-record-badge="true"]')).toBeNull();
  });

  it("keeps its own link and its moves together at the foot", () => {
    expect(foot().textContent).toContain("Open in editor");
    expect(foot().textContent).toContain("Move");
    expect(foot().textContent).not.toContain("from Kestrel newsletter");
  });

  it("names where it came from on a line of its own above the foot", () => {
    const source = Array.from(card().querySelectorAll("a, button")).find(
      (link) => link.textContent === "from Kestrel newsletter",
    );
    expect(source).toBeDefined();
    expect(source?.closest('[data-record-trailing="true"]')).toBeNull();
  });

  it("filters compact cards by column and restores the full grid when space returns", async () => {
    const filters = (): HTMLButtonElement[] => [
      ...container.querySelectorAll<HTMLButtonElement>(
        '[aria-label="Filter by column"] button',
      ),
    ];
    const visible = (): string[] =>
      [
        ...container.querySelectorAll("[data-matrix-cell]:not([hidden]) h3"),
      ].map((h) => h.textContent);
    expect(filters()).toHaveLength(0);
    await render(true);
    expect(filters().map((button) => button.textContent)).toEqual([
      "All1",
      "Drafting1",
      "Done0",
    ]);
    expect(foot().textContent).toContain("from Kestrel newsletter");
    await act(async () => filters()[2]?.click());
    expect(visible()).toEqual(["Done"]);
    expect(filters()[2]?.getAttribute("aria-pressed")).toBe("true");
    await render(false);
    expect(visible()).toEqual(["Drafting", "Done"]);
    await render(true);
    expect(visible()).toEqual(["Done"]);
    await act(async () => filters()[0]?.click());
    expect(visible()).toEqual(["Drafting", "Done"]);
  });

  it("restores only a present column, and lets the host remember All", async () => {
    const chosen: (string | null)[] = [];
    for (const saved of ["done", "gone"]) {
      await act(async () => root.render(null));
      await render(true, {}, { saved, save: (id) => chosen.push(id) });
      const group = container.querySelector('[aria-label="Filter by column"]');
      expect(group?.querySelector('[aria-pressed="true"]')?.textContent).toBe(
        saved === "done" ? "Done0" : "All1",
      );
      await act(async () => group?.querySelector("button")?.click());
    }
    expect(chosen).toEqual([null, null]);
  });

  it("says how many a column holds where it shows fewer, and where the rest are", async () => {
    const heading = (): string | undefined =>
      container.querySelectorAll("[data-matrix-cell] h3")[1]?.textContent;
    await render(false, {
      count: 27,
      more: {
        label: "All 27 cards",
        target: { kind: "query", query: { view: "list", status: "done" } },
      },
    });
    expect(heading()).toBe("Done 27");
    expect(
      [
        ...container.querySelectorAll(
          "[data-matrix-cell]:last-child a, [data-matrix-cell]:last-child button",
        ),
      ].map((link) => link.textContent),
    ).toEqual(["All 27 cards"]);
    await render(true, { count: 27 });
    expect(heading()).toBe("Done");
    expect(
      container.querySelector('[aria-label="Filter by column"]')?.textContent,
    ).toBe("All28Drafting1Done27");
  });

  it("stacks the foot under the copy", () => {
    expect(card().getAttribute("data-record-card")).toBe("true");
  });
});
