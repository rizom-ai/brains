import { describe, expect, it } from "bun:test";
import { studioTypeGroup, SYSTEM_TYPE_GROUPS } from "./studio-areas";
import type { EntityTypeInfo, StudioWorkspaceInfo } from "./api";
import {
  deriveNavigationModel,
  libraryShelves,
  globalDestinations,
  menuWorkspace,
  sectionHasList,
} from "./studio-navigation-model";
import { studioTypeHierarchy } from "../../src/config";

function type(
  entityType: string,
  classification: EntityTypeInfo["classification"] = "content",
): EntityTypeInfo {
  return {
    entityType,
    classification,
    label: entityType,
    singularLabel: entityType,
    isSingleton: false,
    hasBody: true,
    count: 1,
    hierarchy: studioTypeHierarchy(entityType),
    capabilities: {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      canExtract: false,
      canPublish: false,
      canAssist: false,
    },
  };
}

function workspace(
  id: string,
  section: StudioWorkspaceInfo["section"],
): StudioWorkspaceInfo {
  return {
    id,
    pluginId: id.split(":")[0] ?? id,
    label: id,
    rendererName: "DeclarativeOperatorWorkspace",
    priority: 1,
    permission: "trusted",
    section,
    entityTypes: [],
  };
}

const systemType = SYSTEM_TYPE_GROUPS[0].types[0];

describe("deriveNavigationModel", () => {
  it("files content types under Library and system types under Brain", () => {
    const model = deriveNavigationModel({
      types: [type("post"), type(systemType, "system")],
      active: null,
    });

    expect(studioTypeGroup(type("post"))).toBe("Content");
    expect(model.libraryTypes.map((info) => info.entityType)).toEqual(["post"]);
    expect(
      model.brainTypeGroups.flatMap((group) =>
        group.types.map((info) => info.entityType),
      ),
    ).toEqual([systemType]);
  });

  it("lists a workspace placed on the Account in no section", () => {
    const model = deriveNavigationModel({
      types: [type(systemType, "system")],
      workspaces: [
        workspace("matrix-server:matrix", "account"),
        workspace("fixture:settings", "brain"),
      ],
      active: null,
    });
    const listed = model.brainTypeGroups.flatMap((group) =>
      (group.workspaces ?? []).map((item) => item.id),
    );

    expect(listed).toContain("fixture:settings");
    expect(listed).not.toContain("matrix-server:matrix");
  });

  it("lists a kind only on the page that is its list, for whoever has that page", () => {
    const board: StudioWorkspaceInfo = {
      ...workspace("tasks:board", "library"),
      opens: {
        entityType: "task",
        queryKey: "card",
        list: { view: "list" },
        globalShortcut: "Board",
      },
    };
    const types = [type("post"), type("task")];
    const listed = (workspaces: StudioWorkspaceInfo[]): string[] =>
      deriveNavigationModel({
        types,
        workspaces,
        active: null,
      }).libraryTypes.map((info) => info.entityType);
    expect(listed([board])).toEqual(["post"]);
    expect(listed([])).toEqual(["post", "task"]);
  });

  it("stays on Projects while a project's own Board or Calendar shows", () => {
    expect(menuWorkspace("tasks:board", { projectScope: "harbor" })).toBe(
      "studio:projects",
    );
    expect(menuWorkspace("tasks:board", { project: "Harbor" })).toBe(
      "tasks:board",
    );
    expect(menuWorkspace(null, {})).toBeNull();
  });

  it("lists a contained type only inside its container", () => {
    const model = deriveNavigationModel({
      types: [type("book"), { ...type("book-section"), containedIn: "book" }],
      active: "book-section",
    });
    expect(model.libraryTypes.map((info) => info.entityType)).toEqual(["book"]);
    expect(model.types.map((info) => info.entityType)).toEqual(["book"]);
    expect(model.active).toBe("book");
    expect(model.destination).toBe("book");
    expect(model.currentArea).toBe("library");
  });

  it("groups Brain by what a person comes to do, with no group for the rest", () => {
    const model = deriveNavigationModel({
      types: [
        "agent",
        "anchor-profile",
        "grouping-definitions",
        "playbook",
        "prompt",
        "site-info",
      ].map((id) => type(id, "system")),
      workspaces: [
        "admin:administration",
        "directory-sync:sync",
        "studio:appearance",
        "studio:models",
        "studio:connections",
        "studio:capabilities",
        "notifications:notifications",
        "public-spend:spending",
        "web-chat:guest-chat",
        "studio:capacity",
        "studio:cleanup",
        "studio:history",
      ].map((id) => workspace(id, "brain")),
      active: null,
    });
    expect(
      model.brainTypeGroups.map((group) => [
        group.label,
        [
          ...(group.workspaces ?? []).map((page) => page.id),
          ...group.types.map((info) => info.entityType),
        ],
      ]),
    ).toEqual([
      ["Identity", ["anchor-profile"]],
      [
        "Intelligence",
        [
          "studio:models",
          "studio:capabilities",
          "grouping-definitions",
          "playbook",
          "prompt",
        ],
      ],
      ["Site & dashboard", ["studio:appearance", "site-info"]],
      [
        "People & access",
        ["admin:administration", "web-chat:guest-chat", "agent"],
      ],
      [
        "Services",
        [
          "directory-sync:sync",
          "studio:connections",
          "notifications:notifications",
        ],
      ],
      [
        "Upkeep",
        [
          "public-spend:spending",
          "studio:capacity",
          "studio:cleanup",
          "studio:history",
        ],
      ],
    ]);
  });

  it("lists a page a plugin adds to Brain with the services", () => {
    const model = deriveNavigationModel({
      types: [],
      workspaces: [workspace("fixture:settings", "brain")],
      active: null,
    });
    expect(model.brainTypeGroups.map((group) => group.label)).toEqual([
      "Services",
    ]);
  });

  it("places Projects in Chat rather than duplicating them under Brain", () => {
    const types = [type("project", "system")];
    const model = deriveNavigationModel({
      types,
      workspaces: [workspace("web-chat:chat", "chat")],
      active: null,
    });
    expect(model.chatWorkspace?.id).toBe("web-chat:chat");
    expect(model.brainTypeGroups.flatMap((group) => group.types)).toEqual([]);
    expect(
      deriveNavigationModel({ types, active: null }).brainTypeGroups.flatMap(
        (group) => group.types,
      ),
    ).toEqual(types);
  });
  it("classifies custom systems from metadata, not known names or presentation groups", () => {
    const model = deriveNavigationModel({
      types: [type("prompt"), type("custom-machine", "system"), type("topic")],
      active: "custom-machine",
    });
    expect(model.currentArea).toBe("brain");
    expect(model.libraryTypes.map((info) => info.entityType)).toEqual([
      "prompt",
      "topic",
    ]);
    expect(model.brainTypeGroups).toEqual([
      { label: "Upkeep", types: [type("custom-machine", "system")] },
    ]);
    expect(studioTypeGroup(type("site-info"))).toBe("Content");
    expect(studioTypeGroup(type("site-info", "system"))).toBe("Site");
  });

  it("keeps topical collections and publishable references in Insights", () => {
    const model = deriveNavigationModel({
      types: [
        { ...type("reference"), publishRequires: [] },
        type("opportunity"),
        { ...type("topic"), collection: true },
        type("case-study"),
      ],
      active: "topic",
    });
    const shelves = libraryShelves(model);
    expect(shelves.insights.map((info) => info.entityType)).toEqual([
      "topic",
      "opportunity",
      "reference",
    ]);
    expect(shelves.content).toEqual([type("case-study")]);
    expect(shelves.collections).toEqual([]);
    expect(shelves.more).toEqual([]);
  });

  it("offers only declared shortcuts as clean links and keeps independent Library and Home tools", () => {
    const exhibits = {
      ...workspace("visiting:shows", "library"),
      opens: {
        entityType: "show",
        queryKey: "show",
        globalShortcut: "All exhibitions",
      },
    };
    const tools = [
      workspace("outside:news", "home"),
      workspace("paperstage:work", "library"),
      exhibits,
    ];
    expect(globalDestinations(tools, "/studio")).toEqual([
      {
        id: exhibits.id,
        label: "All exhibitions",
        href: "/studio/workspaces/visiting%3Ashows",
      },
    ]);
    expect(globalDestinations(tools.slice(0, 2), "/studio")).toEqual([]);
    const model = deriveNavigationModel({
      types: [],
      active: null,
      workspaces: tools,
    });
    expect(model.homeWorkspaces.map((w) => w.id)).toEqual(["outside:news"]);
    expect(model.libraryWorkspaces.map((w) => w.label)).toContain(
      "All exhibitions",
    );
  });
  it("places each workspace in the section it names", () => {
    const model = deriveNavigationModel({
      types: [type("post")],
      workspaces: [
        workspace("studio:overview", "home"),
        workspace("unified-inbox:inbox", "home"),
        workspace("content-pipeline:publishing", "publish"),
        workspace("site-builder:site", "publish"),
        workspace("linkedin-import:linkedin", "library"),
        workspace("directory-sync:sync", "brain"),
        workspace("admin:administration", "brain"),
        workspace("web-chat:guest-chat", "brain"),
        workspace("studio:account", "brain"),
      ],
      active: "post",
    });
    const ids = (list: StudioWorkspaceInfo[]): string[] =>
      list.map((entry) => entry.id);

    expect(model.overviewWorkspace?.id).toBe("studio:overview");
    expect(ids(model.homeWorkspaces)).toEqual(["unified-inbox:inbox"]);
    expect(ids(model.publishWorkspaces)).toEqual([
      "content-pipeline:publishing",
      "site-builder:site",
    ]);
    expect(ids(model.libraryWorkspaces)).toEqual(["linkedin-import:linkedin"]);
    // Account is reached from the account menu, not a section.
    expect(
      model.brainTypeGroups.map((group) => [
        group.label,
        ids(group.workspaces ?? []),
      ]),
    ).toEqual([
      ["People & access", ["admin:administration", "web-chat:guest-chat"]],
      ["Services", ["directory-sync:sync"]],
    ]);
    expect(model.chatWorkspaces).toEqual([]);
  });

  it("has five sections, each available only when it has somewhere to go", () => {
    const model = deriveNavigationModel({
      types: [type("post")],
      workspaces: [workspace("studio:overview", "home")],
      active: "post",
    });
    expect(model.sections.map((section) => section.label)).toEqual([
      "Home",
      "Library",
      "Publish",
      "Chat",
      "Brain",
    ]);
    expect(
      Object.fromEntries(
        model.sections.map((section) => [section.id, section.available]),
      ),
    ).toEqual({
      home: true,
      library: true,
      publish: false,
      chat: false,
      brain: false,
    });
  });

  it("gives a section the attention its pages ask for", () => {
    const model = deriveNavigationModel({
      types: [],
      workspaces: [
        workspace("studio:overview", "home"),
        workspace("unified-inbox:inbox", "home"),
        workspace("content-pipeline:publishing", "publish"),
      ],
      // Home counts what needs the person across its pages, the Inbox's two
      // among its three; the section counts them once.
      workspaceBadges: {
        "studio:overview": 3,
        "unified-inbox:inbox": 2,
        "content-pipeline:publishing": 0,
      },
      active: null,
    });
    const badge = (id: string): number | undefined =>
      model.sections.find((section) => section.id === id)?.badge;

    expect(badge("home")).toBe(3);
    expect(badge("publish")).toBeUndefined();
    const withoutHome = deriveNavigationModel({
      types: [],
      workspaces: [workspace("unified-inbox:inbox", "home")],
      workspaceBadges: { "unified-inbox:inbox": 2 },
      active: null,
    });
    expect(
      withoutHome.sections.find((section) => section.id === "home")?.badge,
    ).toBe(2);
  });

  it("is in the section of the open workspace", () => {
    const model = deriveNavigationModel({
      types: [type("post")],
      workspaces: [workspace("content-pipeline:publishing", "publish")],
      active: "post",
      activeWorkspace: "content-pipeline:publishing",
    });
    expect(model.currentArea).toBe("publish");
  });

  it("points at the open grouping before any type or workspace", () => {
    const model = deriveNavigationModel({
      types: [type("post")],
      active: "post",
      activeWorkspace: "studio:overview",
      groupings: { items: [], active: "clients", onSelect: () => undefined },
    });

    expect(model.currentArea).toBe("library");
    expect(model.destination).toBe("group:clients");
  });
});

describe("Library's types", () => {
  it("keeps Notes first even when empty, regardless of the route or registration order", () => {
    const types = [
      type("topic"),
      type("newsletter"),
      type("link"),
      { ...type("essay"), publishRequires: [] },
      type("post"),
      type("refined-note"),
      { ...type("note"), count: 0 },
      { ...type("faq"), count: 0 },
    ];
    for (const active of [null, "topic", "faq", "note"]) {
      const shelves = libraryShelves(deriveNavigationModel({ types, active }));
      expect(shelves.content.map((info) => info.entityType)).toEqual([
        "note",
        "refined-note",
        "link",
        "post",
        "newsletter",
        "essay",
      ]);
      expect(shelves.more.map((info) => info.entityType)).toEqual(["faq"]);
    }
  });

  it("keeps every top-level type on exactly one shelf, including empty collections", () => {
    const model = deriveNavigationModel({
      types: [
        type("post"),
        type("note"),
        type("link"),
        type("page"),
        { ...type("newsletter"), count: 0 },
        { ...type("series"), collection: true, count: 0 },
        { ...type("chapter"), containedIn: "page" },
      ],
      workspaces: [workspace("extra:tools", "library")],
      active: "chapter",
    });
    const shelves = libraryShelves(model);
    expect(model.active).toBe("page");
    expect(shelves.content.map((t) => t.entityType)).toEqual([
      "note",
      "link",
      "post",
      "newsletter",
    ]);
    expect(shelves.collections.map((t) => t.entityType)).toEqual(["series"]);
    expect(shelves.more.map((t) => t.entityType)).toEqual(["page"]);
  });

  it("lists only admitted media pages, once, including an empty page", () => {
    const model = deriveNavigationModel({
      types: [type("document")],
      active: null,
      media: {
        counts: { documents: 0 },
        active: "documents",
        onSelect: () => {},
      },
    });
    expect(model.mediaPages.map((page) => page.key)).toEqual(["documents"]);
    expect(model.libraryTypes).toEqual([]);
    expect(model.currentArea).toBe("library");
    expect(model.sections.find((s) => s.id === "library")?.available).toBe(
      true,
    );
  });
});

describe("sections with pages of their own", () => {
  it("lists Chat's other pages under Chat, and nothing when it has none", () => {
    const withExtension = deriveNavigationModel({
      types: [],
      workspaces: [
        workspace("web-chat:chat", "chat"),
        workspace("extension:threads", "chat"),
      ],
      active: null,
    });
    expect(withExtension.chatWorkspace?.id).toBe("web-chat:chat");
    expect(withExtension.chatWorkspaces.map((entry) => entry.id)).toEqual([
      "extension:threads",
    ]);
    expect(sectionHasList(withExtension, "chat")).toBe(true);
    const alone = deriveNavigationModel({
      types: [],
      workspaces: [
        workspace("web-chat:chat", "chat"),
        workspace("web-chat:guest-chat", "brain"),
      ],
      active: null,
    });
    expect(sectionHasList(alone, "chat")).toBe(false);
    expect(sectionHasList(alone, "home")).toBe(false);
  });
});
