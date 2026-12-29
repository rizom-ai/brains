/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { phoneTabs, type PhoneTabGroup } from "./phone-tabs";
import { StudioTabBar } from "./studio-tab-bar";
import { dismissStudioPicker } from "./studio-picker-back";

const groups: PhoneTabGroup[] = [
  {
    area: "home",
    label: "Home",
    options: [{ value: "home", href: "/studio", label: "Overview" }],
  },
  {
    area: "library",
    label: "Library",
    options: [
      {
        value: "posts",
        href: "/studio/entities/post",
        label: "Posts",
        group: "Entries",
        tally: 12,
      },
      {
        value: "notes",
        href: "/studio/entities/note",
        label: "Notes",
        group: "Entries",
        tally: 4,
      },
      {
        value: "images",
        href: "/studio/images",
        label: "Images",
        group: "Media",
        tally: 7,
      },
    ],
  },
  {
    area: "brain",
    label: "Brain",
    options: [
      {
        value: "identity",
        href: "/studio/entities/identity",
        label: "Identity",
        group: "Identity",
      },
      {
        value: "admin",
        href: "/studio/workspaces/admin",
        label: "Administration",
        group: "Pages",
        attention: 2,
      },
    ],
  },
];

let browser: Window;
let restore: RestoreGlobals;
let root: Root;
let selected: string[];

beforeEach(() => {
  browser = new Window({ url: "https://brain.test/studio" });
  restore = installDomGlobals(browser, {
    Event: browser.Event,
    CustomEvent: browser.CustomEvent,
    MouseEvent: browser.MouseEvent,
    KeyboardEvent: browser.KeyboardEvent,
    HTMLInputElement: browser.HTMLInputElement,
    MutationObserver: browser.MutationObserver,
    NodeFilter: browser.NodeFilter,
    ResizeObserver: browser.ResizeObserver,
    getComputedStyle: browser.getComputedStyle.bind(browser),
    requestAnimationFrame: browser.requestAnimationFrame.bind(browser),
    cancelAnimationFrame: browser.cancelAnimationFrame.bind(browser),
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  selected = [];
});

afterEach(async () => {
  await act(async () => root.unmount());
  await browser.happyDOM.abort();
  browser.close();
  restore();
});

async function render(
  activeValue = "notes",
  availableGroups = groups,
): Promise<void> {
  await act(async () =>
    root.render(
      <StudioTabBar
        tabs={phoneTabs(availableGroups, activeValue)}
        activeValue={activeValue}
        onSelect={(value) => selected.push(value)}
      />,
    ),
  );
}

function tab(area: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(
    `[data-studio-tab="${area}"]`,
  );
  if (!element) throw new Error(`Missing tab ${area}`);
  return element;
}

function option(value: string): HTMLAnchorElement {
  const element = document.querySelector<HTMLAnchorElement>(
    `[data-studio-tab-option="${value}"]`,
  );
  if (!element) throw new Error(`Missing option ${value}`);
  return element;
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click());
  // Radix restores focus in the next task after unmounting its focus scope.
  await act(async () => {
    await Bun.sleep(10);
  });
}

function dialog(): HTMLElement | null {
  return document.querySelector('[role="dialog"]');
}

describe("Studio's phone destination picker", () => {
  it("opens an inactive multi-page section on the first tap without navigating", async () => {
    await render();
    expect(tab("brain").tagName).toBe("BUTTON");
    expect(tab("brain").getAttribute("aria-haspopup")).toBe("dialog");
    expect(tab("brain").getAttribute("aria-expanded")).toBe("false");
    await click(tab("brain"));
    expect(dialog()?.textContent).toContain("Administration");
    expect(selected).toEqual([]);
    expect(tab("library").getAttribute("aria-current")).toBe("page");
    expect(tab("brain").getAttribute("aria-current")).toBeNull();
    expect(tab("brain").getAttribute("aria-expanded")).toBe("true");
    expect(tab("brain").getAttribute("aria-controls")).toBe(dialog()?.id ?? "");
    expect(document.activeElement?.getAttribute("data-studio-tab-option")).toBe(
      "identity",
    );
    await click(option("admin"));
    expect(selected).toEqual(["admin"]);
    expect(dialog()).toBeNull();
  });

  it("groups destinations and focuses the visibly checked current page", async () => {
    await render();
    await click(tab("library"));
    expect(
      [...document.querySelectorAll(".studio-tab-sheet h3")].map(
        (heading) => heading.textContent,
      ),
    ).toEqual(["Entries", "Media"]);
    expect(document.activeElement?.getAttribute("data-studio-tab-option")).toBe(
      "notes",
    );
    expect(option("notes").getAttribute("aria-current")).toBe("page");
    expect(option("notes").querySelector("svg")).not.toBeNull();
    expect(option("posts").querySelector("svg")).toBeNull();
    expect(option("images").textContent).toBe("Images7");
    expect(
      option("images").closest("section")?.getAttribute("aria-labelledby"),
    ).toBe(document.querySelectorAll(".studio-tab-sheet h3")[1]?.id ?? "");
  });

  it("closes when choosing the current page without resetting its route", async () => {
    await render();
    const trigger = tab("library");
    await click(trigger);
    await click(option("notes"));
    expect(selected).toEqual([]);
    expect(dialog()).toBeNull();
    expect(document.activeElement === trigger).toBe(true);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("restores trigger focus when dismissed with Escape", async () => {
    await render();
    const trigger = tab("brain");
    await click(trigger);
    await act(async () =>
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      ),
    );
    await act(async () => {
      await Bun.sleep(10);
    });
    expect(dialog()).toBeNull();
    expect(document.activeElement === trigger).toBe(true);
    expect(selected).toEqual([]);
  });

  it("keeps destinations as links, including modified clicks", async () => {
    await render();
    await click(tab("library"));
    expect(option("images").href).toBe("https://brain.test/studio/images");
    await act(async () =>
      option("images").dispatchEvent(
        new MouseEvent("click", { metaKey: true, bubbles: true }),
      ),
    );
    expect(selected).toEqual([]);
    expect(dialog()).not.toBeNull();
    await click(option("images"));
    expect(selected).toEqual(["images"]);
    expect(dialog()).toBeNull();
  });

  it("opens single destinations directly and does not reset the current page", async () => {
    await render();
    expect(tab("home").tagName).toBe("A");
    expect(tab("home").getAttribute("href")).toBe("/studio");
    expect(tab("home").hasAttribute("aria-haspopup")).toBe(false);
    await click(tab("home"));
    expect(selected).toEqual(["home"]);
    expect(dialog()).toBeNull();
    await render("home");
    await click(tab("home"));
    expect(selected).toEqual(["home"]);
  });

  it("refreshes counts and admitted destinations without closing the picker", async () => {
    await render();
    await click(tab("library"));
    await render(
      "notes",
      groups.map((group) =>
        group.area === "library"
          ? {
              ...group,
              options: group.options
                .filter((item) => item.value !== "posts")
                .map((item) =>
                  item.value === "images" ? { ...item, tally: 9 } : item,
                ),
            }
          : group,
      ),
    );
    expect(dialog()).not.toBeNull();
    expect(option("images").textContent).toBe("Images9");
    expect(
      document.querySelector('[data-studio-tab-option="posts"]'),
    ).toBeNull();
  });

  it("consumes only the first Back while a picker is open and restores focus", async () => {
    await render();
    const trigger = tab("brain");
    await click(trigger);
    await act(async () => {
      expect(dismissStudioPicker()).toBe(true);
    });
    await act(async () => {
      await Bun.sleep(10);
    });
    expect(dialog()).toBeNull();
    expect(document.activeElement === trigger).toBe(true);
    expect(dismissStudioPicker()).toBe(false);
    expect(selected).toEqual([]);
  });

  it("dismisses the picker when browser history changes the destination", async () => {
    await render();
    await click(tab("brain"));
    await render("home");
    expect(dialog()).toBeNull();
    expect(tab("home").getAttribute("aria-current")).toBe("page");
    expect(selected).toEqual([]);
  });

  it("dismisses a section that is no longer admitted", async () => {
    await render();
    await click(tab("brain"));
    await render(
      "notes",
      groups.filter((group) => group.area !== "brain"),
    );
    expect(dialog()).toBeNull();
    await render();
    expect(dialog()).toBeNull();
    expect(selected).toEqual([]);
  });

  it("expands a Brain category without navigating and announces attention even while folded", async () => {
    await render(
      "notes",
      groups.map((group) =>
        group.area !== "brain"
          ? group
          : {
              ...group,
              options: [
                ...group.options.map((item) =>
                  item.value === "admin"
                    ? {
                        ...item,
                        accessibleLabel: "Administration",
                        attention: 1,
                      }
                    : item,
                ),
                {
                  value: "tools",
                  href: "/studio/tools",
                  group: "Pages",
                  label: "Tools",
                },
              ],
            },
      ),
    );
    await click(tab("brain"));
    expect(tab("brain").getAttribute("aria-label")).toBe("Brain, 1 needs you");
    expect(option("admin").getAttribute("aria-label")).toBe(
      "Administration, 1 needs you",
    );
    const group = option("admin").closest("details");
    const trigger = group?.querySelector("summary");
    if (!group || !trigger) throw new Error("Missing group disclosure");
    expect(group.open).toBe(false);
    expect(trigger.querySelector('[aria-label="1 needs you"]')).not.toBeNull();
    await click(trigger);
    expect(group.open).toBe(true);
    expect(group.contains(option("tools"))).toBe(true);
    expect(selected).toEqual([]);
  });

  it("distinguishes attention from entry tallies in both the tab and picker", async () => {
    await render();
    expect(tab("brain").getAttribute("aria-label")).toBe("Brain, 2 need you");
    expect(tab("library").getAttribute("aria-label")).toBe("Library");
    await click(tab("brain"));
    expect(option("admin").textContent).toBe("Administration2 need you");
  });
});
