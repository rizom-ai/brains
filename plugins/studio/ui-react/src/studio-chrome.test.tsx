import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { UnsentMarks } from "./chat-marks-unsent";
import { StudioChrome } from "./studio-chrome";
import { studioShortcut } from "./ui-utils";
import { getStudioRouterBasePath } from "./studio-router";
import {
  OPEN_STUDIO_ASK_EVENT,
  OPEN_STUDIO_PALETTE_EVENT,
} from "./palette-events";

let windowInstance: Window;
let restoreGlobals: RestoreGlobals;
let root: Root;

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
    KeyboardEvent: windowInstance.KeyboardEvent,
    MutationObserver: windowInstance.MutationObserver,
    ResizeObserver: windowInstance.ResizeObserver,
    NodeFilter: windowInstance.NodeFilter,
    requestAnimationFrame:
      windowInstance.requestAnimationFrame.bind(windowInstance),
    cancelAnimationFrame:
      windowInstance.cancelAnimationFrame.bind(windowInstance),
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  const mount = document.createElement("div");
  mount.setAttribute("data-studio-root", "");
  mount.setAttribute("data-studio-brand-name", "Rover Collective");
  mount.setAttribute("data-studio-principal-name", "Mira Reyes");
  mount.setAttribute("data-studio-principal-role", "admin");
  mount.setAttribute("data-studio-site-href", "https://rover.test/");
  document.body.append(mount);
  root = createRoot(mount);
});

afterEach(async () => {
  await act(async () => root.unmount());
  windowInstance.close();
  restoreGlobals();
});

function chrome(props: Parameters<typeof StudioChrome>[0]): Promise<void> {
  return act(async () => root.render(createElement(StudioChrome, props)));
}

const text = (selector: string): string | undefined =>
  document.querySelector(selector)?.textContent ?? undefined;

describe("Studio's top bar", () => {
  it("uses the search modifier for the current platform", () => {
    expect(studioShortcut("K", "MacIntel")).toBe("⌘K");
    expect(studioShortcut("K", "Linux x86_64")).toBe("Ctrl+K");
    expect(studioShortcut("K", "Win32")).toBe("Ctrl+K");
    expect(studioShortcut("Enter", "iPad")).toBe("⌘Enter");
  });

  it("names the brain once, with its last word set apart, and not Studio", async () => {
    await chrome({ contextLabel: "Field notes" });
    const brand = document.querySelector(".studio-chrome-brand");
    expect(brand?.textContent).toContain("Rover Collective");
    expect(brand?.querySelector("em")?.textContent).toBe("Collective");
    expect(brand?.textContent).not.toContain("Studio");
  });

  it("shows where you are as a path, ending on the open page", async () => {
    await chrome({
      contextLabel: "Field notes",
      pageTitle: "Notes from the rhizome",
    });
    const crumbs = [...document.querySelectorAll("[data-studio-crumb]")].map(
      (crumb) => crumb.textContent,
    );
    expect(crumbs).toEqual(["Field notes", "Notes from the rhizome"]);
    expect(
      document.querySelector('[data-studio-crumb][aria-current="page"]')
        ?.textContent,
    ).toBe("Notes from the rhizome");
  });

  it("opens search from the capsule, and Ask beside it when the brain can answer", async () => {
    await chrome({ contextLabel: "Home" });
    expect(document.querySelector("[data-studio-ask]")).toBeNull();

    await chrome({
      contextLabel: "Home",
      canAsk: true,
      navigation: {
        active: null,
        activeWorkspace: "studio:overview",
        types: [],
        onSelect: () => {},
      },
    });
    expect(text("[data-studio-ask]")).toBe("New chat");
    expect(text("[data-studio-search] kbd")).toBe(studioShortcut("K"));
    const events: string[] = [];
    window.addEventListener(OPEN_STUDIO_PALETTE_EVENT, () =>
      events.push("palette"),
    );
    window.addEventListener(OPEN_STUDIO_ASK_EVENT, () => events.push("ask"));
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>("[data-studio-search]")
        ?.click(),
    );
    await act(async () =>
      document.querySelector<HTMLButtonElement>("[data-studio-ask]")?.click(),
    );
    expect(events).toEqual(["palette", "ask"]);
    await chrome({ contextLabel: "Field notes", canAsk: true });
    expect(text("[data-studio-ask]")).toBe("Ask");
  });

  it("switches light and dark with a two-way control that says which is on", async () => {
    document.documentElement.setAttribute("data-climate", "paper");
    await chrome({ contextLabel: "Home" });
    const light = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Light"]',
    );
    const dark = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Dark"]',
    );
    expect(light?.getAttribute("aria-pressed")).toBe("true");
    expect(dark?.getAttribute("aria-pressed")).toBe("false");

    // The bar keeps hearing about the climate however long it stays open: an
    // earlier happy-dom lost its MutationObservers to the garbage collector.
    Bun.gc(true);
    await act(async () => dark?.click());
    expect(document.documentElement.getAttribute("data-climate")).toBe(
      "instrument",
    );
    expect(dark?.getAttribute("aria-pressed")).toBe("true");
  });

  it("signs out by POST to the session route with its return path", async () => {
    const action = "/logout?return_to=%2Fstudio%2Fentries";
    document
      .querySelector("[data-studio-root]")
      ?.setAttribute("data-studio-session-href", action);
    await chrome({ contextLabel: "Field notes" });
    const form = document.querySelector<HTMLFormElement>("header form");
    expect(form?.method).toBe("post");
    expect(form?.getAttribute("action")).toBe(action);
  });

  /** Opens the account menu and reads its rows, without their hints. */
  async function menu(): Promise<HTMLElement[]> {
    await act(async () => {
      document
        .querySelector(".studio-chrome-identity")
        ?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        );
    });
    return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  }

  it("leads from the account menu straight to the parts of the account", async () => {
    document
      .querySelector("[data-studio-root]")
      ?.setAttribute("data-studio-mcp-url", "https://rover.test/mcp");
    const opened: unknown[][] = [];
    await chrome({
      contextLabel: "Home",
      navigation: {
        types: [],
        workspaces: [],
        active: null,
        onSelect: () => {},
        onSelectWorkspace: (...args) => opened.push(args),
      },
    });
    const rows = await menu();
    expect(rows.map((row) => row.textContent)).toEqual([
      "Account→",
      "Security",
      "Connected accounts",
      "Apps & devices",
      "Public sitenew tab ↗",
      "Public dashboardnew tab ↗",
      "Sign out",
    ]);
    await act(async () => rows[1]?.click());
    expect(opened).toEqual([["studio:account", { section: "security" }]]);
  });

  it("forgets the unsent marks of who signs out, and no one else's", async () => {
    const marksOf = (person: string): UnsentMarks =>
      new UnsentMarks(getStudioRouterBasePath(), person);
    const pin = { pin: { id: "launch", pinned: true } };
    marksOf("mira-signs-out").add(pin);
    marksOf("someone-else").add(pin);
    const kept = window.localStorage.length;
    document
      .querySelector("[data-studio-root]")
      ?.setAttribute("data-studio-principal-id", "mira-signs-out");
    await chrome({ contextLabel: "Home" });
    const form = document.querySelector<HTMLFormElement>("header form");
    form?.addEventListener("submit", (event) => event.preventDefault());
    const signOut = (await menu()).find(
      (row) => row.textContent === "Sign out",
    );
    await act(async () => signOut?.click());
    expect(window.localStorage.length).toBe(kept - 1);
    expect(marksOf("someone-else").first()).toEqual(pin);
  });

  it("offers no apps in the account menu on a brain with none", async () => {
    await chrome({ contextLabel: "Home" });
    expect((await menu()).map((row) => row.textContent)).not.toContain(
      "Apps & devices",
    );
  });

  it("names the account by the person, with their initial", async () => {
    await chrome({ contextLabel: "Field notes" });
    const account = document.querySelector(".studio-chrome-identity");
    expect(account?.getAttribute("aria-label")).toBe("Mira Reyes account menu");
    expect(text(".studio-chrome-identity")).toBe("M");
  });
});
