import { describe, expect, it } from "bun:test";
import {
  navigationTree,
  sectionPages,
  type NavigationInput,
  type NavigationSection,
  type NavigationTypeInput,
  type NavigationWorkspaceInput,
} from "../src/navigation-tree";

const type = (
  entityType: string,
  label: string,
  extra: Partial<NavigationTypeInput> = {},
): NavigationTypeInput => ({
  entityType,
  label,
  singularLabel: label.replace(/s$/, ""),
  isSingleton: false,
  classification: "content",
  count: 1,
  ...extra,
});
const page = (
  id: string,
  label: string,
  section: NavigationWorkspaceInput["section"],
  extra: Partial<NavigationWorkspaceInput> = {},
): NavigationWorkspaceInput => ({ id, label, section, ...extra });

const system = { classification: "system" } as const;
const singleton = { ...system, isSingleton: true } as const;

/** A brain with every Studio plugin installed, in an arbitrary order. */
const full: NavigationInput = {
  types: [
    type("series", "Series", { collection: true }),
    type("deck", "Decks", { count: 0 }),
    type("doc", "Documentation", { count: 7 }),
    type("note", "Notes", { count: 54 }),
    type("post", "Posts", { count: 3, publishRequires: [] }),
    type("image", "Images"),
    type("action-item", "Tasks"),
    type("opportunity", "Opportunities"),
    type("agent", "Agents", system),
    type("swot", "Assessments", system),
    type("playbook", "Playbooks", system),
    type("prompt", "Prompts", system),
    type("skill", "Skills", system),
    type("conflict", "Conflicts", system),
    type("style-guide", "Style guides", singleton),
    type("brain-character", "Brain characters", singleton),
    type("anchor-profile", "Anchor profiles", singleton),
    type("site-info", "Site settings", {
      ...singleton,
      singularLabel: "Site settings",
    }),
    type("grouping-definitions", "Grouping definitions", singleton),
    type("project", "Projects", system),
    type("section", "Sections", { containedIn: "doc" }),
  ],
  workspaces: [
    page("studio:overview", "Home", "home"),
    page("unified-inbox:inbox", "Inbox", "home"),
    page("comments:comments", "Comments", "home"),
    page("studio:history", "Activity", "home"),
    page("studio:work", "Work", "work"),
    page("calendar:calendar", "Calendar", "work"),
    page("opportunity-agenda:opportunities", "Opportunities", "work", {
      opens: { entityType: "opportunity", list: { view: "list" } },
    }),
    page("studio:projects", "Projects", "work"),
    page("action-board:board", "Tasks", "work", {
      opens: { entityType: "action-item", list: { view: "list" } },
    }),
    page("studio:library", "Library", "library"),
    page("studio:types", "All types", "library"),
    page("linkedin-import:linkedin", "LinkedIn profile", "settings"),
    page("studio:cleanup", "Cleanup", "library"),
    page("studio:publishing", "Publishing", "publish"),
    page("analytics:traffic", "Traffic", "publish"),
    page("site-builder:site", "Site", "publish"),
    page("content-pipeline:publishing", "Queue", "publish"),
    page("studio:appearance", "Dashboard appearance", "publish"),
    page("web-chat:chat", "Chat", "chat"),
    page("web-chat:guest-chat", "Visitor questions", "chat"),
    page("public-spend:spending", "Spending", "chat"),
    page("studio:brain", "Brain", "brain"),
    page("conversation-memory:memory", "Memory", "brain"),
    page("studio:capabilities", "Capabilities", "brain"),
    page("studio:settings", "Settings", "settings"),
    page("studio:account", "Account", "settings"),
    page("matrix-server:matrix", "Matrix", "account"),
    page("directory-sync:sync", "Sync", "settings"),
    page("studio:connections", "Connections", "settings"),
    page("linkedin-publishing:linkedin", "LinkedIn", "settings"),
    page("studio:models", "Models", "settings"),
    page("notifications:notifications", "Alerts", "settings"),
    page("studio:capacity", "Capacity", "settings"),
    page("admin:administration", "People", "settings"),
  ],
  groupings: [
    { key: "project", label: "Projects" },
    { key: "place", label: "Places" },
  ],
  mediaCounts: { images: 31, documents: 4 },
};

const labels = (section: NavigationSection | undefined): string[] =>
  section?.listed ? section.items.map((item) => item.label) : [];
const sectionOf = (
  input: NavigationInput,
  id: NavigationSection["id"],
): NavigationSection | undefined =>
  navigationTree(input).find((section) => section.id === id);

describe("Studio's navigation tree", () => {
  it("has seven sections in a fixed order, each a page and then its pages", () => {
    expect(
      navigationTree(full).map((section) => [
        section.label,
        section.landing.id,
        labels(section),
      ]),
    ).toEqual([
      ["Home", "studio:overview", ["Inbox", "Comments", "Activity"]],
      [
        "Work",
        "studio:work",
        ["Tasks", "Projects", "Opportunities", "Calendar"],
      ],
      [
        "Library",
        "studio:library",
        [
          "Notes",
          "Posts",
          "Documentation",
          "Series",
          "Images",
          "Documents",
          "Groups",
          "All types",
        ],
      ],
      ["Publishing", "studio:publishing", ["Queue", "Site", "Traffic"]],
      ["Chat", "web-chat:chat", ["Visitor questions"]],
      [
        "Brain",
        "studio:brain",
        [
          "Identity",
          "Skills",
          "Prompts",
          "Playbooks",
          "Assessments",
          "Memory",
          "Agents",
          "Capabilities",
        ],
      ],
      [
        "Settings",
        "studio:settings",
        [
          "People",
          "Connections",
          "Models",
          "Sync",
          "Alerts",
          "Capacity",
          "Account",
        ],
      ],
    ]);
  });

  it("lists every page and type once, whatever order they arrive in", () => {
    const keys = navigationTree(full).flatMap((section) =>
      sectionPages(section).map((entry) => entry.key),
    );
    expect(new Set(keys).size).toBe(keys.length);
    const reversed = navigationTree({
      ...full,
      types: [...full.types].reverse(),
      workspaces: [...full.workspaces].reverse(),
    });
    expect(reversed).toEqual(navigationTree(full));
  });

  it("makes the parts of one thing tabs of its page", () => {
    const parts = (id: NavigationSection["id"], label: string): string[] =>
      sectionOf(full, id)
        ?.items.find((item) => item.label === label)
        ?.parts.map((part) => part.label) ?? [];
    expect(parts("brain", "Identity")).toEqual([
      "Anchor profile",
      "Brain character",
      "Style guide",
    ]);
    expect(parts("library", "Groups")).toEqual(["Projects", "Places"]);
    expect(parts("settings", "Connections")).toEqual([
      "Connections",
      "LinkedIn",
      "LinkedIn profile",
    ]);
  });

  it("keeps a thing's settings behind its own page", () => {
    const menu = (id: NavigationSection["id"], label: string): string[] =>
      sectionOf(full, id)
        ?.items.find((item) => item.label === label)
        ?.menu.map((entry) => entry.label) ?? [];
    expect(menu("publish", "Site")).toEqual([
      "Site settings",
      "Dashboard appearance",
    ]);
    expect(menu("library", "Groups")).toEqual(["Group definitions"]);
    expect(menu("chat", "Visitor questions")).toEqual(["Spending"]);
    expect(
      sectionOf(full, "library")?.menu.map((entry) => entry.label),
    ).toEqual(["Cleanup"]);
    expect(
      sectionOf(full, "library")?.shortcuts.map((entry) => entry.label),
    ).toEqual(["Import from LinkedIn"]);
  });

  it("keeps the site's words behind Site, and what channels decided behind Memory", () => {
    const tree = navigationTree({
      types: [
        type("note", "Notes"),
        type("site-content", "Site content"),
        type("ask-content", "Ask content", { isSingleton: true }),
        type("decision", "Decisions"),
      ],
      workspaces: [
        page("site-builder:site", "Site", "publish"),
        page("analytics:traffic", "Traffic", "publish"),
        page("conversation-memory:memory", "Memory", "brain"),
        page("studio:capabilities", "Capabilities", "brain"),
      ],
      groupings: [],
      mediaCounts: {},
    });
    const behind = (id: string): string[] | undefined =>
      tree
        .flatMap(({ items }) => items)
        .find((item) => item.id === id)
        ?.menu.map(({ label }) => label);
    expect(behind("site-builder:site")).toEqual([
      "Site content",
      "Ask content",
    ]);
    expect(behind("conversation-memory:memory")).toEqual(["Decisions"]);
    expect(
      tree.find(({ id }) => id === "library")?.items.map(({ label }) => label),
    ).toEqual(["Notes"]);
  });

  it("gives settings a place of their own when the page they belong to is absent", () => {
    const without = (id: string): NavigationInput => ({
      ...full,
      workspaces: full.workspaces.filter((entry) => entry.id !== id),
    });
    expect(labels(sectionOf(without("web-chat:guest-chat"), "chat"))).toEqual([
      "Spending",
    ]);
    expect(labels(sectionOf(without("site-builder:site"), "publish"))).toEqual([
      "Queue",
      "Site settings",
      "Dashboard appearance",
      "Traffic",
    ]);
  });

  it("puts a type nothing places on its section's map, not in the menu", () => {
    const brain = sectionOf(full, "brain");
    expect(brain?.offMenu.map((entry) => entry.label)).toEqual(["Conflicts"]);
    expect(labels(brain)).not.toContain("Conflicts");
  });

  it("shows a Library type once it holds something, and Notes always", () => {
    const library = sectionOf(
      {
        ...full,
        types: full.types.map((info) => ({ ...info, count: 0 })),
      },
      "library",
    );
    expect(labels(library)).toEqual([
      "Notes",
      "Images",
      "Documents",
      "Groups",
      "All types",
    ]);
    expect(library?.offMenu.map((entry) => entry.label)).toEqual([
      "Posts",
      "Decks",
      "Documentation",
      "Series",
    ]);
  });

  it("holds the Library to seven types; All types has the rest", () => {
    const many = Array.from({ length: 12 }, (_, index) =>
      type(`kind-${String(index).padStart(2, "0")}`, `Kind ${index}`),
    );
    const library = sectionOf({ ...full, types: many }, "library");
    expect(library?.items.filter((item) => item.kind === "type")).toHaveLength(
      7,
    );
    expect(library?.offMenu).toHaveLength(5);
  });

  it("leaves out All types when the menu shows them all", () => {
    const library = sectionOf(
      { ...full, types: [type("note", "Notes")] },
      "library",
    );
    expect(labels(library)).not.toContain("All types");
  });

  it("puts what a new plugin adds in the section it names", () => {
    const added = {
      ...full,
      workspaces: [
        ...full.workspaces,
        page("paperstage-intake:paid-waitlist", "Paid waitlist", "publish"),
      ],
    };
    expect(labels(sectionOf(added, "publish"))).toEqual([
      "Queue",
      "Site",
      "Traffic",
      "Paid waitlist",
    ]);
  });

  it("opens a section with one page on that page, and drops empty sections", () => {
    const small = navigationTree({
      types: [type("note", "Notes")],
      workspaces: [
        page("studio:overview", "Home", "home"),
        page("studio:work", "Work", "work"),
        page("studio:library", "Library", "library"),
        page("studio:publishing", "Publishing", "publish"),
        page("studio:brain", "Brain", "brain"),
        page("studio:settings", "Settings", "settings"),
        page("studio:account", "Account", "settings"),
        page("site-builder:site", "Site", "publish"),
      ],
      groupings: [],
      mediaCounts: {},
    });
    expect(
      small.map((section) => [
        section.label,
        section.landing.id,
        labels(section),
      ]),
    ).toEqual([
      ["Home", "studio:overview", []],
      ["Library", "studio:library", ["Notes"]],
      ["Publishing", "site-builder:site", []],
      ["Settings", "studio:account", []],
    ]);
  });

  it("gives someone who reads only what is shared the pages they may open", () => {
    const reader = navigationTree({
      types: [],
      workspaces: [
        page("studio:shared", "Shared with me", "library"),
        page("studio:published:post", "Posts", "library"),
        page("studio:account", "Account", "settings"),
      ],
      groupings: [],
      mediaCounts: {},
    });
    expect(
      reader.map((section) => [
        section.label,
        section.landing.id,
        labels(section),
      ]),
    ).toEqual([
      ["Library", "studio:shared", ["Shared with me", "Posts"]],
      ["Settings", "studio:account", []],
    ]);
  });

  it("lists tasks and opportunities as types in Work without their pages", () => {
    const work = sectionOf(
      {
        ...full,
        workspaces: [page("studio:work", "Work", "work")],
      },
      "work",
    );
    expect(work?.items.map((item) => item.key)).toEqual([
      "type:action-item",
      "type:project",
      "type:opportunity",
    ]);
  });

  it("names projects once: their own page, not a storage type beside it", () => {
    expect(
      sectionPages(sectionOf(full, "work")).filter(
        (entry) => entry.label === "Projects",
      ),
    ).toHaveLength(1);
  });
});
