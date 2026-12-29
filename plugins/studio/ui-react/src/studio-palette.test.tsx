/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { deferred } from "@brains/utils/deferred";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { untilShown } from "../../test/fixtures/settled";
import { StudioApi } from "./api";
import { openStudioPalette } from "./palette-events";
import type { PaletteCommand } from "./palette-model";
import { StudioApiProvider } from "./studio-api-context";
import { StudioPalette } from "./studio-palette";

let page: Window;
let restore: RestoreGlobals;
let root: Root;

beforeEach(() => {
  page = new Window({ url: "http://brain.test/studio" });
  restore = installDomGlobals(page, {
    HTMLInputElement: page.HTMLInputElement,
    NodeFilter: page.NodeFilter,
    Event: page.Event,
    CustomEvent: page.CustomEvent,
    KeyboardEvent: page.KeyboardEvent,
    MutationObserver: page.MutationObserver,
    ResizeObserver: page.ResizeObserver,
    getComputedStyle: page.getComputedStyle.bind(page),
    requestAnimationFrame: page.requestAnimationFrame.bind(page),
    cancelAnimationFrame: page.cancelAnimationFrame.bind(page),
  });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await page.happyDOM.abort();
  page.close();
  restore();
});

async function mount(
  onCommand: (command: PaletteCommand) => void | Promise<void>,
  allowed: () => boolean = () => true,
): Promise<void> {
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (): Promise<Response> =>
      Response.json({
        groups: !allowed()
          ? []
          : [
              {
                id: "actions",
                label: "Actions",
                items: [
                  {
                    id: "rebuild",
                    title: "Rebuild the site",
                    href: "/studio/site",
                    run: {
                      workspaceId: "site-builder:site",
                      actionId: "rebuild",
                    },
                  },
                ],
              },
            ],
      }),
  });
  await act(async () =>
    root.render(
      createElement(
        StudioApiProvider,
        { api },
        createElement(StudioPalette, {
          types: [],
          hasChat: false,
          openEntry: null,
          onCommand,
        }),
      ),
    ),
  );
}

const palette = (): Element | null =>
  document.querySelector("[data-studio-palette]");
const action = (): HTMLElement | null =>
  document.querySelector('[data-palette-item="actions:rebuild"]');

async function reopen(): Promise<void> {
  await act(async () => openStudioPalette());
  await untilShown(() => action() !== null, "the page's action");
}

async function shortcut(): Promise<void> {
  await act(async () => {
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", ctrlKey: true }),
    );
  });
}

describe("a page's action run from the palette", () => {
  it("closes the palette it was chosen in once it is done", async () => {
    const running = deferred();
    await mount(() => running.promise);
    await reopen();
    await act(async () => action()?.click());
    expect(palette()?.textContent).toContain("Running…");
    await act(async () => running.resolve());
    expect(palette()).toBeNull();
  });

  it("says why it failed", async () => {
    await mount(() => Promise.reject(new Error("The build is busy.")));
    await reopen();
    await act(async () => action()?.click());
    expect(palette()?.textContent).toContain("The build is busy.");
  });

  it("leaves a palette opened since as it is", async () => {
    const running = deferred();
    await mount(() => running.promise);
    await reopen();
    await act(async () => action()?.click());
    await shortcut();
    expect(palette()).toBeNull();
    await reopen();
    await act(async () => running.resolve());
    expect(palette()).not.toBeNull();
    expect(palette()?.textContent).not.toContain("Running…");
  });
});

describe("a change to what the person may open", () => {
  it("takes the last answer away at once and asks again", async () => {
    const access = { allowed: true, refusals: 0 };
    await mount(
      () => undefined,
      () => {
        if (!access.allowed) access.refusals += 1;
        return access.allowed;
      },
    );
    await reopen();
    access.allowed = false;
    await act(async () => {
      window.dispatchEvent(new Event("studio:recheck-access"));
    });
    expect(action()).toBeNull();
    await untilShown(() => access.refusals > 0, "the question asked again");
    expect(action()).toBeNull();
    expect(palette()).not.toBeNull();
  });
});
