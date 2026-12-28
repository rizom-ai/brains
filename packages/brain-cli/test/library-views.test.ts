import { expect, it, spyOn } from "bun:test";
import { z } from "@brains/utils/zod";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { authServiceOf } from "@brains/auth-service";
import { createTestDirectory } from "@brains/test-utils";
import {
  CARD_LIBRARY,
  OPPORTUNITY_LIBRARY,
  registerCardLibrary,
  registerOpportunityLibrary,
} from "./helpers/entry-libraries";
import { createFullPresetApp, fullPresetYaml } from "./helpers/full-preset-app";

it("keeps the Library selection across views without granting workspace or record access", async () => {
  const dir = await createTestDirectory();
  const app = createFullPresetApp(
    dir.dir,
    fullPresetYaml + "add: [action-board, opportunity]\n",
    (config) => ({
      ...config,
      shellConfig: {
        ...config.shellConfig,
        encryptionKey: crypto.randomUUID(),
      },
    }),
  );
  try {
    await app.migrate();
    await app.initialize(
      { mode: "startup-check" },
      { migrationsCompleted: true },
    );
    const shell = app.getShell(),
      auth = authServiceOf(shell.getAuthRegistry()),
      store = shell.getEntityService();
    registerCardLibrary(shell);
    registerOpportunityLibrary(shell);
    async function reader(role: "admin" | "trusted"): Promise<{
      userId: string;
      get: (
        path: string,
        expected?: string,
        body?: unknown,
      ) => Promise<Response>;
      view: (type: string, provider: string, mode: string) => Promise<Response>;
    }> {
      const { userId } = await auth.createUser({ role, displayName: role });
      const cookie =
        (await auth.createAuthSession(userId)).cookie.split(";")[0] ?? "";
      const get = async (
        path: string,
        expected = userId,
        body?: unknown,
      ): Promise<Response> => {
        const url = new URL(
          path.startsWith("/") ? path : "/studio/api/" + path,
          "https://studio.test",
        );
        const route = shell
          .getPluginWebRoutes()
          .find(
            (r) =>
              r.fullPath === url.pathname &&
              r.definition.method === (body ? "POST" : "GET"),
          );
        if (!route) throw Error(path);
        return route.definition.handler(
          new Request(url, {
            headers: {
              cookie,
              "X-Studio-Principal": expected,
              origin: url.origin,
              "Content-Type": "application/json",
            },
            ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
          }),
        );
      };
      const view = (
        type: string,
        provider: string,
        mode: string,
      ): Promise<Response> =>
        get(
          "hierarchy?" +
            new URLSearchParams({
              type,
              libraryView: provider,
              presentation: mode,
              limit: "100",
              scope: "collection",
            }),
        );
      return { get, view, userId };
    }
    const admin = await reader("admin"),
      member = await reader("trusted");
    const create = (
      entityType: string,
      id: string,
      fields: Record<string, unknown>,
    ): ReturnType<typeof store.createEntityFromMarkdown> =>
      store.createEntityFromMarkdown({
        input: {
          entityType,
          id,
          markdown: generateMarkdown(
            { visibility: "shared", ...fields },
            "# " + id + "\n\nNot part of the preview.",
          ),
        },
      });
    for (let i = 0; i < 25; i++)
      await create("action-item", `field-${i}`, {
        origin: "board",
        status: i === 0 ? "blocked" : i <= 2 ? "open" : "done",
        capturedAt: "2026-10-01T09:00:00.000Z",
        ...(i === 2
          ? { assignedTo: [{ id: "user:" + member.userId, name: "Member" }] }
          : {}),
        ...(i === 24 ? { visibility: "restricted" } : {}),
      });
    for (const [id, deadline] of [
      ["call", "2026-10-08"],
      ["other", "2026-12-04"],
      ["undated", ""],
    ] as const)
      await create("opportunity", id, {
        title: id,
        visibility: "restricted",
        kind: "grant",
        applicant: "foundation",
        status: "watch",
        ...(deadline ? { deadline } : {}),
        ...(id === "call"
          ? { place: "Pier", latitude: 0, longitude: 4.2 }
          : id === "other"
            ? { place: "Marsh" }
            : {}),
      });
    const nav = z.object({
      workspaces: z.array(
        z.object({
          id: z.string(),
          lifecycle: z
            .object({
              entityType: z.string().optional(),
              libraryViews: z.unknown().optional(),
            })
            .optional(),
        }),
      ),
    });
    const descriptors = nav.parse(
      await (await admin.get("types")).json(),
    ).workspaces;
    const board = descriptors.find((w) => w.id === CARD_LIBRARY),
      agenda = descriptors.find((w) => w.id === OPPORTUNITY_LIBRARY);
    // Cards and opportunities have one page each, so the Library has no other.
    for (const own of [
      "action-board:board",
      "opportunity-agenda:opportunities",
    ]) {
      const page = descriptors.find((w) => w.id === own);
      expect(page?.lifecycle).toBeDefined();
      expect(page?.lifecycle).not.toHaveProperty("libraryViews");
    }
    expect(agenda?.lifecycle?.libraryViews).toEqual({
      version: 1,
      board: true,
      calendar: { field: "deadline", label: "Deadline" },
      timeline: true,
      map: { place: "place", latitude: "latitude", longitude: "longitude" },
    });
    if (!board || !agenda) throw Error("Missing view provider");
    expect(
      nav
        .parse(await (await member.get("types")).json())
        .workspaces.some((w) => w.id === agenda.id),
    ).toBe(false);
    const result = z.object({
      rows: z.array(
        z.strictObject({
          id: z.string(),
          title: z.string(),
          status: z.string(),
          date: z.string().optional(),
          place: z.string().optional(),
          latitude: z.number().optional(),
          longitude: z.number().optional(),
        }),
      ),
    });
    async function read(
      response: Response,
    ): Promise<z.output<typeof result>["rows"]> {
      expect(response.status, await response.clone().text()).toBe(200);
      return result.parse(await response.json()).rows;
    }
    const items = await read(
      await member.view("action-item", board.id, "board"),
    );
    expect(items.map((r) => r.id).sort()).toEqual(
      Array.from({ length: 24 }, (_, i) => "field-" + i).sort(),
    );
    const ordinary = z.object({
      entities: z.array(z.object({ id: z.string() })),
      total: z.number(),
    });
    const native = ordinary.parse(
      await (
        await member.get(
          "hierarchy?type=action-item&limit=100&scope=collection",
        )
      ).json(),
    );
    expect(items.map((r) => r.id)).toEqual(native.entities.map((r) => r.id));
    expect(native.total).toBe(items.length);
    const filtered = `hierarchy?type=action-item&libraryView=${board.id}&presentation=board&status=open`;
    expect((await read(await member.get(filtered))).map((r) => r.id)).toEqual(
      items.filter((r) => r.status === "open").map((r) => r.id),
    );
    expect((await member.get(filtered, admin.userId)).status).toBe(404);
    expect(items.filter((r) => r.status === "open")).toHaveLength(2);
    expect(items.find((r) => r.id === "field-0")?.status).toBe("blocked");
    const byPlace = "hierarchy?type=opportunity&place=Pier";
    const input = {
      entityType: "opportunity",
      provider: agenda.id,
      mode: "map",
      query: { scope: "collection", place: "Pier" },
    };
    const saved = await admin.get("library-context", admin.userId, input);
    expect(saved.status).toBe(200);
    const { id } = z.object({ id: z.uuid() }).parse(await saved.json());
    const ref = `library-context?id=${id}`;
    const handoff = {
      version: 1,
      sourceId: "studio-library",
      itemId: id,
      titleSeed: "Private selection",
    };
    const chatPath = "/api/chat/context-sessions";
    const started = await admin.get(chatPath, admin.userId, handoff);
    expect(started.status, await started.clone().text()).toBe(200);
    const thread = z
      .object({ conversationId: z.string() })
      .parse(await started.json());
    expect(
      await (await admin.get(chatPath, admin.userId, handoff)).json(),
    ).toEqual(thread);
    expect((await member.get(chatPath, member.userId, handoff)).status).toBe(
      409,
    );
    // A live Studio page and an encrypted Library selection are different contexts.
    // Even the same owner cannot replace a private Map with a broader page.
    const page = "opportunity-agenda:opportunities",
      query = { view: "list" };
    const pagePath = `workspace?${new URLSearchParams({ id: page, ...query })}`;
    const { workspace } = z
      .object({ workspace: z.object({ pageVersion: z.string().length(64) }) })
      .parse(await (await admin.get(pagePath)).json());
    const messages = [
      {
        role: "user",
        parts: [{ type: "text", text: "What about the first one?" }],
      },
    ];
    const turnOnPage = (
      conversationId: string,
      version: string,
    ): Promise<Response> =>
      admin.get("/api/chat", admin.userId, {
        id: conversationId,
        viewing: { page, query, pageVersion: version },
        messages,
      });
    const mixed = await turnOnPage(
      thread.conversationId,
      workspace.pageVersion,
    );
    expect(mixed.status).toBe(409);
    expect(await mixed.text()).toContain("Page unavailable");
    expect((await member.get(pagePath)).status).toBe(404);
    const ask = await admin.get(chatPath, admin.userId, {
      version: 1,
      sourceId: "studio-page",
      itemId: page,
      titleSeed: "Opportunities",
    });
    const pageThread = z
      .object({ conversationId: z.string() })
      .parse(await ask.json());
    expect(pageThread.conversationId).not.toBe(thread.conversationId);
    // A version nobody was shown stops no question, and opens nothing either.
    const unknown = "0".repeat(64);
    const stale = await admin.get("/api/chat", admin.userId, {
      id: pageThread.conversationId,
      viewing: { query, pageVersion: unknown },
      messages,
    });
    expect(stale.status).toBe(200);
    await stale.text();
    for (const pageVersion of [unknown, workspace.pageVersion]) {
      const refused = await member.get("/api/chat", member.userId, {
        id: `web-${crypto.randomUUID()}`,
        viewing: { page, query, pageVersion },
        messages,
      });
      expect(refused.status).toBe(409);
    }
    expect((await member.get(ref)).status).toBe(404);
    expect((await admin.get(ref, member.userId)).status).toBe(404);
    expect(await (await admin.get(ref)).json()).toMatchObject({
      selection: input,
      total: 1,
    });
    expect(
      (await member.get("library-context", member.userId, input)).status,
    ).toBe(404);
    expect(await (await admin.get(byPlace)).json()).toMatchObject({ total: 1 });
    for (const presentation of ["board", "calendar", "timeline", "map"])
      expect(
        (
          await read(
            await admin.get(
              `${byPlace}&libraryView=${agenda.id}&presentation=${presentation}`,
            ),
          )
        ).map((r) => r.id),
      ).toEqual(["call"]);
    expect((await admin.get(`${byPlace}&place=Marsh`)).status).toBe(400);
    expect((await member.get(byPlace)).status).not.toBe(200);
    const points = await read(
      await admin.view("opportunity", agenda.id, "map"),
    );
    expect(points.find((r) => r.id === "call")).toMatchObject({
      place: "Pier",
      latitude: 0,
      longitude: 4.2,
    });
    expect(points.find((r) => r.id === "other")).not.toHaveProperty("latitude");
    expect(
      (await member.view("opportunity", agenda.id, "map")).status,
    ).not.toBe(200);
    expect((await admin.view("action-item", board.id, "timeline")).status).toBe(
      400,
    );
    const dates = await read(
      await admin.view("opportunity", agenda.id, "calendar"),
    );
    expect(dates).toEqual(
      await read(await admin.view("opportunity", agenda.id, "board")),
    );
    expect(
      await read(await admin.view("opportunity", agenda.id, "timeline")),
    ).toEqual(dates);
    expect(dates.every((r) => r.place === undefined)).toBe(true);
    expect(dates.map((r) => r.date ?? "none").sort()).toEqual([
      "2026-10-08",
      "2026-12-04",
      "none",
    ]);
    expect(
      (await member.view("opportunity", agenda.id, "calendar")).status,
    ).toBe(404);
    expect((await admin.view("action-item", board.id, "calendar")).status).toBe(
      400,
    );
    expect((await admin.view("action-item", agenda.id, "board")).status).toBe(
      404,
    );
    const opportunityList = ordinary.parse(
      await (
        await admin.get("hierarchy?type=opportunity&scope=collection")
      ).json(),
    );
    expect(dates.map((row) => row.id)).toEqual(
      opportunityList.entities.map((row) => row.id),
    );
    for (const extra of [
      "&project=other",
      "&presentation=calendar",
      "&offset=20",
      "&sort=bogus",
    ])
      expect((await member.get(filtered + extra)).status).toBe(400);
    const original = store.queryEntityHierarchy.bind(store);
    const pages = spyOn(store, "queryEntityHierarchy");
    const load = (): Promise<Response> =>
      member.view("action-item", board.id, "board");
    try {
      const pageSchema = result.extend({
        offset: z.number(),
        total: z.number(),
        next: z.number().nullable(),
      });
      const large = async (
        type: string,
        provider: string,
        mode: string,
        offset: number,
      ): Promise<Response> =>
        admin.get(
          `hierarchy?type=${type}&libraryView=${provider}&presentation=${mode}&limit=100&offset=${offset}`,
        );
      pages.mockImplementation(async (request) => {
        const page = await original({ ...request, offset: 0 });
        const template = page.entities[0];
        if (!template) throw Error("Missing fixture");
        const start = request.offset ?? 0;
        return {
          ...page,
          offset: start,
          totalEntities: 501,
          entities: Array.from(
            { length: Math.min(request.limit ?? 100, 501 - start) },
            (_, n) => ({
              ...template,
              entity: { ...template.entity, id: `record-${start + n}` },
            }),
          ),
        };
      });
      for (const [type, provider, mode] of [
        ["action-item", board.id, "board"],
        ["opportunity", agenda.id, "calendar"],
      ] as const) {
        const ids = new Set<string>();
        let cursor: number | null = 0;
        while (cursor !== null) {
          const response = await large(type, provider, mode, cursor);
          expect(response.status).toBe(200);
          const page: z.output<typeof pageSchema> = pageSchema.parse(
            await response.json(),
          );
          expect(page.total).toBe(501);
          expect(page.offset).toBe(cursor);
          expect(page.next).toBe(cursor === 500 ? null : cursor + 100);
          for (const row of page.rows) ids.add(row.id);
          cursor = page.next;
        }
        expect(ids.size).toBe(501);
      }
      pages.mockImplementation((request) =>
        original({ ...request, offset: 0 }),
      );
      expect((await large("action-item", board.id, "board", 100)).status).toBe(
        409,
      );
      pages.mockImplementation(async (request) => {
        const page = await original(request);
        return {
          ...page,
          entities: page.entities.map((e) => page.entities[0] ?? e),
        };
      });
      expect((await load()).status).toBe(409);
      const registry = shell.getStudioWorkspaceRegistry();
      const provider = registry.get(board.id);
      if (!provider) throw new Error("Missing card library");
      expect(typeof provider.libraryProvider).toBe("function");
      pages.mockImplementation(async (request) => {
        const page = await original(request);
        registry.withdraw(provider.pluginId, board.id);
        return page;
      });
      expect((await load()).status).toBe(404);
      expect((await load()).status).toBe(404);
      pages.mockImplementation(original);
      registry.register(provider);
      expect((await load()).status).toBe(200);
      const mapProvider = registry.get(agenda.id);
      if (!mapProvider) throw Error("Missing map provider");
      expect(registry.withdraw(mapProvider.pluginId, agenda.id)).toBe(true);
      expect((await admin.view("opportunity", agenda.id, "map")).status).toBe(
        404,
      );
      expect((await admin.get(byPlace)).status).toBe(404);
      expect((await admin.get(ref)).status).toBe(404);
      const turn = await admin.get("/api/chat", admin.userId, {
        id: thread.conversationId,
        messages: [
          {
            role: "user",
            parts: [{ type: "text", text: "Show those on a calendar" }],
          },
        ],
      });
      expect(turn.status).toBe(409);
      expect(await turn.text()).toContain("Private selection unavailable");
      expect((await admin.get(chatPath, admin.userId, handoff)).status).toBe(
        409,
      );
      // Removing the private provider does not remove the independent workspace.
      expect((await admin.get(pagePath)).status).toBe(200);
      registry.register(mapProvider);
      expect(await (await admin.get(ref)).json()).toMatchObject({
        selection: input,
        total: 1,
      });
      expect(
        await (await admin.get(chatPath, admin.userId, handoff)).json(),
      ).toEqual(thread);
      expect(
        await read(await admin.view("opportunity", agenda.id, "map")),
      ).toEqual(points);
    } finally {
      pages.mockRestore();
    }
  } finally {
    await app.stop();
    await dir.cleanup();
  }
}, 30000);
