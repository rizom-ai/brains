/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { EntityTypeInfo, StudioWorkspaceInfo } from "./api";
import { StudioChrome } from "./studio-chrome";
import { studioTypeHierarchy } from "../../src/config";
import type { NavigationProps } from "./studio-navigation-model";
import { StudioSidebar } from "./studio-type-navigation";

let restoreGlobals: RestoreGlobals;
let browser: Window;
let root: Root;
let toggleHost: HTMLSpanElement;
let selected: string[];
const capabilities: EntityTypeInfo["capabilities"] = {
  canRead: true,
  canCreate: true,
  canUpdate: true,
  canDelete: true,
  canExtract: false,
  canPublish: false,
  canAssist: false,
};
const types: EntityTypeInfo[] = [
  {
    entityType: "note",
    classification: "content",
    label: "Notes",
    singularLabel: "Note",
    isSingleton: false,
    hasBody: true,
    count: 12,
    hierarchy: studioTypeHierarchy("note"),
    capabilities,
  },
  {
    entityType: "style-guide",
    classification: "system",
    label: "Style Guides",
    singularLabel: "Style Guide",
    isSingleton: true,
    hasBody: true,
    count: 1,
    hierarchy: studioTypeHierarchy("style-guide"),
    capabilities,
  },
  {
    entityType: "prompt",
    classification: "system",
    label: "Prompts",
    singularLabel: "Prompt",
    isSingleton: false,
    hasBody: true,
    count: 18,
    hierarchy: studioTypeHierarchy("prompt"),
    capabilities,
  },
  {
    entityType: "agent",
    classification: "system",
    label: "Agents",
    singularLabel: "Agent",
    isSingleton: false,
    hasBody: true,
    count: 15,
    hierarchy: studioTypeHierarchy("agent"),
    capabilities,
  },
];
const page = (
  id: string,
  label: string,
  section: StudioWorkspaceInfo["section"],
  badge?: number,
): StudioWorkspaceInfo => ({
  id,
  section,
  pluginId: id.split(":")[0] ?? id,
  label,
  rendererName: "DeclarativeOperatorWorkspace",
  priority: 10,
  permission: "trusted",
  entityTypes: [],
  ...(badge !== undefined && { badge }),
});
const workspaces: StudioWorkspaceInfo[] = [
  page("studio:overview", "Home", "home"),
  page("unified-inbox:inbox", "Inbox", "home"),
  page("studio:library", "Library", "library"),
  page("studio:cleanup", "Cleanup", "library"),
  page("studio:publishing", "Publishing", "publish"),
  page("content-pipeline:publishing", "Queue", "publish"),
  page("site-builder:site", "Site", "publish"),
  page("studio:appearance", "Dashboard appearance", "publish"),
  page("web-chat:chat", "Chat", "chat"),
  page("studio:brain", "Brain", "brain"),
  page("studio:settings", "Settings", "settings"),
  page("admin:administration", "People", "settings"),
  page("studio:connections", "Connections", "settings"),
  page("linkedin-publishing:linkedin", "LinkedIn", "settings"),
  page("studio:account", "Account", "settings"),
];

beforeEach(() => {
  browser = new Window({ url: "http://brain.test/studio/entities/note" });
  restoreGlobals = installDomGlobals(browser, {
    HTMLInputElement: browser.HTMLInputElement,
    MouseEvent: browser.MouseEvent,
    Event: browser.Event,
    CustomEvent: browser.CustomEvent,
    // Radix needs these to mount a dialog.
    MutationObserver: browser.MutationObserver,
    NodeFilter: browser.NodeFilter,
    ResizeObserver: browser.ResizeObserver,
    requestAnimationFrame: browser.requestAnimationFrame.bind(browser),
    cancelAnimationFrame: browser.cancelAnimationFrame.bind(browser),
    getComputedStyle: browser.getComputedStyle.bind(browser),
  });
  const container = document.createElement("div");
  toggleHost = document.createElement("span");
  document.body.append(toggleHost, container);
  root = createRoot(container);
  selected = [];
});
afterEach(async () => {
  await act(async () => root.unmount());
  await browser.happyDOM.abort();
  browser.close();
  restoreGlobals();
});
interface At {
  active?: string | null;
  workspace?: string | null;
  available?: StudioWorkspaceInfo[];
  focus?: boolean;
}
function navigationAt(at: At): NavigationProps {
  const available = at.available ?? workspaces;
  return {
    types,
    workspaces: available,
    workspaceBadges: Object.fromEntries(
      available.map(({ id, badge }) => [id, badge ?? 0]),
    ),
    active: at.workspace ? null : (at.active ?? "note"),
    activeWorkspace: at.workspace ?? null,
    onSelect: (id) => selected.push(id),
    onSelectWorkspace: (id) => selected.push(id),
  };
}
async function render(at: At = {}): Promise<void> {
  await act(async () =>
    root.render(
      <StudioSidebar
        {...navigationAt(at)}
        toggleHost={toggleHost}
        focus={at.focus ?? false}
      />,
    ),
  );
}
async function renderChrome(
  at: At & { label: string; entry?: string },
): Promise<void> {
  await act(async () =>
    root.render(
      <StudioChrome
        contextLabel={at.label}
        pageTitle={at.entry}
        navigation={navigationAt(at)}
      />,
    ),
  );
}
const sectionLink = (id: string): HTMLAnchorElement => {
  const link = document.querySelector<HTMLAnchorElement>(
    `[data-studio-section="${id}"]`,
  );
  if (!link) throw new Error(`Missing section ${id}`);
  return link;
};
const click = async (target: Element | null | undefined): Promise<void> => {
  if (!target) throw new Error("Nothing to click");
  await act(async () =>
    target.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    ),
  );
};
const toggle = (label: string): Element | null =>
  document.querySelector(`button[aria-label="${label} pages"]`);
const fold = (): Element | null =>
  document.querySelector(".studio-navigation-collapse");
const collapsed = (): string | null | undefined =>
  document.querySelector(".studio-navigation")?.getAttribute("data-collapsed");
const listed = (): string[] =>
  [...document.querySelectorAll(".studio-leaf-link")].map(
    (link) => link.querySelector("span")?.textContent ?? "",
  );
const sections = (): string[] =>
  [...document.querySelectorAll("[data-studio-section]")].map(
    (link) => link.getAttribute("aria-label") ?? "",
  );
const crumbs = (): string[] =>
  [...document.querySelectorAll("[data-studio-crumb]")].map(
    ({ textContent }) => textContent,
  );

describe("the sidebar", () => {
  it("lists the sections in one order, with Settings at the foot", async () => {
    await render();
    expect(sections()).toEqual([
      "Home",
      "Library",
      "Publishing",
      "Chat",
      "Brain",
      "Settings",
    ]);
    expect(
      document
        .querySelector(".studio-navigation-foot")
        ?.contains(sectionLink("settings")),
    ).toBe(true);
    const marks = [...document.querySelectorAll(".studio-area-link svg path")];
    expect(new Set(marks.map((mark) => mark.getAttribute("d"))).size).toBe(6);
  });

  it("opens a section's own page from its name", async () => {
    await render();
    expect(sectionLink("publish").getAttribute("href")).toBe(
      "/studio/workspaces/studio%3Apublishing",
    );
    await click(sectionLink("publish"));
    expect(selected).toEqual(["studio:publishing"]);
    // A section of one page is that page, and lists nothing.
    expect(sectionLink("chat").getAttribute("href")).toBe("/chat");
    expect(toggle("Chat")).toBeNull();
  });

  it("only lists a section's pages from its arrow", async () => {
    await render();
    expect(listed()).toEqual(["Notes"]);
    await click(toggle("Publishing"));
    expect(listed()).toEqual(["Queue", "Site"]);
    expect(selected).toEqual([]);
    // You are still in the Library.
    expect(sectionLink("library").getAttribute("aria-current")).toBe("true");
    expect(sectionLink("publish").getAttribute("aria-current")).toBeNull();
    await render(); // A badge refresh does not undo the look around.
    expect(listed()).toEqual(["Queue", "Site"]);
    await click(toggle("Publishing"));
    expect(listed()).toEqual([]);
    // Another page shows its own section again.
    await render({ active: "prompt" });
    expect(listed()).toEqual(["Style Guide", "Prompts", "Agents"]);
  });

  it("leaves a click with a modifier to the browser", async () => {
    await render();
    const [notes] = document.querySelectorAll<HTMLElement>(".studio-leaf-link");
    expect(notes?.getAttribute("href")).toBe("/studio/entities/note");
    await act(async () =>
      notes?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, ctrlKey: true }),
      ),
    );
    expect(selected).toEqual([]);
    await click(notes);
    expect(selected).toEqual(["note"]);
  });

  it("marks the line a tab or a settings page belongs to", async () => {
    const current = (): string | undefined =>
      document.querySelector('.studio-leaf-link[aria-current="page"] span')
        ?.textContent;
    await render({ workspace: "linkedin-publishing:linkedin" });
    expect(current()).toBe("Connections");
    await render({ workspace: "studio:appearance" });
    expect(current()).toBe("Site");
    // A section's own page is the section.
    await render({ workspace: "studio:publishing" });
    expect(current()).toBeUndefined();
    expect(sectionLink("publish").getAttribute("aria-current")).toBe("page");
  });

  it("carries what needs you onto the section and its line", async () => {
    const available = workspaces.map((workspace) =>
      workspace.id === "linkedin-publishing:linkedin"
        ? { ...workspace, badge: 2 }
        : workspace,
    );
    await render({ workspace: "admin:administration", available });
    expect(sectionLink("settings").getAttribute("aria-description")).toBe(
      "2 need you",
    );
    expect(
      document.querySelector('[aria-label="Connections, 2 need you"]'),
    ).not.toBeNull();
    await click(fold());
    expect(sectionLink("settings").getAttribute("aria-description")).toBe(
      "2 need you",
    );
  });

  it("folds on request and remembers it", async () => {
    await render();
    const button = toggleHost.querySelector<HTMLButtonElement>(
      '[aria-label="Collapse navigation"]',
    );
    button?.focus();
    await click(button);
    expect(document.activeElement).toBe(button);
    expect(collapsed()).toBe("true");
    expect(listed()).toEqual([]);
    expect(sectionLink("brain").getAttribute("title")).toBe("Brain");
    expect(window.localStorage.getItem("studio.navigation.collapsed")).toBe(
      "true",
    );
    await act(async () => root.render(null));
    await render({ workspace: "web-chat:chat" });
    expect(collapsed()).toBe("true");
    // A folded section still opens its page.
    await click(sectionLink("brain"));
    expect(selected).toEqual(["studio:brain"]);
  });

  it("folds while preference storage is blocked", async () => {
    Object.defineProperty(window.localStorage, "setItem", {
      value: () => {
        throw new Error("Storage blocked");
      },
    });
    await render();
    await click(fold());
    expect(collapsed()).toBe("true");
    await click(fold());
    expect(collapsed()).toBe("false");
  });

  it("folds beside an open entry, and unfolds there for a look around", async () => {
    await render({ focus: true });
    expect(collapsed()).toBe("true");
    await click(fold());
    expect(collapsed()).toBe("false");
    expect(listed()).toEqual(["Notes"]);
    await click(toggle("Brain"));
    expect(listed()).toEqual(["Style Guide", "Prompts", "Agents"]);
    await click(fold());
    expect(collapsed()).toBe("true");
    expect(window.localStorage.getItem("studio.navigation.collapsed")).not.toBe(
      "true",
    );
    await click(fold());
    await render({ active: "prompt", focus: true });
    expect(collapsed()).toBe("true");
  });
});

describe("the path in the header", () => {
  it("names the section, the page and the entry, each leading back", async () => {
    await renderChrome({ label: "Notes", entry: "A harbor walk" });
    expect(crumbs()).toEqual(["Library", "Notes", "A harbor walk"]);
    const links = document.querySelectorAll("a[data-studio-crumb]");
    expect([...links].map(({ textContent }) => textContent)).toEqual([
      "Library",
      "Notes",
    ]);
    await click(links[0]);
    await click(links[1]);
    expect(selected).toEqual(["studio:library", "note"]);
  });

  it("leaves a list it has no address for, such as a group's, as plain text", async () => {
    await renderChrome({ label: "Harbor group", entry: "A harbor walk" });
    const links = document.querySelectorAll("a[data-studio-crumb]");
    expect([...links].map(({ textContent }) => textContent)).not.toContain(
      "Harbor group",
    );
  });

  it("puts a thing's settings under it, and a section under nothing", async () => {
    await renderChrome({
      label: "Dashboard appearance",
      workspace: "studio:appearance",
    });
    expect(crumbs()).toEqual(["Publishing", "Site", "Dashboard appearance"]);
    await renderChrome({ label: "Brain", workspace: "studio:brain" });
    expect(crumbs()).toEqual(["Brain"]);
    await renderChrome({ label: "Chat", workspace: "web-chat:chat" });
    expect(crumbs()).toEqual(["Chat"]);
  });

  it("names a page of tabs once, and leaves the tab to the tabs", async () => {
    await renderChrome({
      label: "LinkedIn",
      workspace: "linkedin-publishing:linkedin",
    });
    expect(crumbs()).toEqual(["Settings", "Connections"]);
  });

  it("offers ••• only where a page has settings", async () => {
    const more = (): Element | null =>
      document.querySelector("[data-studio-page-menu]");
    await renderChrome({ label: "Site", workspace: "site-builder:site" });
    expect(more()).not.toBeNull();
    await renderChrome({ label: "Library", workspace: "studio:library" });
    expect(more()).not.toBeNull();
    await renderChrome({
      label: "Queue",
      workspace: "content-pipeline:publishing",
    });
    expect(more()).toBeNull();
    await renderChrome({ label: "Cleanup", workspace: "studio:cleanup" });
    expect(more()).toBeNull();
  });
});

describe("the phone's menu", () => {
  const drawer = (): Element | null =>
    document.querySelector("[data-studio-drawer]");
  const open = async (): Promise<void> =>
    click(document.querySelector("[data-studio-menu]"));

  it("lists what the sidebar lists, and closes on a page", async () => {
    await render();
    const beside = { sections: sections(), listed: listed() };
    await renderChrome({ label: "Notes" });
    expect(drawer()).toBeNull();
    await open();
    expect({ sections: sections(), listed: listed() }).toEqual(beside);
    await click(toggle("Publishing"));
    expect(listed()).toEqual(["Queue", "Site"]);
    expect(drawer()).not.toBeNull();
    const [queue] = document.querySelectorAll(".studio-leaf-link");
    await click(queue);
    expect(selected).toEqual(["content-pipeline:publishing"]);
    expect(drawer()).toBeNull();
  });

  it("closes when Back or Forward changes the page under it", async () => {
    await renderChrome({ label: "Notes" });
    await open();
    await renderChrome({ label: "Prompts", active: "prompt" });
    expect(drawer()).toBeNull();
  });

  it("starts with what waits elsewhere, and opens it with one tap", async () => {
    const available = workspaces.map((workspace) => {
      const badge = {
        "studio:overview": 1,
        "unified-inbox:inbox": 13,
        "linkedin-publishing:linkedin": 2,
      }[workspace.id];
      return badge === undefined ? workspace : { ...workspace, badge };
    });
    const waiting = (): string[] =>
      [...document.querySelectorAll("[data-studio-waiting] a")].map(
        (link) => link.getAttribute("aria-label") ?? "",
      );
    await renderChrome({ label: "Notes", available });
    await open();
    expect(
      document.querySelector("[data-studio-waiting] h3")?.textContent,
    ).toBe("Waiting for you");
    expect(waiting()).toEqual([
      "Inbox, Home, 13 need you",
      "LinkedIn, Settings, 2 need you",
    ]);
    // It comes before the sections; focus is on the open page, as ever.
    const [first] = document.querySelectorAll("[data-studio-drawer] nav a");
    expect(first?.closest("[data-studio-waiting]")).not.toBeNull();
    expect(document.activeElement?.getAttribute("data-studio-page")).toBe(
      "type:note",
    );
    await click(first);
    expect(selected).toEqual(["unified-inbox:inbox"]);
    expect(drawer()).toBeNull();
    // The open page says itself what it needs.
    await renderChrome({
      label: "Inbox",
      workspace: "unified-inbox:inbox",
      available,
    });
    await open();
    expect(waiting()).toEqual(["LinkedIn, Settings, 2 need you"]);
  });

  it("has no such list while nothing waits", async () => {
    await renderChrome({ label: "Notes" });
    await open();
    expect(drawer()).not.toBeNull();
    expect(document.querySelector("[data-studio-waiting]")).toBeNull();
  });

  it("says that something elsewhere waits, not what this page says", async () => {
    const available = workspaces.map((workspace) =>
      workspace.id === "admin:administration"
        ? { ...workspace, badge: 1 }
        : workspace,
    );
    const name = (): string | null | undefined =>
      document.querySelector("[data-studio-menu]")?.getAttribute("aria-label");
    await renderChrome({ label: "Notes", available });
    expect(name()).toBe("Menu, 1 waiting elsewhere");
    await renderChrome({
      label: "Account",
      workspace: "studio:account",
      available,
    });
    expect(name()).toBe("Menu, 1 waiting elsewhere");
    await renderChrome({
      label: "People",
      workspace: "admin:administration",
      available,
    });
    expect(name()).toBe("Menu");
  });
});
