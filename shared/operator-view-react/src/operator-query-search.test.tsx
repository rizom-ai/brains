/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Window } from "happy-dom";
import { installDomGlobals } from "@brains/test-utils";
import type { RuntimeStudioOperatorPanelBlock } from "@brains/sdk/internal/service-runtime";
import {
  OperatorViewRenderer,
  operatorViewStylexCSS,
} from "@brains/operator-view-react";

const block: Extract<RuntimeStudioOperatorPanelBlock, { type: "query" }> = {
  type: "query",
  id: "filters",
  search: {
    key: "q",
    label: "Search",
    value: "newsletter",
    placeholder: "What did we decide about…",
  },
  controls: [
    {
      key: "kind",
      label: "Kind",
      value: "decision",
      options: [{ value: "decision", label: "Decisions" }],
    },
  ],
};

test("a query's search is a labeled field that writes the query when it is submitted", async () => {
  const window = new Window({ width: 1440 });
  const restoreGlobals = installDomGlobals(window, {
    getComputedStyle: window.getComputedStyle.bind(window),
    Event: window.Event,
  });
  document.head.innerHTML = `<style>${operatorViewStylexCSS}</style>`;
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const changes: Array<Record<string, string | number | undefined>> = [];
  try {
    await act(async () =>
      root.render(
        <OperatorViewRenderer
          data={{ view: { title: "Memory", blocks: [block] } }}
          query={{ q: "newsletter", kind: "decision", offset: 20 }}
          onQueryChange={(query) => changes.push(query)}
          onAction={async () => ({})}
          onOpenEntity={() => {}}
        />,
      ),
    );
    const form = container.querySelector<HTMLFormElement>(
      'form[role="search"]',
    );
    const input = form?.querySelector<HTMLInputElement>('input[type="search"]');
    if (!form || !input) throw Error("Missing search field");
    expect(input.value).toBe("newsletter");
    expect(input.placeholder).toBe("What did we decide about…");
    expect(input.labels?.[0]?.textContent).toContain("Search");

    // Typing alone asks for nothing; the reader submits when they are done.
    input.value = "sign-up form";
    expect(changes).toEqual([]);

    await act(async () => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    // A new search starts at its first page and keeps the other choices.
    expect(changes).toEqual([
      { q: "sign-up form", kind: "decision", offset: 0 },
    ]);

    await act(async () => {
      const field = container.querySelector<HTMLInputElement>(
        'input[type="search"]',
      );
      if (!field) throw Error("Missing search field");
      field.value = "  ";
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    // An emptied search leaves the query.
    expect(changes.at(-1)).toEqual({ kind: "decision", offset: 0 });
  } finally {
    await act(async () => root.unmount());
    restoreGlobals();
  }
});
