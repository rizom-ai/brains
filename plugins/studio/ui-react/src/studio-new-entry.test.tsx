/** @jsxImportSource react */
import type { EntityStarter } from "@brains/contracts";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioNewEntry } from "./studio-new-entry";

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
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

const starters: EntityStarter[] = [
  {
    id: "contact",
    label: "Contact form — messages to you",
    description: "A name, an email and a message.",
    fields: {},
  },
  {
    id: "quiz",
    label: "Quiz — scored questions with results",
    description: "Two scored questions.",
    fields: {},
  },
];

async function mount(
  offered: EntityStarter[] | undefined,
  created: Array<string | undefined>,
): Promise<HTMLButtonElement> {
  await act(async () =>
    root.render(
      createElement(StudioNewEntry, {
        entryLabel: "form",
        starters: offered,
        disabled: false,
        onCreate: (starter?: string) => {
          created.push(starter);
        },
      }),
    ),
  );
  const button = document.querySelector<HTMLButtonElement>(
    "[data-studio-library-new]",
  );
  if (!button) throw new Error("No New button");
  return button;
}

function choices(): string[] {
  return [...document.querySelectorAll('[role="menuitem"]')].map((item) =>
    item.textContent.trim(),
  );
}

it("creates an empty entry straight away when the type has no starters", async () => {
  const created: Array<string | undefined> = [];
  const button = await mount(undefined, created);
  expect(button.textContent).toBe("New form");
  expect(button.getAttribute("aria-haspopup")).toBeNull();
  await act(async () => button.click());
  expect(created).toEqual([undefined]);
  expect(document.querySelector('[role="menu"]')).toBeNull();
});

it("offers the type's starters and an empty entry, and opens the one chosen", async () => {
  const created: Array<string | undefined> = [];
  const button = await mount(starters, created);
  expect(button.getAttribute("aria-haspopup")).toBe("menu");
  expect(button.getAttribute("aria-expanded")).toBe("false");
  await act(async () => button.click());
  expect(button.getAttribute("aria-expanded")).toBe("true");
  expect(created).toEqual([]);
  expect(choices()).toEqual([
    "Contact form — messages to youA name, an email and a message.",
    "Quiz — scored questions with resultsTwo scored questions.",
    "Empty formStart from nothing and fill in every field.",
  ]);
  const quiz = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
  ][1];
  await act(async () => quiz?.click());
  expect(created).toEqual(["quiz"]);
  expect(document.querySelector('[role="menu"]')).toBeNull();

  await act(async () => button.click());
  const empty = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
  ][2];
  await act(async () => empty?.click());
  expect(created).toEqual(["quiz", undefined]);
});

it("closes on Escape, handing focus back to New", async () => {
  const button = await mount(starters, []);
  await act(async () => button.click());
  const menu = document.querySelector('[role="menu"]');
  expect(document.activeElement?.getAttribute("role")).toBe("menuitem");
  await act(async () =>
    menu?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    ),
  );
  expect(document.querySelector('[role="menu"]')).toBeNull();
  expect(document.activeElement).toBe(button);
});
