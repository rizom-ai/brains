import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type { AuthPrincipal } from "@brains/contracts";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import {
  BaseEntityAdapter,
  parseMarkdownWithFrontmatter,
} from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { PermissionService } from "@brains/templates";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import type { StudioRequestAccess } from "../src/editor-contracts";
import { handleListDocuments } from "../src/editor-document-details";
import {
  handleGetEntities,
  handleGetEntityHierarchy,
} from "../src/editor-entity-read";
import { handleListImages } from "../src/editor-image-details";
import { studioEntryContext } from "../src/entry-context";
import { ownView } from "../src/group-notes";
import { loadStudioHome } from "../src/home-loader";
import { StudioOverviewRegistry } from "../src/overview-workspace";
import { paletteEntries } from "../src/palette";
import { draftAudiences } from "../src/note-draft-contract";
import type { StudioContext } from "../src/studio-context";
import { studioContextOn, studioPlugin } from "./studio-plugins";
import type { StudioPlugin } from "./studio-plugins";

const noteSchema = z.object({
  title: z.string().optional(),
  status: z.enum(["draft", "published"]).optional(),
  publishedAt: z.string().optional(),
  // Declaring the type's own name joins its collection.
  series: z.array(z.string()).max(1).optional(),
});
const briefSchema = z.object({
  title: z.string().meta({ translatable: true }),
});
const titleSchema = z.object({ title: z.string().optional() });

class Adapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string, frontmatterSchema: z.ZodObject) {
    super({
      entityType,
      purpose: `${entityType} fixture`,
      schema: baseEntitySchema,
      frontmatterSchema,
      hasBody: true,
    });
  }
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
  public fromMarkdown(content: string): Partial<BaseEntity> {
    const { metadata } = parseMarkdownWithFrontmatter(
      content,
      z.looseObject({}),
    );
    return { content, metadata };
  }
}

const rows = z.object({
  total: z.number(),
  entities: z.array(z.looseObject({ id: z.string() })),
});
const hierarchy = rows.extend({
  folders: z.array(z.looseObject({ name: z.string() })),
});
const titleRow = z.looseObject({ id: z.string() });
const typeList = z.object({
  types: z.array(z.looseObject({ entityType: z.string(), count: z.number() })),
  mediaCounts: z.object({ documents: z.number().optional() }),
});
const home = z.looseObject({
  now: z.string(),
  drafts: z.array(z.looseObject({ id: z.string() })),
  published: z.array(z.looseObject({ id: z.string() })),
});
const palette = z.object({
  groups: z.array(
    z.looseObject({
      id: z.string(),
      items: z.array(z.looseObject({ id: z.string() })),
    }),
  ),
});

/** Every read of Studio's that lists, counts or finds what a person has. */
const READS: [string, unknown?][] = [
  ["types"],
  ["entities?type=note"],
  ["entities?type=note&sort=created-asc&limit=1&offset=1"],
  ["entities?type=note&q=Minutes"],
  ["entities?type=note&visibility=restricted"],
  ["entities?type=note&id=room:minutes"],
  ["entities?type=note&id=open"],
  ["entities?type=brief"],
  ["entities?type=brief&id=plan"],
  ["entities?type=series"],
  ["schema?type=brief"],
  ["hierarchy?type=note"],
  ["hierarchy?type=note&prefix=%5B%22room%22%5D"],
  ["hierarchy?type=note&q=Minutes"],
  ["hierarchy?type=brief"],
  ["home"],
  ["section?id=work"],
  ["section?id=library"],
  ["section?id=publish"],
  ["palette?q=minutes"],
  ["related-entries", { query: "minutes" }],
  ["collection-members?type=series&id=budget"],
  ["groups/catalog?grouping=series"],
  ["groups/members?grouping=series&value=Budget"],
  ["groups/usage?grouping=series&value=Budget"],
  ["agents?type=note&id=room:minutes"],
  ["document-library"],
  ["document-details?id=ledger"],
  ["document-details?id=handbook"],
];

describe("a group's records throughout Studio", () => {
  let dir: string;
  let service: EntityService;
  let shell: ReturnType<typeof createMockShell>;
  let studio: StudioPlugin;
  let context: StudioContext;
  let backend: ReturnType<typeof authServicePlugin>;
  let auth: ReturnType<typeof authServiceOf>;
  let admin: string;
  let adminId: string;
  let alice: string;
  let bob: string;
  let bobPerson: string;
  let carol: string;
  let guest: string;
  let boardId: string;
  /** What outsiders are answered before a group has any record. */
  let before: Map<string, string[]>;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "studio-group-reach-"));
    const logger = createSilentLogger();
    const registry = EntityRegistry.createFresh(logger);
    const register = (
      type: string,
      schema: z.ZodObject,
      config: Parameters<EntityRegistry["registerEntityType"]>[3] = {},
    ): void =>
      registry.registerEntityType(
        type,
        baseEntitySchema,
        new Adapter(type, schema),
        config,
      );
    register("note", noteSchema);
    register("brief", briefSchema);
    register("document", titleSchema);
    register("image", titleSchema);
    register("series", titleSchema, {
      memberGroup: { label: "Series", multiple: false },
    });
    register("translation", z.looseObject({}), { classification: "system" });
    const dbConfig = { url: `file:${dir}/entities.db` };
    await migrateEntities(dbConfig, logger);
    service = EntityService.createFresh({
      dbConfig,
      embeddingDbConfig: { url: `file:${dir}/embeddings.db` },
      entityRegistry: registry,
      logger,
      jobQueueService: createMockShell().getJobQueueService(),
      embeddingsEnabled: false,
      embeddingService: createRefusingEmbeddingService(),
    });
    shell = createMockShell({ domain: "brain.test", entityService: service });
    spyOn(shell, "getEntityRegistry").mockReturnValue(registry);
    // Nobody but an Admin works on briefs, so only one they read shows them.
    const permissions = new PermissionService({
      entityActions: {
        brief: {
          create: "admin",
          update: "admin",
          delete: "admin",
          extract: "admin",
          publish: "admin",
        },
      },
    });
    shell.getPermissionService = (): PermissionService => permissions;
    backend = authServicePlugin({ storageDir: join(dir, "auth") });
    await backend.register(shell);
    auth = authServiceOf(shell.getAuthRegistry());
    const session = await auth.createAuthSession();
    admin = session.cookie;
    adminId = session.subject;
    const user = async (
      displayName: string,
      role: "trusted" | "public" = "trusted",
    ): Promise<{ cookie: string; personId: string }> => {
      const account = await auth.createUser({
        displayName,
        role,
        status: "active",
      });
      return {
        cookie: (await auth.createAuthSession(account.userId)).cookie,
        personId: account.personId,
      };
    };
    const first = await user("Alice");
    const second = await user("Bob");
    const visitor = await user("Guest", "public");
    alice = first.cookie;
    bob = second.cookie;
    bobPerson = second.personId;
    carol = (await user("Carol")).cookie;
    guest = visitor.cookie;
    boardId = (
      await auth.peopleGroups.apply(adminId, {
        action: "create",
        name: "Board",
      })
    ).id;
    // The guest's account is Public: Studio's own pages are closed to it.
    for (const { personId } of [first, second, visitor])
      await auth.peopleGroups.apply(adminId, {
        action: "add-member",
        groupId: boardId,
        personId,
      });
    studio = studioPlugin();
    await studio.register(shell);
    await studio.finalizeRegistration();
    context = await studioContextOn(shell);

    await add("series", "budget", "shared", { title: "Budget" });
    await add("note", "open", "shared", {
      title: "Open minutes",
      status: "draft",
      series: ["Budget"],
    });
    await add("note", "news", "public", {
      title: "News",
      status: "published",
      publishedAt: "2026-11-01T00:00:00.000Z",
    });
    await add("note", "room:unkept", "restricted", {
      title: "Unkept minutes",
      status: "draft",
      series: ["Budget"],
    });
    await add("brief", "secret", "restricted", { title: "Secret minutes" });
    await add("document", "handbook", "shared", { title: "Handbook" });

    // Counts wait for the groupings to be projected once.
    await service.reprojectRegisteredGroupings();
    expect(await service.ensureGroupingsReady()).toBe(true);

    before = new Map();
    for (const person of [carol, guest]) before.set(person, await all(person));

    await add("note", "room:minutes", "restricted", {
      title: "Board minutes",
      status: "draft",
      series: ["Budget"],
    });
    await add("note", "room:done", "restricted", {
      title: "Done minutes",
      status: "published",
      publishedAt: "2026-11-02T00:00:00.000Z",
    });
    await add("brief", "plan", "restricted", { title: "Plan minutes" });
    await add("document", "ledger", "restricted", { title: "Ledger" });
    await add("image", "seal", "restricted", { title: "Seal" });
    for (const [entityType, id] of [
      ["note", "room:minutes"],
      ["note", "room:done"],
      ["brief", "plan"],
      ["document", "ledger"],
      ["image", "seal"],
    ] as const)
      await context
        .entitySharing()
        .keep(await principal(adminId), { entityType, id }, boardId);
  });
  afterEach(async () => {
    await studio.shutdown();
    await backend.shutdown?.();
    service.close();
    await rm(dir, { recursive: true, force: true });
  });

  async function principal(userId: string): Promise<AuthPrincipal> {
    const found = (await auth.listUsers()).find((one) => one.userId === userId);
    if (!found) throw new Error("Missing account");
    return found;
  }
  async function add(
    entityType: string,
    id: string,
    visibility: BaseEntity["visibility"],
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await service.createEntity({
      entity: {
        entityType,
        id,
        visibility,
        metadata,
        content: `---\n${JSON.stringify(metadata)}\n---\n\nText of ${id}\n`,
      },
      options: { contentForm: "document" },
    });
  }
  async function send(
    method: "GET" | "POST" | "PUT",
    path: string,
    cookie: string,
    body?: unknown,
  ): Promise<Response> {
    const url = new URL(`/studio/api/${path}`, "https://brain.test");
    const route = studio
      .getWebRoutes()
      .find((one) => one.path === url.pathname && one.method === method);
    if (!route) throw new Error(`Missing ${method} ${path}`);
    return route.handler(
      new Request(url, {
        method,
        headers: {
          Cookie: cookie,
          Origin: "https://brain.test",
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
    );
  }
  const read = (
    [path, body]: [string, unknown?],
    cookie: string,
  ): Promise<Response> => send(body ? "POST" : "GET", path, cookie, body);
  const json = async (
    path: string,
    cookie: string,
    body?: unknown,
  ): Promise<unknown> => {
    const response = await read([path, body], cookie);
    expect([path, response.status]).toEqual([path, 200]);
    return response.json();
  };
  /** Each read's status and exact answer; only Home's clock is set aside. */
  async function all(cookie: string): Promise<string[]> {
    const answers: string[] = [];
    for (const one of READS) {
      const response = await read(one, cookie);
      const text = (await response.text()).replace(/"now":"[^"]*",?/, "");
      answers.push(`${one[0]} ${response.status} ${text}`);
    }
    return answers;
  }
  const ids = (page: { entities: { id: string }[] }): string[] =>
    page.entities.map(({ id }) => id).sort();
  const items = async (
    path: string,
    cookie: string,
    body?: unknown,
  ): Promise<string[]> =>
    palette
      .parse(await json(path, cookie, body))
      .groups.filter(({ id }) => id === "entries")
      .flatMap((group) => group.items.map(({ id }) => id))
      .sort();

  it("lists, counts and opens them for each member", async () => {
    for (const member of [alice, bob]) {
      const { types, mediaCounts } = typeList.parse(
        await json("types", member),
      );
      const count = (type: string): number | undefined =>
        types.find(({ entityType }) => entityType === type)?.count;
      expect(count("note")).toBe(4);
      // A type they know only from their group's record.
      expect(count("brief")).toBe(1);
      expect(mediaCounts.documents).toBe(2);

      const notes = rows.parse(await json("entities?type=note", member));
      expect(notes.total).toBe(4);
      expect(ids(notes)).toEqual(["news", "open", "room:done", "room:minutes"]);
      const oldest = "entities?type=note&sort=created-asc&limit=1";
      const paged = [];
      for (const offset of [0, 1, 2, 3])
        paged.push(
          rows.parse(await json(`${oldest}&offset=${offset}`, member)),
        );
      expect(paged.map(({ total }) => total)).toEqual([4, 4, 4, 4]);
      expect(
        paged.flatMap(({ entities }) => entities.map(({ id }) => id)),
      ).toEqual(["open", "news", "room:minutes", "room:done"]);
      const found = rows.parse(
        await json("entities?type=note&q=Board%20minutes", member),
      );
      expect([found.total, ids(found)]).toEqual([1, ["room:minutes"]]);

      expect(
        ids(rows.parse(await json("entities?type=brief", member))),
      ).toEqual(["plan"]);
      await json("entities?type=brief&id=plan", member);
      await json("schema?type=brief&id=plan", member);
    }
  });

  it("puts them in the folders, Home and search of a member", async () => {
    const root = hierarchy.parse(await json("hierarchy?type=note", alice));
    expect(root.folders).toEqual([
      expect.objectContaining({ name: "room", descendantCount: 2 }),
    ]);
    const room = hierarchy.parse(
      await json("hierarchy?type=note&prefix=%5B%22room%22%5D", alice),
    );
    expect(ids(room)).toEqual(["room:done", "room:minutes"]);

    const mine = home.parse(await json("home", alice));
    expect(mine.drafts.map(({ id }) => id).sort()).toEqual([
      "open",
      "room:minutes",
    ]);
    expect(mine.published.map(({ id }) => id)).toEqual(["room:done", "news"]);

    expect(await items("palette?q=minutes", alice)).toEqual([
      "brief:plan",
      "note:open",
      "note:room:done",
      "note:room:minutes",
    ]);
    expect(
      await items("related-entries", alice, { query: "Board minutes" }),
    ).toContain("note:room:minutes");
  });

  it("resolves recent titles only for the current reader and still-readable entries", async () => {
    const recent = ["open", "room:minutes", "missing"].map((id) => ({
      entityType: "note",
      id,
    }));
    const outsider = (await auth.listUsers()).find(
      (user) => user.displayName === "Carol",
    );
    if (!outsider) throw new Error("No outsider");
    const path = "related-entries";
    expect(
      await items(path, carol, { principal: outsider.userId, recent }),
    ).toEqual(["note:open"]);
    expect(await items(path, admin, { principal: adminId, recent })).toEqual([
      "note:open",
      "note:room:minutes",
    ]);
    expect(
      (await send("POST", path, carol, { principal: adminId, recent })).status,
    ).toBe(404);
    expect(
      (
        await send("POST", path, admin, {
          principal: adminId,
          recent: [...recent, ...recent],
        })
      ).status,
    ).toBe(400);
  });

  it("counts them in the groupings and collections a member reads", async () => {
    const members = rows.parse(
      await json("collection-members?type=series&id=budget", alice),
    );
    expect([members.total, ids(members)]).toEqual([
      2,
      ["open", "room:minutes"],
    ]);
    const grouped = rows.parse(
      await json("groups/members?grouping=series&value=Budget", alice),
    );
    expect(ids(grouped)).toEqual(["open", "room:minutes"]);
    expect(
      await json("groups/usage?grouping=series&value=Budget", alice),
    ).toMatchObject({ values: [{ value: "Budget", count: 2 }] });
    const [series] = rows.parse(
      await json("entities?type=series", alice),
    ).entities;
    expect(series?.["members"]).toMatchObject({ count: 2 });
  });

  it("gives everyone else exactly what they had before the group's records", async () => {
    for (const person of [carol, guest])
      expect(await all(person)).toEqual(before.get(person) ?? []);
    // A comparison of refusals would prove nothing: only what an outsider
    // may not name is missing, and nothing is refused as malformed.
    const missing = (before.get(carol) ?? []).filter(
      (answer) => !answer.includes(" 200 "),
    );
    expect(missing.map((answer) => answer.split(" ", 2).join(" "))).toEqual([
      "entities?type=note&id=room:minutes 404",
      "entities?type=brief 404",
      "entities?type=brief&id=plan 404",
      "schema?type=brief 404",
      "hierarchy?type=brief 404",
      "agents?type=note&id=room:minutes 404",
      "document-details?id=ledger 404",
    ]);
    const carols = typeList.parse(await json("types", carol));
    expect(carols.types.map(({ entityType }) => entityType)).not.toContain(
      "brief",
    );
  });

  it("ends for a member who left with their next request", async () => {
    expect(await all(bob)).toEqual(await all(alice));
    await auth.peopleGroups.apply(adminId, {
      action: "remove-member",
      groupId: boardId,
      personId: bobPerson,
    });
    expect(await all(bob)).toEqual(before.get(carol) ?? []);
    expect(rows.parse(await json("entities?type=note", alice)).total).toBe(4);
  });

  it("asks for a member's records once per request, and passes none for an Admin", async () => {
    const forGroup = spyOn(auth.entityReadGrants, "forGroup");
    await json("types", alice);
    expect(forGroup).toHaveBeenCalledTimes(1);
    await json("types", alice);
    expect(forGroup).toHaveBeenCalledTimes(2);

    forGroup.mockClear();
    const reads = (
      [
        "countEntities",
        "getEntityCounts",
        "listEntities",
        "queryEntityHierarchy",
        "queryGroupingMembers",
        "queryGroupingUsage",
        "search",
      ] as const
    ).map((name) => spyOn(service, name));
    for (const path of [
      "types",
      "home",
      "entities?type=note",
      "hierarchy?type=note",
      "palette?q=minutes",
      "collection-members?type=series&id=budget",
    ])
      await json(path, admin);
    expect(forGroup).not.toHaveBeenCalled();
    const asked = reads.flatMap(({ mock }) => mock.calls);
    expect(asked.length).toBeGreaterThan(0);
    expect(JSON.stringify(asked)).not.toContain("keptTargets");
    // By role an Admin reads the unkept ones too.
    expect(rows.parse(await json("entities?type=note", admin)).total).toBe(5);
  });

  it("gives a member suggestions on a kept note, and an outsider none", async () => {
    const generate = spyOn(shell, "generateObject").mockImplementation(
      async <T>(_prompt: string, schema: z.ZodType<T>) => ({
        object: schema.parse({ suggestion: "Decisions of the meeting" }),
      }),
    );
    const assist = (cookie: string): Promise<Response> =>
      send("POST", "assist", cookie, {
        entityType: "note",
        id: "room:minutes",
        variant: "summarize",
        targetField: "title",
      });
    expect((await assist(carol)).status).toBe(404);
    expect(generate).not.toHaveBeenCalled();
    const answer = await assist(alice);
    expect(answer.status).toBe(200);
    expect(await answer.json()).toMatchObject({
      suggestion: "Decisions of the meeting",
    });
    await json("agents?type=note&id=room:minutes", alice);
  });

  it("offers a member no wider audience for a post drafted from a kept note", () => {
    // All a Trusted account may publish to: a kept note goes to neither.
    expect(draftAudiences("restricted", ["public", "shared"])).toEqual([]);
  });

  it("offers no language versions on a kept record, and writes none", async () => {
    const versions = async (cookie: string): Promise<unknown> =>
      z
        .object({ entity: z.looseObject({}) })
        .parse(await json("entities?type=brief&id=plan", cookie)).entity[
        "versions"
      ];
    expect(await versions(admin)).toEqual([]);
    expect(await versions(alice)).toBeUndefined();
    const written = await send("PUT", "translations", alice, {
      entityType: "brief",
      id: "plan",
      language: "nl",
      texts: { title: "Notulen" },
    });
    expect(written.status).toBe(404);
    expect(
      await service.countEntities({
        entityType: "translation",
        options: { filter: { visibilityScope: "restricted" } },
      }),
    ).toBe(0);
  });

  it("shows a member the group's files, whose details stay an Admin's to change", async () => {
    const library = z
      .object({ total: z.number(), documents: z.array(titleRow) })
      .parse(await json("document-library", alice));
    expect(library.total).toBe(2);
    expect(library.documents.map(({ id }) => id).sort()).toEqual([
      "handbook",
      "ledger",
    ]);
    await json("document-details?id=ledger", alice);
    const save = await send("PUT", "document-details", alice, {
      id: "ledger",
      title: "Mine",
    });
    expect(save.status).toBe(403);
    const stored = await service.getEntityRaw({
      entityType: "document",
      id: "ledger",
      visibilityScope: "restricted",
    });
    expect(stored).toMatchObject({
      visibility: "restricted",
      metadata: { title: "Ledger" },
    });
  });

  it("keeps a view narrowed to public as narrow, and Chat's bare scope the role's", async () => {
    const [member] = (await auth.listUsers()).filter(
      ({ displayName }) => displayName === "Alice",
    );
    if (!member) throw new Error("Missing Alice");
    const access: StudioRequestAccess = {
      principal: member,
      actor: { kind: "user", userId: member.userId },
      permissionLevel: "trusted",
      visibilityScope: "shared",
      isAnchor: false,
    };
    expect((await ownView(context, access)).keptTargets).toHaveLength(5);
    // A public-facing picker narrows a member's own access this way.
    expect(
      await ownView(context, { ...access, visibilityScope: "public" }),
    ).toEqual({ visibilityScope: "public" });
    const pictures = async (path: string): Promise<unknown> =>
      (
        await handleListImages(
          context,
          new Request(`https://brain.test/studio/api/${path}`),
          access,
        )
      ).json();
    expect(await pictures("image-library")).toMatchObject({ total: 1 });
    expect(await pictures("image-library?scope=public")).toMatchObject({
      total: 0,
    });
    // The asker is not named here, only a scope: nobody's groups count.
    const beside = (visibilityScope: "shared" | "restricted"): unknown =>
      studioEntryContext(context, {
        entityType: "note",
        entityId: "room:minutes",
        visibilityScope,
      });
    expect(await beside("shared")).toBeNull();
    expect(await beside("restricted")).not.toBeNull();
  });

  /**
   * What Studio's reads answer a guest, whose account is Public, once past
   * the check that keeps these pages for Trusted accounts.
   */
  describe("for a guest, beneath the pages closed to a Public account", () => {
    /** A request of its own: nothing is kept from one to the next. */
    async function as(name: string): Promise<StudioRequestAccess> {
      const found = (await auth.listUsers()).find(
        ({ displayName }) => displayName === name,
      );
      if (!found) throw new Error(`Missing ${name}`);
      return {
        principal: found,
        actor: { kind: "user", userId: found.userId },
        permissionLevel: "public",
        visibilityScope: "public",
        isAnchor: false,
      };
    }
    const at = (path: string): Request =>
      new Request(`https://brain.test/studio/api/${path}`);
    /** Each read of the Library's, Home and search, as one person has them. */
    async function reads(name: string): Promise<Record<string, unknown>> {
      const list = async (type: string): Promise<unknown> => {
        const response = await handleGetEntities(
          context,
          at(`entities?type=${type}`),
          await as(name),
        );
        return response.ok ? ids(rows.parse(await response.json())) : 404;
      };
      const open = async (id: string): Promise<number> =>
        (
          await handleGetEntities(
            context,
            at(`entities?type=note&id=${id}`),
            await as(name),
          )
        ).status;
      const media = async (
        response: Promise<Response>,
        key: "documents" | "images",
      ): Promise<string[]> =>
        z
          .record(z.string(), z.unknown())
          .transform((page) => z.array(titleRow).parse(page[key]))
          .parse(await (await response).json())
          .map(({ id }) => id);
      const mine = home.parse(
        await loadStudioHome(
          {
            context,
            overview: new StudioOverviewRegistry(),
            workspaces: new StudioWorkspaceRegistry(),
            entityDisplay: undefined,
            routePath: "/studio",
          },
          await as(name),
        ),
      );
      return {
        notes: await list("note"),
        briefs: await list("brief"),
        folders: hierarchy
          .parse(
            await (
              await handleGetEntityHierarchy(
                context,
                at("hierarchy?type=note"),
                await as(name),
              )
            ).json(),
          )
          .folders.map((folder) => folder.name),
        opened: [
          await open("room:minutes"),
          await open("open"),
          await open("room:unkept"),
        ],
        drafts: mine.drafts.map(({ id }) => id),
        published: mine.published.map(({ id }) => id),
        found: (
          await paletteEntries({
            context,
            routePath: "/studio",
            query: "minutes",
            access: await as(name),
            entityDisplay: undefined,
          })
        )
          .map(({ id }) => id)
          .sort(),
        documents: await media(
          handleListDocuments(context, at("document-library"), await as(name)),
          "documents",
        ),
        images: await media(
          handleListImages(context, at("image-library"), await as(name)),
          "images",
        ),
        publicImages: await media(
          handleListImages(
            context,
            at("image-library?scope=public"),
            await as(name),
          ),
          "images",
        ),
      };
    }
    const publicOnly = {
      notes: ["news"],
      briefs: 404,
      folders: [],
      opened: [404, 404, 404],
      drafts: [],
      published: ["news"],
      found: [],
      documents: [],
      images: [],
      publicImages: [],
    };

    it("admits their group's records beside what is public, and nothing shared", async () => {
      expect(await reads("Guest")).toEqual({
        notes: ["news", "room:done", "room:minutes"],
        briefs: ["plan"],
        folders: ["room"],
        opened: [200, 404, 404],
        drafts: ["room:minutes"],
        published: ["room:done", "news"],
        found: ["brief:plan", "note:room:done", "note:room:minutes"],
        documents: ["ledger"],
        images: ["seal"],
        // A public-facing picker stays public, for a guest as for a member.
        publicImages: [],
      });
    });

    it("ends with the next request once they leave, and is none for a Public account outside", async () => {
      await auth.createUser({
        displayName: "Visitor",
        role: "public",
        status: "active",
      });
      expect(await reads("Visitor")).toEqual(publicOnly);
      const { personId } = (await as("Guest")).principal;
      await auth.peopleGroups.apply(adminId, {
        action: "remove-member",
        groupId: boardId,
        personId,
      });
      expect(await reads("Guest")).toEqual(publicOnly);
    });
  });
});
