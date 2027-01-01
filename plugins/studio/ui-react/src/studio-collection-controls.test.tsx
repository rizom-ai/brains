/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioCollectionControls } from "./studio-collection-controls";
import {
  studioCollectionQuerySchema,
  type StudioCollectionQuery,
} from "../../src/collection-query";

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    HTMLInputElement: windowInstance.HTMLInputElement,
    Event: windowInstance.Event,
    KeyboardEvent: windowInstance.KeyboardEvent,
  });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

async function mount(
  query: Record<string, unknown>,
  onChange: (next: StudioCollectionQuery) => void,
): Promise<void> {
  await act(async () =>
    root.render(
      createElement(StudioCollectionControls, {
        query: studioCollectionQuerySchema.parse(query),
        fields: [],
        total: 3,
        onChange,
      }),
    ),
  );
}

it("applies a query without a control to press", async () => {
  await mount({ q: "rhizome" }, () => {});
  // Live search: the field is the only control, and it reports what it found.
  const buttons = [...document.querySelectorAll("button")].map((button) =>
    button.textContent.trim(),
  );
  expect(buttons).not.toContain("Search");
  expect(document.querySelector('[aria-label="Search scope"]')).toBeNull();
  expect(document.body.textContent).toContain("3 matches");
});

it("commits a filter from the settled query, never a half-typed one", async () => {
  const committed: StudioCollectionQuery[] = [];
  await mount({ q: "settled" }, (next) => committed.push(next));
  const select = document.querySelector<HTMLSelectElement>("select");
  if (!select) throw new Error("Visibility filter missing");
  await act(async () => {
    select.value = "restricted";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(committed).toHaveLength(1);
  expect(committed[0]).toMatchObject({
    visibility: "restricted",
    q: "settled",
    offset: 0,
  });
});

it("keeps the selected folder when clearing filters and exposes the search scope", async () => {
  const committed: StudioCollectionQuery[] = [];
  await mount({ prefix: ["book-1"], scope: "folder", q: "shared" }, (next) =>
    committed.push(next),
  );
  const whole = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === "Whole collection",
  );
  expect(whole).toBeDefined();
  await act(async () => whole?.click());
  expect(committed[0]).toMatchObject({
    prefix: ["book-1"],
    scope: "collection",
    q: "shared",
    offset: 0,
  });
  const clear = document.querySelector<HTMLButtonElement>(
    '[aria-label="Clear search and filters"]',
  );
  await act(async () => clear?.click());
  expect(committed[1]).toMatchObject({
    prefix: ["book-1"],
    scope: "folder",
    q: "",
    offset: 0,
  });
});

it("dismisses filters with Escape without clearing the query or remounting fields", async () => {
  const changes: StudioCollectionQuery[] = [];
  await mount({ q: "keep this" }, (value) => changes.push(value));
  const details = document.querySelector("details"),
    summary = document.querySelector("summary"),
    select = document.querySelector("select");
  if (!details || !summary || !select) throw Error("Missing filters");
  details.open = true;
  await act(async () => {
    select.focus();
    select.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
      }),
    );
  });
  expect(details.open).toBe(false);
  expect(document.activeElement).toBe(summary);
  expect(document.querySelector("select")).toBe(select);
  expect(changes).toHaveLength(0);
  expect(document.querySelector("input")?.value).toBe("keep this");
});

it("closes filters when keyboard focus leaves their panel", async () => {
  await mount({ q: "keep this" }, () => {});
  const details = document.querySelector("details"),
    select = document.querySelector("select"),
    clear = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Clear search and filters"]',
    );
  if (!details || !select || !clear) throw Error("Missing filters");
  details.open = true;
  await act(async () => {
    select.focus();
    clear.focus();
  });
  expect(details.open).toBe(false);
  expect(document.activeElement).toBe(clear);
});

it("offers one way back out of a filtered collection", async () => {
  await mount({ q: "rhizome" }, () => {});
  const clear = [...document.querySelectorAll("button")].find(
    (button) =>
      button.getAttribute("aria-label") === "Clear search and filters",
  );
  expect(clear).toBeDefined();
  expect(clear?.textContent).toBe("Clear");
});

it("keeps density and paging outside the phone filters, including a single match", async () => {
  const actions: string[] = [];
  const render = async (total: number, loading = false): Promise<void> =>
    act(async () =>
      root.render(
        <StudioCollectionControls
          collectionLabel="Field notes"
          phonePage={{
            label: "Field notes pagination",
            total,
            count: Math.min(25, total),
            offset: 0,
            loading,
            hasNext: total > 25,
            onPrevious: () => actions.push("previous"),
            onNext: () => actions.push("next"),
          }}
          query={studioCollectionQuerySchema.parse({ q: "note" })}
          fields={[]}
          total={total}
          density="comfortable"
          onDensityChange={(density) => actions.push(density)}
          onChange={(query) => actions.push(query.q)}
        />,
      ),
    );
  await render(0, true);
  expect(document.body.textContent).not.toContain("0 matches");
  expect(document.body.textContent).not.toContain("Loading");
  expect(document.querySelector('[aria-label="Compact rows"]')).not.toBeNull();
  await render(54);
  const button = (name: string): HTMLButtonElement => {
    const control = document.querySelector<HTMLButtonElement>(
      `button[aria-label="${name}"]`,
    );
    if (!control) throw Error(`Missing ${name}`);
    return control;
  };
  expect(document.querySelector("input")?.placeholder).toBe(
    "Search field notes",
  );
  expect(document.querySelector("nav")?.textContent).toContain("1–25 of 54");
  expect(button("Previous").disabled).toBe(true);
  await act(async () => button("Next").click());
  await render(1);
  expect(document.querySelector("nav")).toBeNull();
  expect(document.body.textContent).toContain("1 match");
  expect(button("Compact rows").closest("details")).toBeNull();
  await act(async () => button("Compact rows").click());
  await act(async () => button("Clear search and filters").click());
  expect(actions).toEqual(["next", "compact", ""]);
});

it("offers compact rows where rows have more than a title to show", async () => {
  const chosen: Array<"comfortable" | "compact"> = [];
  const render = async (density?: "comfortable" | "compact"): Promise<void> =>
    act(async () =>
      root.render(
        createElement(StudioCollectionControls, {
          query: studioCollectionQuerySchema.parse({}),
          fields: [],
          total: 3,
          onChange: () => {},
          ...(density && {
            density,
            onDensityChange: (next: "comfortable" | "compact") =>
              chosen.push(next),
          }),
        }),
      ),
    );
  await render();
  expect(document.querySelector('[aria-label="Compact rows"]')).toBeNull();
  await render("comfortable");
  const toggle = document.querySelector<HTMLButtonElement>(
    '[aria-label="Compact rows"]',
  );
  expect(toggle?.getAttribute("aria-pressed")).toBe("false");
  await act(async () => toggle?.click());
  expect(chosen).toEqual(["compact"]);
  await render("compact");
  expect(
    document
      .querySelector('[aria-label="Compact rows"]')
      ?.getAttribute("aria-pressed"),
  ).toBe("true");
});

it("keeps the letters typed before the address follows the search", async () => {
  const asked: string[] = [];
  const onChange = (next: StudioCollectionQuery): void => {
    asked.push(next.q);
  };
  const type = (value: string): Promise<void> =>
    act(async () => {
      const input = document.querySelector<HTMLInputElement>(
        'input[aria-label="Search title or content"]',
      );
      if (!input) throw new Error("No search field");
      Object.getOwnPropertyDescriptor(
        windowInstance.HTMLInputElement.prototype,
        "value",
      )?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const pause = (): Promise<void> => act(async () => Bun.sleep(280));
  await mount({}, onChange);
  await type("har");
  await pause();
  await type("harbor");
  await mount({ q: "har" }, onChange);
  expect(
    document.querySelector<HTMLInputElement>(
      'input[aria-label="Search title or content"]',
    )?.value,
  ).toBe("harbor");
  await pause();
  expect(asked).toEqual(["har", "harbor"]);
});
