/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Window } from "happy-dom";
import { installDomGlobals } from "@brains/test-utils";
import type { RuntimeStudioWorkspaceData } from "@brains/sdk/internal/service-runtime";
import {
  OperatorViewRenderer,
  type OperatorOpenDetail,
  type OperatorViewQuery,
} from "@brains/operator-view-react";

// A host with its own bar (Studio on a phone) carries the way back from an
// open item, so the renderer tells it when one opens and how to close it.
function data(open: boolean): RuntimeStudioWorkspaceData {
  return {
    view: {
      title: "Board",
      blocks: [
        {
          type: "detail",
          id: "board-detail",
          queryKey: "card",
          empty: "Select a card.",
          master: {
            type: "list",
            id: "cards",
            empty: "No cards.",
            items: [
              {
                id: "fix-rss",
                title: "Fix RSS",
                link: { kind: "detail", itemId: "fix-rss" },
              },
            ],
          },
          ...(open
            ? {
                open: {
                  forId: "fix-rss",
                  title: "Fix RSS",
                  record: { entityType: "action-item", id: "fix-rss" },
                  blocks: [{ type: "text", text: "Feed is stale." }],
                },
              }
            : {}),
        },
      ],
    },
  };
}

test("tells its host when an item opens, and closes it when asked", async () => {
  const window = new Window();
  const restoreGlobals = installDomGlobals(window, { Event: window.Event });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const told: Array<OperatorOpenDetail | null> = [];
  let query: OperatorViewQuery = { card: "fix-rss" };
  const render = (): Promise<void> =>
    act(async () =>
      root.render(
        <OperatorViewRenderer
          data={data(query["card"] !== undefined)}
          query={query}
          onQueryChange={(next) => {
            query = next;
          }}
          onAction={async () => ({})}
          onOpenEntity={() => {}}
          onDetailChange={(detail) => told.push(detail)}
        />,
      ),
    );
  try {
    await render();
    const opened = told.at(-1);
    expect(opened?.title).toBe("Fix RSS");
    // The record it is, so the host can offer record actions such as Share.
    expect(opened?.record).toEqual({
      entityType: "action-item",
      id: "fix-rss",
    });

    await act(async () => opened?.close());
    expect(query["card"]).toBeUndefined();
    await render();
    expect(told.at(-1)).toBeNull();
  } finally {
    await act(async () => root.unmount());
    await window.happyDOM.close();
    restoreGlobals();
  }
});
