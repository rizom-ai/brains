import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioChrome } from "./studio-chrome";
import { StudioPageHead } from "./studio-page-head";

let windowInstance: Window;
let restoreGlobals: RestoreGlobals;
let root: Root;

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
  });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  windowInstance.close();
  restoreGlobals();
});

function page(withHead: boolean, onBack: () => void = (): void => {}): void {
  root.render(
    createElement(
      Fragment,
      null,
      createElement(StudioChrome, { contextLabel: "Agents" }),
      withHead
        ? createElement(StudioPageHead, {
            model: {
              title: "Fieldwork Collective",
              access: { kind: "session", label: "Signed in" },
              totals: [],
            },
            back: { label: "Agents", onBack },
            action: createElement("button", { type: "button" }, "Save changes"),
          })
        : null,
    ),
  );
}

const bar = (): Element | null =>
  document.querySelector("[data-studio-phone-bar]");

// On a phone one bar carries the page: the way back, its name, its action.
describe("the phone top bar", () => {
  it("carries the open page's name, way back and primary action", async () => {
    let backs = 0;
    await act(async () => page(true, () => (backs += 1)));

    expect(bar()?.querySelector("h1")?.textContent).toBe(
      "Fieldwork Collective",
    );
    const back = bar()?.querySelector<HTMLButtonElement>(
      'button[aria-label="Back to Agents"]',
    );
    expect(back).not.toBeNull();
    await act(async () => back?.click());
    expect(backs).toBe(1);
    expect(
      document.querySelector("[data-studio-phone-action]")?.textContent,
    ).toBe("Save changes");
  });

  it("names the place when no page claims it, and lets go when the page closes", async () => {
    await act(async () => page(true));
    await act(async () => page(false));

    expect(bar()?.querySelector("h1")).toBeNull();
    expect(bar()?.textContent).toContain("Agents");
    expect(document.querySelector("[data-studio-phone-action]")).toBeNull();
  });
});
