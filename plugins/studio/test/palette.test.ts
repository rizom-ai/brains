import { describe, expect, spyOn, test, type Mock } from "bun:test";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { createEditorRoutes } from "../src/editor-routes";
import { paletteGroups } from "../src/palette";
import { studioJumpDestinations } from "../src/jump-destinations";
import {
  studioPaletteSchema,
  type StudioPalette,
} from "../src/palette-contract";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { studioContextOn } from "./studio-plugins";

class PaletteAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "post",
      purpose: "Palette fixture",
      schema: baseEntitySchema,
      frontmatterSchema: z.object({ title: z.string().optional() }),
    });
  }
  fromMarkdown(content: string): Partial<BaseEntity> {
    return { content };
  }
}

// ⌘K in Studio: the pages the caller may open, then the entries that match.
const destinations = [
  {
    id: "workspace:studio:overview",
    title: "Home",
    href: "/studio/workspaces/studio%3Aoverview",
    primary: true,
  },
  {
    id: "chat",
    title: "Chat",
    href: "/studio/chat",
    primary: true,
    keywords: ["ask", "conversation"],
  },
  {
    id: "collection:post",
    title: "Posts",
    sub: "Library",
    href: "/studio/entities/post",
  },
];
const entry = {
  id: "post:commons",
  title: "The Commons",
  sub: "Post",
  href: "/studio/entities/post/commons",
};

describe("the palette's groups", () => {
  test("offers the main pages before anything is typed", () => {
    expect(paletteGroups({ query: "", destinations, entries: [] })).toEqual({
      groups: [
        {
          id: "pages",
          label: "Pages",
          items: [
            {
              id: "workspace:studio:overview",
              title: "Home",
              href: "/studio/workspaces/studio%3Aoverview",
            },
            { id: "chat", title: "Chat", href: "/studio/chat" },
          ],
        },
      ],
    });
  });

  test("matches pages by title, place and keyword, then lists entries", () => {
    expect(
      paletteGroups({
        query: "ask",
        destinations,
        entries: [],
      }).groups[0]?.items.map((item) => item.title),
    ).toEqual(["Chat"]);
    expect(
      paletteGroups({ query: "posts", destinations, entries: [entry] }),
    ).toEqual({
      groups: [
        {
          id: "pages",
          label: "Pages",
          items: [
            {
              id: "collection:post",
              title: "Posts",
              sub: "Library",
              href: "/studio/entities/post",
            },
          ],
        },
        { id: "entries", label: "Entries", items: [entry] },
      ],
    });
  });

  test("finds installed providers and automations only in their own admin workspace", async () => {
    const context = await studioContextOn(createMockShell());
    const connection = {
      kind: "connection" as const,
      id: "mail",
      title: "Email",
      limit: 1,
      fields: [],
      group: "Mail",
      guidance: "Not searchable",
      description: "Mail",
    };
    spyOn(context, "ownerSurfaces").mockReturnValue([
      { kind: "models", id: "models" },
      {
        ...connection,
        workspace: "models",
        id: "ai-example",
        title: "Example AI",
      },
      {
        ...connection,
        variants: [{ id: "relay", title: "Example Relay", fields: [] }],
      },
      {
        kind: "capability",
        id: "digest",
        title: "Daily digest",
        group: "News",
        description: "News",
        resume: "Resume",
      },
    ]);
    const workspaceRegistry = new StudioWorkspaceRegistry();
    workspaceRegistry.register({
      id: "example:billing",
      pluginId: "example",
      label: "Billing",
      keywords: ["Guest AI budget", "Billing settings"],
      priority: 10,
      permission: "admin",
      rendererName: "DeclarativeOperatorWorkspace",
      accessHandler: () => true,
      dataProvider: async () => {
        throw new Error("Discovery must not read workspace data");
      },
    });
    const find = async (
      query: string,
      permissionLevel: "admin" | "trusted" | "public" = "admin",
    ): Promise<StudioPalette["groups"]> =>
      paletteGroups({
        query,
        entries: [],
        destinations: await studioJumpDestinations({
          context,
          routePath: "/studio",
          permissionLevel,
          workspaceRegistry,
          hasChat: false,
          entityDisplay: undefined,
        }),
      }).groups;
    for (const [query, title] of [
      ["Example AI", "Models"],
      ["Example Relay", "Connections"],
      ["Daily digest", "Capabilities"],
      ["Embeddings", "Models"],
      ["Automation settings", "Capabilities"],
      ["Integrations", "Connections"],
      ["Guest AI budget", "Billing"],
    ] as const) {
      expect(await find(query)).toMatchObject([
        { items: [{ title, sub: query }] },
      ]);
      expect(await find(query, "trusted")).toEqual([]);
      expect(await find(query, "public")).toEqual([]);
    }
    expect(await find("Not searchable")).toEqual([]);
    expect((await find("budget"))[0]?.items[0]?.title).toBe("Billing");
    expect((await find("Passkeys", "public"))[0]?.items[0]?.title).toBe(
      "Account",
    );
    expect(
      (await find("Settings"))[0]?.items.map((item) => item.title),
    ).toEqual([
      "Settings",
      "Capabilities",
      "Billing",
      "Connections",
      "Models",
      "Account",
    ]);
    expect(
      (await find("Settings", "trusted"))[0]?.items.map((item) => item.title),
    ).toEqual(["Account"]);
  });

  test("an exact page stays in reach beyond the first eight partial matches", () => {
    const pages = Array.from({ length: 9 }, (_, index) => ({
      id: `archive-${index}`,
      title: `Archive ${index}`,
      href: `/archive/${index}`,
    }));
    const result = paletteGroups({
      query: "archive",
      destinations: [
        ...pages,
        { id: "archive", title: "Archive", href: "/archive" },
      ],
      entries: [],
    });
    expect(result.groups[0]?.items[0]?.title).toBe("Archive");
  });

  test("leaves out a group with nothing in it", () => {
    expect(
      paletteGroups({ query: "zzz", destinations, entries: [] }).groups,
    ).toEqual([]);
  });
});

// The route answers any signed-in member, not only admins, as they may read.
describe("the palette route", () => {
  type EntityService = ReturnType<
    ReturnType<typeof createMockShell>["getEntityService"]
  >;
  async function fixture(): Promise<{
    routes: ReturnType<typeof createEditorRoutes>;
    search: Mock<EntityService["search"]>;
    stored: Mock<EntityService["getEntityRaw"]>;
    lookup: (
      body: unknown,
      headers?: Record<string, string>,
    ) => Promise<Response>;
    found: BaseEntity;
  }> {
    const shell = createMockShell();
    shell
      .getEntityRegistry()
      .registerEntityType("post", baseEntitySchema, new PaletteAdapter());
    const found: BaseEntity = {
      id: "commons",
      entityType: "post",
      content: "# The Commons",
      contentHash: "h",
      created: "2026-11-01T00:00:00.000Z",
      updated: "2026-11-02T00:00:00.000Z",
      visibility: "shared",
      metadata: { title: "The Commons" },
    };
    const search = spyOn(shell.getEntityService(), "search").mockResolvedValue([
      { entity: found, score: 1, excerpt: "" },
    ]);
    const stored = spyOn(shell.getEntityService(), "getEntityRaw");
    const context = await studioContextOn(shell);
    const routes = createEditorRoutes({
      routePath: "/studio",
      getContext: () => context,
      getEntityDisplay: () => undefined,
      workspaceRegistry: new StudioWorkspaceRegistry(),
      resolveAuthPrincipal: async () => ({
        userId: "user",
        personId: "person",
        displayName: "Reader",
        role: "trusted",
        status: "active",
        permissionLevel: "trusted",
        isAnchor: false,
      }),
    });
    const related = routes.find(
      (candidate) =>
        candidate.path === "/studio/api/related-entries" &&
        candidate.method === "POST",
    );
    if (!related) throw new Error("Missing related entries route");
    const lookup = (
      body: unknown,
      headers: Record<string, string> = {},
    ): Promise<Response> =>
      Promise.resolve(
        related.handler(
          new Request("https://example.com/studio/api/related-entries", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Origin: "https://example.com",
              ...headers,
            },
            body: JSON.stringify(body),
          }),
        ),
      );
    return { routes, search, stored, lookup, found };
  }

  test("searches as the member, showing close entries but never commands, profiles or raw content", async () => {
    const { lookup, search, found } = await fixture();
    search.mockResolvedValue([
      {
        entity: { ...found, entityType: "anchor-profile" },
        score: 0.95,
        excerpt: "",
      },
      { entity: found, score: 0.68, excerpt: "private excerpt" },
      { entity: { ...found, id: "alternative" }, score: 0.66, excerpt: "" },
      { entity: { ...found, id: "unrelated" }, score: 0.52, excerpt: "" },
    ]);
    const response = await lookup({ query: "Where is the commons?" });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(search.mock.calls[0]?.[0]).toEqual({
      query: "Where is the commons?",
      options: { limit: 6, visibilityScope: "shared", minScore: 0.5 },
    });
    const text = await response.text();
    expect(text).not.toContain("private excerpt");
    expect(text).not.toContain("# The Commons");
    const body = studioPaletteSchema.parse(JSON.parse(text));
    expect(body.groups.map((g) => g.id)).toEqual(["entries"]);
    expect(body.groups[0]?.items.map((item) => item.href)).toEqual([
      "/studio/entities/post/commons",
      "/studio/entities/post/alternative",
    ]);
  });

  test("a deliberate link lookup uses normal search relevance and the caller's scope", async () => {
    const { lookup, search, found } = await fixture();
    search.mockResolvedValue([{ entity: found, score: 0.4, excerpt: "" }]);
    const response = await lookup({ link: "Commons" });
    expect(response.status).toBe(200);
    expect(search.mock.calls[0]?.[0]).toEqual({
      query: "Commons",
      options: { limit: 6, visibilityScope: "shared" },
    });
    expect(
      studioPaletteSchema.parse(await response.json()).groups[0]?.items[0]
        ?.href,
    ).toBe("/studio/entities/post/commons");
    expect((await lookup({ link: "Commons", query: "other" })).status).toBe(
      400,
    );
  });

  test("distinguishes an unavailable search from no matches and rejects a caller-supplied scope", async () => {
    const { lookup, search } = await fixture();
    for (const body of [
      { query: " " },
      { query: "a".repeat(12001) },
      { query: "abc", visibilityScope: "restricted" },
    ])
      expect((await lookup(body)).status).toBe(400);
    expect(search).not.toHaveBeenCalled();
    search.mockResolvedValueOnce([]);
    expect(await (await lookup({ query: "abc" })).json()).toEqual({
      groups: [],
    });
    search.mockRejectedValueOnce(new Error("private diagnostic"));
    const failed = await lookup({ query: "abc" });
    expect(failed.status).toBe(503);
    expect(await failed.text()).not.toContain("private diagnostic");
  });

  test("names a found entry by the title in its header, which a search leaves out", async () => {
    const { lookup, search, stored, found } = await fixture();
    const untitled = { ...found, metadata: {}, content: "Two spaces." };
    search.mockResolvedValue([{ entity: untitled, score: 1, excerpt: "" }]);
    stored.mockResolvedValue({
      ...untitled,
      content: "---\ntitle: Office parking\n---\nTwo spaces.",
    });
    const titles = async (): Promise<string[]> =>
      studioPaletteSchema
        .parse(await (await lookup({ query: "parking" })).json())
        .groups.flatMap(({ items }) => items.map(({ title }) => title));
    expect(await titles()).toEqual(["Office parking"]);
    expect(stored.mock.calls[0]?.[0]).toMatchObject({
      visibilityScope: "shared",
      source: true,
    });
    stored.mockResolvedValue(null);
    expect(await titles()).toEqual(["commons"]);
  });

  test("refuses a cross-site request or a body that is not JSON before searching", async () => {
    const { lookup, search } = await fixture();
    expect(
      (await lookup({ query: "abc" }, { Origin: "https://other.test" })).status,
    ).toBe(403);
    expect(
      (await lookup({ query: "abc" }, { "Content-Type": "text/plain" })).status,
    ).toBe(415);
    expect(search).not.toHaveBeenCalled();
  });

  async function route(query: string): Promise<{
    body: StudioPalette;
    searched: unknown[];
  }> {
    const { routes, search } = await fixture();
    const palette = routes.find(
      (candidate) =>
        candidate.path === "/studio/api/palette" && candidate.method === "GET",
    );
    if (!palette) throw new Error("Missing palette route");
    const response = await palette.handler(
      new Request(
        `https://example.com/studio/api/palette?q=${encodeURIComponent(query)}`,
      ),
    );
    expect(response.status).toBe(200);
    return {
      body: studioPaletteSchema.parse(await response.json()),
      searched: search.mock.calls.map(([request]) => request),
    };
  }

  test("finds entries as a trusted member may read them", async () => {
    const { body, searched } = await route("commons");
    expect(searched).toEqual([
      { query: "commons", options: { limit: 6, visibilityScope: "shared" } },
    ]);
    expect(body.groups.at(-1)).toEqual({
      id: "entries",
      label: "Entries",
      items: [
        {
          id: "post:commons",
          title: "The Commons",
          sub: "Post",
          href: "/studio/entities/post/commons",
        },
      ],
    });
  });

  test("searches nothing for a single letter", async () => {
    const { searched } = await route("c");
    expect(searched).toEqual([]);
  });
});

describe("workspace actions in the palette", () => {
  const actions = [
    {
      workspaceId: "site-builder:site",
      workspaceLabel: "Site",
      name: "build-preview",
      label: "Build preview",
    },
  ];

  test("come first, run their action, then open their page", () => {
    expect(
      paletteGroups({
        query: "",
        destinations: [],
        entries: [],
        actions,
        routePath: "/studio",
      }).groups,
    ).toEqual([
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
    ]);
  });

  test("open their page with their form when they ask for something", () => {
    expect(
      paletteGroups({
        query: "",
        destinations: [],
        entries: [],
        actions: [
          {
            workspaceId: "admin:administration",
            workspaceLabel: "Administration",
            name: "create-invitation",
            label: "Invite someone",
            opens: true,
          },
        ],
        routePath: "/studio",
      }).groups[0]?.items,
    ).toEqual([
      {
        id: "admin:administration:create-invitation",
        title: "Invite someone",
        sub: "Administration",
        href: "/studio/workspaces/admin%3Aadministration#action-create-invitation",
      },
    ]);
  });

  test("match by their label or their page", () => {
    const titles = (query: string): string[] =>
      paletteGroups({
        query,
        destinations: [],
        entries: [],
        actions,
      }).groups.flatMap((group) => group.items.map((item) => item.title));
    expect(titles("site")).toEqual(["Build preview"]);
    expect(titles("sync")).toEqual([]);
  });
});
