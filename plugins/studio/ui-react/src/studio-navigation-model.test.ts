import { describe, expect, it } from "bun:test";
import { navigationTree, type NavigationPage } from "../../src/navigation-tree";
import {
  itemAttention,
  menuWorkspace,
  openNavigationPage,
  sectionAttention,
} from "./studio-navigation-model";
import { studioTypeGroup, systemTypePresentation } from "./studio-areas";

describe("menuWorkspace", () => {
  it("stays on Projects while a project's own Tasks or Calendar shows", () => {
    expect(
      menuWorkspace("action-board:board", { projectScope: "harbor" }),
    ).toBe("studio:projects");
    expect(menuWorkspace("action-board:board", {})).toBe("action-board:board");
    expect(menuWorkspace(null, { projectScope: "harbor" })).toBeNull();
  });
});

describe("what needs you", () => {
  const sections = navigationTree({
    types: [],
    workspaces: [
      { id: "studio:overview", label: "Home", section: "home" },
      { id: "unified-inbox:inbox", label: "Inbox", section: "home" },
      { id: "studio:settings", label: "Settings", section: "settings" },
      { id: "studio:connections", label: "Connections", section: "settings" },
      {
        id: "linkedin-publishing:linkedin",
        label: "LinkedIn",
        section: "settings",
      },
      { id: "studio:account", label: "Account", section: "settings" },
    ],
    groupings: [],
    mediaCounts: {},
  });
  const [home, settings] = sections;
  if (!home || !settings) throw new Error("Missing sections");

  it("counts Home once: its own count has its pages' in it", () => {
    expect(
      sectionAttention(home, {
        "studio:overview": 3,
        "unified-inbox:inbox": 2,
      }),
    ).toBe(3);
  });

  it("adds up a section's pages, the tabs of a line among them", () => {
    const badges = { "linkedin-publishing:linkedin": 2, "studio:account": 1 };
    expect(sectionAttention(settings, badges)).toBe(3);
    const connections = settings.items.find(
      ({ label }) => label === "Connections",
    );
    if (!connections) throw new Error("Missing Connections");
    expect(itemAttention(connections, badges)).toBe(2);
    expect(sectionAttention(settings, undefined)).toBe(0);
  });
});

describe("openNavigationPage", () => {
  it("opens each kind of page the way its kind is opened", () => {
    const opened: string[] = [];
    const log =
      (kind: string) =>
      (id: string): void => {
        opened.push(`${kind} ${id}`);
      };
    const open = (kind: NavigationPage["kind"], id: string): void =>
      openNavigationPage(
        { kind, id },
        {
          onSelect: log("type"),
          onSelectWorkspace: log("workspace"),
          groupings: { items: [], active: null, onSelect: log("grouping") },
          media: { active: null, counts: {}, onSelect: log("media") },
        },
      );
    open("workspace", "studio:brain");
    open("type", "note");
    open("grouping", "topic");
    open("media", "images");
    expect(opened).toEqual([
      "workspace studio:brain",
      "type note",
      "grouping topic",
      "media images",
    ]);
  });
});

describe("a type's kind", () => {
  it("is decided by its classification, not its name", () => {
    expect(
      studioTypeGroup({ entityType: "note", classification: "content" }),
    ).toBe("Content");
    expect(
      studioTypeGroup({ entityType: "site-info", classification: "system" }),
    ).toBe("Site");
    expect(
      studioTypeGroup({ entityType: "custom", classification: "system" }),
    ).toBe("System");
  });

  it("says how a system type is edited", () => {
    expect(systemTypePresentation("prompt")).toBe("document");
    expect(systemTypePresentation("style-guide")).toBe("form");
    expect(systemTypePresentation("note")).toBeUndefined();
  });
});
