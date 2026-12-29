/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Window } from "happy-dom";
import { installDomGlobals } from "@brains/test-utils";
import type { RuntimeStudioWorkspaceData } from "@brains/sdk/internal/service-runtime";
import { OperatorViewRenderer } from "@brains/operator-view-react";

// On a phone an open item is a screen of its own: the list's filters, counts
// and pager around it step aside, not only the list.
function data(open: boolean): RuntimeStudioWorkspaceData {
  return {
    view: {
      title: "Inbox",
      blocks: [
        {
          type: "query",
          id: "filters",
          controls: [],
          pagination: { offset: 0, limit: 10, total: 30 },
        },
        {
          type: "detail",
          id: "inbox-detail",
          queryKey: "selected",
          empty: "Select an item.",
          master: {
            type: "list",
            id: "items",
            empty: "Nothing.",
            items: [
              {
                id: "one",
                title: "One",
                link: { kind: "detail", itemId: "one" },
              },
            ],
          },
          ...(open
            ? {
                open: {
                  forId: "one",
                  title: "One",
                  blocks: [{ type: "text", text: "Hello." }],
                },
              }
            : {}),
        },
      ],
    },
  };
}

test("an open item has the page to itself on a narrow screen", async () => {
  const window = new Window();
  const restoreGlobals = installDomGlobals(window, { Event: window.Event });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const render = (open: boolean): Promise<void> =>
    act(async () =>
      root.render(
        <OperatorViewRenderer
          data={data(open)}
          query={open ? { selected: "one" } : {}}
          onQueryChange={() => {}}
          onAction={async () => ({})}
          onOpenEntity={() => {}}
        />,
      ),
    );
  try {
    const filters = (): Element | null =>
      container.querySelector('[data-block="query"]');
    const detail = (): Element | null =>
      container.querySelector('section[data-block="detail"]');
    await render(false);
    expect(filters()?.getAttribute("data-beside-open-item")).toBeNull();
    await render(true);
    expect(filters()?.getAttribute("data-beside-open-item")).toBe("");
    expect(detail()?.getAttribute("data-beside-open-item")).toBeNull();
    await render(false);
    expect(filters()?.getAttribute("data-beside-open-item")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    restoreGlobals();
    window.close();
  }
});

test("an open item that is read again leaves the focus where it is", async () => {
  const window = new Window();
  const restoreGlobals = installDomGlobals(window, { Event: window.Event });
  const container = document.createElement("div");
  const beside = document.createElement("textarea");
  document.body.append(container, beside);
  const root = createRoot(container);
  const render = (): Promise<void> =>
    act(async () =>
      root.render(
        <OperatorViewRenderer
          data={data(true)}
          query={{ selected: "one" }}
          onQueryChange={() => {}}
          onAction={async () => ({})}
          onOpenEntity={() => {}}
        />,
      ),
    );
  try {
    await render();
    expect(document.activeElement?.textContent).toBe("One");
    beside.focus();
    await render();
    expect(document.activeElement === beside).toBe(true);
  } finally {
    await act(async () => root.unmount());
    restoreGlobals();
    window.close();
  }
});

test("a tab that holds the open item stays, with the item in it", async () => {
  const window = new Window();
  const restoreGlobals = installDomGlobals(window, { Event: window.Event });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () =>
      root.render(
        <OperatorViewRenderer
          data={{
            view: {
              title: "Administration",
              blocks: [
                {
                  type: "query",
                  id: "filters",
                  controls: [],
                  pagination: { offset: 0, limit: 10, total: 30 },
                },
                {
                  type: "tabs",
                  id: "areas",
                  label: "Areas",
                  defaultTab: "people",
                  tabs: [
                    {
                      id: "people",
                      label: "People",
                      blocks: [
                        {
                          type: "detail",
                          id: "people-detail",
                          queryKey: "selected",
                          empty: "Select a person.",
                          master: {
                            type: "list",
                            id: "people",
                            empty: "Nobody.",
                            items: [
                              {
                                id: "one",
                                title: "One",
                                link: { kind: "detail", itemId: "one" },
                              },
                            ],
                          },
                          open: {
                            forId: "one",
                            title: "One",
                            blocks: [{ type: "text", text: "Hello." }],
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          }}
          query={{ selected: "one" }}
          onQueryChange={() => {}}
          onAction={async () => ({})}
          onOpenEntity={() => {}}
        />,
      ),
    );
    expect(
      container
        .querySelector('section[data-block="tabs"]')
        ?.getAttribute("data-beside-open-item"),
    ).toBeNull();
    expect(
      container
        .querySelector('[data-block="query"]')
        ?.getAttribute("data-beside-open-item"),
    ).toBe("");
  } finally {
    await act(async () => root.unmount());
    restoreGlobals();
    window.close();
  }
});
