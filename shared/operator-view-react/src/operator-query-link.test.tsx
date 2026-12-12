/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Window } from "happy-dom";
import { installDomGlobals } from "@brains/test-utils";
import type { RuntimeStudioWorkspaceData } from "@brains/sdk/internal/service-runtime";
import { OperatorViewRenderer } from "./operator-view-renderer";
import type { OperatorViewQuery } from "./operator-view-host";

const walk = {
  kind: "query" as const,
  query: { triage: "fund-2", show: null },
};

const data: RuntimeStudioWorkspaceData = {
  view: {
    title: "Agenda",
    blocks: [
      {
        type: "columns",
        id: "body",
        primary: [
          {
            type: "card",
            id: "decide",
            label: "Decide",
            blocks: [
              {
                type: "links",
                id: "decide-more",
                items: [{ label: "Start triage", target: walk }],
              },
              {
                type: "list",
                id: "decide-rows",
                empty: "Nothing to decide.",
                items: [
                  {
                    id: "fund-1",
                    title: "Fund one",
                    links: [{ label: "Skip", target: walk }],
                  },
                ],
              },
            ],
          },
        ],
        aside: [],
      },
    ],
  },
};

async function rendered(start: OperatorViewQuery): Promise<{
  container: HTMLElement;
  asked: OperatorViewQuery[];
  done: () => void;
}> {
  const window = new Window();
  const restoreGlobals = installDomGlobals(window, { Event: window.Event });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const asked: OperatorViewQuery[] = [];
  await act(async () =>
    root.render(
      <OperatorViewRenderer
        data={data}
        query={start}
        onQueryChange={(next) => asked.push(next)}
        onAction={async () => ({})}
        onOpenEntity={() => {}}
      />,
    ),
  );
  return {
    container,
    asked,
    done: (): void => {
      act(() => root.unmount());
      container.remove();
      restoreGlobals();
    },
  };
}

function click(container: HTMLElement, label: string): void {
  const link = [...container.querySelectorAll<HTMLElement>("a, button")].find(
    (element) => element.textContent.trim() === label,
  );
  if (!link) throw new Error(`No ${label} link`);
  act(() => link.click());
}

test("a query link sets its keys on the workspace query and takes out the ones it clears", async () => {
  const { container, asked, done } = await rendered({
    lens: "investment",
    show: "next",
  });
  try {
    click(container, "Start triage");
    expect(asked).toEqual([{ lens: "investment", triage: "fund-2" }]);
    click(container, "Skip");
    expect(asked[1]).toEqual({ lens: "investment", triage: "fund-2" });
  } finally {
    done();
  }
});

test("a row's lead actions show as buttons, and its menu holds the rest", async () => {
  const window = new Window();
  const restoreGlobals = installDomGlobals(window, { Event: window.Event });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const row = (leadActions?: number): RuntimeStudioWorkspaceData => ({
    view: {
      blocks: [
        {
          type: "list",
          id: "next",
          empty: "None.",
          items: [
            {
              id: "fund-1",
              title: "Send the budget",
              actionsLabel: "More",
              ...(leadActions === undefined ? {} : { leadActions }),
              actions: [
                { actionId: "done", label: "Done…", input: { id: "fund-1" } },
                {
                  actionId: "draft",
                  label: "Start drafting",
                  input: { id: "fund-1" },
                },
                { actionId: "pass", label: "Pass…", input: { id: "fund-1" } },
              ],
            },
          ],
        },
      ],
    },
  });
  const outsideMenu = (): string[] =>
    [...container.querySelectorAll("button")]
      .filter((button) => button.closest("details") === null)
      .map((button) => button.textContent.trim());
  const inMenu = (): string[] =>
    [...container.querySelectorAll("details button")].map((button) =>
      button.textContent.trim(),
    );
  const render = (data: RuntimeStudioWorkspaceData): Promise<void> =>
    act(async () =>
      root.render(
        <OperatorViewRenderer
          data={data}
          onAction={async () => ({})}
          onOpenEntity={() => {}}
        />,
      ),
    );
  try {
    await render(row(1));
    expect(outsideMenu()).toEqual(["Done…"]);
    expect(inMenu()).toEqual(["Start drafting", "Pass…"]);
    expect(container.querySelector("summary")?.textContent).toBe("More");
    // Two lead, one left: the last goes in the menu all the same.
    await render(row(2));
    expect(outsideMenu()).toEqual(["Done…", "Start drafting"]);
    expect(inMenu()).toEqual(["Pass…"]);
    // As many lead as there are: no menu.
    await render(row(3));
    expect(outsideMenu()).toEqual(["Done…", "Start drafting", "Pass…"]);
    expect(container.querySelector("details")).toBeNull();
    // Unset, a row of several keeps them all in its menu.
    await render(row());
    expect(outsideMenu()).toEqual([]);
    expect(inMenu()).toEqual(["Done…", "Start drafting", "Pass…"]);
  } finally {
    act(() => root.unmount());
    container.remove();
    restoreGlobals();
  }
});
