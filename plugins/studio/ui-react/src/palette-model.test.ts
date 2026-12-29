import { describe, expect, it } from "bun:test";
import { paletteSections, stepActive, type PaletteItem } from "./palette-model";

const types = [
  {
    entityType: "post",
    singularLabel: "Post",
    classification: "content",
    isSingleton: false,
    canCreate: true,
  },
  {
    entityType: "note",
    singularLabel: "Note",
    classification: "content",
    isSingleton: false,
    canCreate: true,
  },
  {
    entityType: "prompt",
    singularLabel: "Prompt",
    classification: "system",
    isSingleton: false,
    canCreate: true,
  },
  {
    entityType: "site-info",
    singularLabel: "Site info",
    classification: "content",
    isSingleton: true,
    canCreate: true,
  },
  {
    entityType: "topic",
    singularLabel: "Topic",
    classification: "content",
    isSingleton: false,
    canCreate: false,
  },
];

const remote = {
  groups: [
    {
      id: "pages" as const,
      label: "Pages",
      items: [{ id: "chat", title: "Chat", href: "/studio/chat" }],
    },
  ],
};

// ⌘K: what is open first, then what you can do, then where you can go.
describe("the palette's sections", () => {
  it("narrows the same matches without offering a shortcut outside its scope", () => {
    const input = {
      query: "post",
      types,
      hasChat: true,
      openEntry: { typeLabel: "post" },
      remote: {
        groups: [
          ...remote.groups,
          {
            id: "entries" as const,
            label: "Entries",
            items: [{ id: "post:a", title: "Post", href: "/a" }],
          },
        ],
      },
    };
    expect(
      paletteSections({ ...input, scope: "Entries" }).map((s) => s.id),
    ).toEqual(["entries"]);
    expect(
      paletteSections({ ...input, scope: "Pages" }).map((s) => s.id),
    ).toEqual(["pages"]);
    expect(
      paletteSections({ ...input, scope: "Actions" })
        .flatMap((s) => s.items)
        .map((item) => item.command.kind),
    ).toContain("ask-entry");
    expect(paletteSections({ ...input, scope: "All" }).at(-1)?.id).toBe("chat");
    expect(
      paletteSections({
        ...input,
        query: "",
        remote: null,
        scope: "Entries",
        recent: [{ key: "post:b", title: "Recent", href: "/b" }],
      }).map((s) => s.id),
    ).toEqual(["recent"]);
  });
  it("offers asking about the open entry first, then actions, then pages", () => {
    const sections = paletteSections({
      query: "",
      types,
      hasChat: true,
      openEntry: { typeLabel: "post" },
      remote,
    });
    expect(sections.map((section) => section.label)).toEqual([
      "For this post",
      "Actions",
      "Pages",
    ]);
    expect(sections[0]?.items).toEqual([
      {
        id: "ask-entry",
        title: "Ask about this post",
        kbd: "⌘J",
        command: { kind: "ask-entry" },
      },
    ]);
    expect(sections[1]?.items.map((item) => item.title)).toEqual([
      "New post",
      "New note",
      "Switch light and dark",
    ]);
  });

  it("matches actions to what is typed, and offers to ask the brain it", () => {
    const sections = paletteSections({
      query: "note",
      types,
      hasChat: true,
      openEntry: null,
      remote: null,
    });
    expect(sections).toEqual([
      {
        id: "actions",
        label: "Actions",
        items: [
          {
            id: "create:note",
            title: "New note",
            command: { kind: "create", entityType: "note" },
          },
        ],
      },
      {
        id: "chat",
        label: "Chat",
        items: [
          {
            id: "ask-brain",
            title: "Ask your brain “note”",
            command: { kind: "ask-brain", question: "note" },
          },
        ],
      },
    ]);
  });

  it("prefers matching destinations to creating content or starting Chat", () => {
    const results = (query: string): string[] =>
      paletteSections({
        query,
        types,
        hasChat: true,
        openEntry: null,
        remote: {
          groups: [
            {
              id: "pages",
              label: "Pages",
              items: [
                { id: "refined", title: "Refined notes", href: "/refined" },
                { id: "notes", title: "Notes", href: "/notes" },
              ],
            },
            {
              id: "entries",
              label: "Entries",
              items: [{ id: "entry", title: "Note", href: "/notes/one" }],
            },
          ],
        },
      }).flatMap((section) => section.items.map((item) => item.id));
    expect(results(" NOTES ")).toEqual([
      "pages:notes",
      "pages:refined",
      "entries:entry",
      "ask-brain",
    ]);
    expect(results("note")).toEqual([
      "entries:entry",
      "pages:notes",
      "pages:refined",
      "create:note",
      "ask-brain",
    ]);
    expect(results("new note")[0]).toBe("create:note");
  });

  it("ranks an exact provider alias above incidental title matches", () => {
    const sections = paletteSections({
      query: "ai",
      types: [],
      hasChat: true,
      openEntry: null,
      remote: {
        groups: [
          {
            id: "pages",
            label: "Pages",
            items: [
              {
                id: "character",
                title: "Brain characters",
                href: "/character",
              },
              { id: "models", title: "Models", sub: "AI", href: "/models" },
            ],
          },
        ],
      },
    });
    expect(sections[0]?.items[0]?.command).toEqual({
      kind: "open",
      href: "/models",
    });
  });

  it("offers a type's starters beside its empty entry, as the Library's New does", () => {
    const form = {
      entityType: "form",
      singularLabel: "Form",
      classification: "content",
      isSingleton: false,
      canCreate: true,
      starters: [
        {
          id: "contact",
          label: "Contact form — messages to you",
          description: "A name, an email and a message.",
        },
        {
          id: "quiz",
          label: "Quiz — scored questions with results",
          description: "Two scored questions.",
        },
      ],
    };
    const actions = (query: string): PaletteItem[] =>
      paletteSections({
        query,
        types: [form, ...types],
        hasChat: false,
        openEntry: null,
        remote: null,
      }).flatMap((section) => section.items);
    expect(actions("new form")).toEqual([
      {
        id: "create:form:contact",
        title: "New form: Contact form — messages to you",
        sub: "A name, an email and a message.",
        command: { kind: "create", entityType: "form", starter: "contact" },
      },
      {
        id: "create:form:quiz",
        title: "New form: Quiz — scored questions with results",
        sub: "Two scored questions.",
        command: { kind: "create", entityType: "form", starter: "quiz" },
      },
      {
        id: "create:form",
        title: "New form",
        sub: "Empty form",
        command: { kind: "create", entityType: "form" },
      },
    ]);
    // A starter is found by its own words too.
    expect(actions("quiz")).toMatchObject([{ id: "create:form:quiz" }]);
    // Before anything is typed, each type keeps one entry.
    expect(actions("").map((item) => item.title)).toEqual([
      "New form",
      "New post",
      "New note",
      "Switch light and dark",
    ]);
  });

  it("offers nothing Chat would do where the brain has no Chat", () => {
    const titles = paletteSections({
      query: "x",
      types: [],
      hasChat: false,
      openEntry: { typeLabel: "post" },
      remote: null,
    }).flatMap((section) => section.items.map((item) => item.title));
    expect(titles).toEqual([]);
  });
});

describe("moving through the palette", () => {
  it("wraps at either end", () => {
    expect(stepActive(0, -1, 3)).toBe(2);
    expect(stepActive(2, 1, 3)).toBe(0);
    expect(stepActive(0, 1, 0)).toBe(-1);
  });
});

describe("actions a page offers", () => {
  it("join the palette's own actions, and run before their page opens", () => {
    const sections = paletteSections({
      query: "build",
      types: [],
      hasChat: false,
      openEntry: null,
      remote: {
        groups: [
          {
            id: "actions",
            label: "Actions",
            items: [
              {
                id: "site-builder:site:build-preview",
                title: "Build preview",
                sub: "Site",
                href: "/studio/workspaces/site-builder%3Asite",
                run: {
                  workspaceId: "site-builder:site",
                  actionId: "build-preview",
                },
              },
            ],
          },
        ],
      },
    });
    expect(sections).toEqual([
      {
        id: "actions",
        label: "Actions",
        items: [
          {
            id: "actions:site-builder:site:build-preview",
            title: "Build preview",
            sub: "Site",
            command: {
              kind: "run",
              workspaceId: "site-builder:site",
              actionId: "build-preview",
              href: "/studio/workspaces/site-builder%3Asite",
            },
          },
        ],
      },
    ]);
  });
});

describe("the palette's Recent", () => {
  const recent = [
    {
      key: "post:field-notes",
      title: "Field notes",
      sub: "Post",
      href: "/studio/entities/post/field-notes",
    },
    {
      key: "note:ledger",
      title: "Ledger",
      sub: "Note",
      href: "/studio/entities/note/ledger",
    },
  ];

  it("comes first before anything is typed, leaving out the entry already open", () => {
    const sections = paletteSections({
      query: "",
      types,
      hasChat: true,
      openEntry: { typeLabel: "post", key: "post:field-notes" },
      remote,
      recent,
    });
    expect(sections[0]?.label).toBe("Recent");
    expect(sections[0]?.items).toEqual([
      {
        id: "recent:note:ledger",
        title: "Ledger",
        sub: "Note",
        command: { kind: "open", href: "/studio/entities/note/ledger" },
      },
    ]);
  });

  it("steps aside once something is typed", () => {
    const sections = paletteSections({
      query: "led",
      types,
      hasChat: true,
      openEntry: null,
      remote,
      recent,
    });
    expect(sections.map((section) => section.label)).not.toContain("Recent");
  });
});

describe("the palette's actions for the open entry", () => {
  it("offers publishing it when its type can be published, after asking about it", () => {
    const sections = paletteSections({
      query: "",
      types,
      hasChat: true,
      openEntry: { typeLabel: "post", canPublish: true },
      remote,
    });
    const forOpen = sections.find((section) => section.id === "for-open");
    expect(forOpen?.items.map((item) => item.command)).toEqual([
      { kind: "ask-entry" },
      { kind: "publish-entry" },
    ]);
    expect(forOpen?.items[1]?.title).toBe("Publish this post");
  });

  it("offers it even where the brain has no Chat", () => {
    const sections = paletteSections({
      query: "",
      types,
      hasChat: false,
      openEntry: { typeLabel: "post", canPublish: true },
      remote,
    });
    expect(
      sections.find((section) => section.id === "for-open")?.items.length,
    ).toBe(1);
  });
});
