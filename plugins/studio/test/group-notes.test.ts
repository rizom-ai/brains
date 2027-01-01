import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createRefusingEmbeddingService,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import { createMockShell } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { studioPlugin, type StudioPlugin } from "./studio-plugins";

const field = z.object({
  name: z.string(),
  default: z.unknown().optional(),
  options: z.array(z.string()).optional(),
  condition: z.object({ field: z.string(), value: z.unknown() }).optional(),
});
const schemaReply = z.object({ fields: z.array(field) });
const created = z.object({ entityId: z.string() });
const opened = z.object({
  entity: z.object({
    frontmatter: z.record(z.string(), z.unknown()),
    body: z.string(),
    contentHash: z.string(),
    audience: z.string().optional(),
  }),
});
const shelf = z.object({
  records: z.array(
    z.object({
      title: z.string(),
      edit: z.object({ entityType: z.string(), id: z.string() }).optional(),
    }),
  ),
});

describe("a group's own notes in Studio", () => {
  let dir: string;
  let service: EntityService;
  let shell: ReturnType<typeof createMockShell>;
  let studio: StudioPlugin;
  let backend: ReturnType<typeof authServicePlugin>;
  let auth: ReturnType<typeof authServiceOf>;
  let admin: string;
  let adminId: string;
  let alice: string;
  let bob: string;
  let bobPerson: string;
  let carol: string;
  let boardId: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "studio-group-notes-"));
    const logger = createSilentLogger();
    const registry = EntityRegistry.createFresh(logger);
    registry.registerEntityType(
      "note",
      baseEntitySchema,
      createTestEntityAdapter("note", { hasBody: true }),
    );
    registry.registerEntityType(
      "prompt",
      baseEntitySchema,
      createTestEntityAdapter("prompt", { hasBody: true }),
      { classification: "system" },
    );
    registry.registerEntityType(
      "lead",
      baseEntitySchema,
      createTestEntityAdapter("lead", { hasBody: true }),
      { fixedVisibility: "restricted" },
    );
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
    backend = authServicePlugin({ storageDir: join(dir, "auth") });
    await backend.register(shell);
    auth = authServiceOf(shell.getAuthRegistry());
    const session = await auth.createAuthSession();
    admin = session.cookie;
    adminId = session.subject;
    const user = async (
      displayName: string,
    ): Promise<{ cookie: string; personId: string }> => {
      const account = await auth.createUser({
        displayName,
        role: "trusted",
        status: "active",
      });
      return {
        cookie: (await auth.createAuthSession(account.userId)).cookie,
        personId: account.personId,
      };
    };
    const first = await user("Alice");
    const second = await user("Bob");
    alice = first.cookie;
    bob = second.cookie;
    bobPerson = second.personId;
    carol = (await user("Carol")).cookie;
    const board = await auth.peopleGroups.apply(adminId, {
      action: "create",
      name: "Board",
    });
    boardId = board.id;
    for (const personId of [first.personId, second.personId])
      await auth.peopleGroups.apply(adminId, {
        action: "add-member",
        groupId: boardId,
        personId,
      });
    studio = studioPlugin();
    await studio.register(shell);
  });
  afterEach(async () => {
    await studio.shutdown();
    await backend.shutdown?.();
    service.close();
    await rm(dir, { recursive: true, force: true });
  });

  async function api(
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
  async function stored(id: string): Promise<BaseEntity> {
    const found = await service.getEntityRaw({
      entityType: "note",
      id,
      visibilityScope: "restricted",
      source: true,
    });
    if (!found) throw new Error("Missing note");
    return found;
  }
  /** A note one member writes for the board. */
  async function minutes(cookie = alice): Promise<string> {
    const response = await api("POST", "entities", cookie, {
      entityType: "note",
      frontmatter: { forGroup: "Board" },
      body: "Minutes of the first meeting",
    });
    expect(response.status).toBe(201);
    return created.parse(await response.json()).entityId;
  }
  const open = async (
    id: string,
    cookie: string,
  ): Promise<z.output<typeof opened>["entity"]> => {
    const response = await api("GET", `entities?type=note&id=${id}`, cookie);
    expect(response.status).toBe(200);
    return opened.parse(await response.json()).entity;
  };
  const fields = async (
    cookie: string,
    id?: string,
  ): Promise<z.output<typeof field>[]> => {
    const response = await api(
      "GET",
      `schema?type=note${id ? `&id=${id}` : ""}`,
      cookie,
    );
    expect(response.status).toBe(200);
    return schemaReply.parse(await response.json()).fields;
  };
  const named = (
    list: z.output<typeof field>[],
    name: string,
  ): z.output<typeof field> | undefined =>
    list.find((one) => one.name === name);

  it("offers a member their own groups, and the choice of readers only without one", async () => {
    const member = await fields(alice);
    expect(named(member, "forGroup")).toMatchObject({
      default: "",
      options: ["Board"],
    });
    expect(named(member, "visibility")?.condition).toEqual({
      field: "forGroup",
      value: "",
    });
    const outsider = await fields(carol);
    expect(named(outsider, "forGroup")).toBeUndefined();
    expect(named(outsider, "visibility")?.condition).toBeUndefined();
    // An Admin keeps a note for any group.
    expect(named(await fields(admin), "forGroup")?.options).toEqual(["Board"]);
  });

  it("offers an always restricted type's groups, and no choice of readers beside them", async () => {
    const lead = async (
      cookie: string,
      id?: string,
    ): Promise<z.output<typeof field>[]> =>
      schemaReply.parse(
        await (
          await api("GET", `schema?type=lead${id ? `&id=${id}` : ""}`, cookie)
        ).json(),
      ).fields;
    expect(named(await lead(alice), "forGroup")?.options).toEqual(["Board"]);
    expect(named(await lead(alice), "visibility")).toBeUndefined();
    expect(named(await lead(carol), "forGroup")).toBeUndefined();

    const response = await api("POST", "entities", alice, {
      entityType: "lead",
      frontmatter: { forGroup: "Board" },
      body: "A call for the harbor fund",
    });
    expect(response.status).toBe(201);
    const { entityId: id } = created.parse(await response.json());
    const kept = await service.getEntityRaw({
      entityType: "lead",
      id,
      visibilityScope: "restricted",
      source: true,
    });
    expect(kept).toMatchObject({ visibility: "restricted", groups: ["Board"] });
    // A member of the group opens it, with nowhere wider to move it to.
    const forBob = await api("GET", `entities?type=lead&id=${id}`, bob);
    expect(forBob.status).toBe(200);
    expect(
      opened
        .extend({
          entity: opened.shape.entity.extend({
            accessFields: z.array(field).optional(),
          }),
        })
        .parse(await forBob.json()).entity.accessFields ?? [],
    ).toEqual([]);
  });

  it("a member writes a note for the group, another edits it, and nobody else finds it", async () => {
    const id = await minutes();
    expect((await stored(id)).visibility).toBe("restricted");

    // The author reads back what they just saved.
    expect((await open(id, alice)).body).toContain("Minutes of the first");
    const forBob = await open(id, bob);
    expect(forBob.frontmatter).toMatchObject({
      forGroup: "Board",
      visibility: "restricted",
    });
    expect(named(await fields(bob, id), "forGroup")?.options).toEqual([
      "Board",
    ]);

    const saved = await api("PUT", "entities", bob, {
      entityType: "note",
      id,
      frontmatter: { forGroup: "Board" },
      body: "Minutes, amended by Bob",
      baseContentHash: forBob.contentHash,
      ...(forBob.audience && { audience: forBob.audience }),
    });
    expect(saved.status).toBe(200);
    const after = await stored(id);
    expect(after.content).toContain("amended by Bob");
    expect(after.visibility).toBe("restricted");
    expect((await open(id, alice)).body).toContain("amended by Bob");

    // Someone trusted who is not in the group.
    expect(
      (await api("GET", `entities?type=note&id=${id}`, carol)).status,
    ).toBe(404);
    expect(
      (
        await api("PUT", "entities", carol, {
          entityType: "note",
          id,
          frontmatter: {},
          body: "Carol was here",
          baseContentHash: after.contentHash,
        })
      ).status,
    ).toBe(404);
    expect((await stored(id)).content).toContain("amended by Bob");
    expect(await (await api("GET", "shared-records", carol)).json()).toEqual(
      expect.objectContaining({ records: [] }),
    );

    // A member finds it among what is shared with them, and can edit it.
    const mine = shelf.parse(
      await (await api("GET", "shared-records", bob)).json(),
    );
    expect(mine.records).toHaveLength(1);
    expect(mine.records[0]?.edit).toEqual({ entityType: "note", id });
  });

  it("leaves the level of other entries to whoever may set it", async () => {
    const response = await api("POST", "entities", alice, {
      entityType: "note",
      frontmatter: { forGroup: "", visibility: "shared" },
      body: "For everyone",
    });
    expect(response.status).toBe(201);
    const id = created.parse(await response.json()).entityId;
    expect((await stored(id)).visibility).toBe("shared");
    // The editor's fields are per type: an empty group keeps the level shown.
    const note = await open(id, bob);
    expect(note.frontmatter).toMatchObject({
      forGroup: "",
      visibility: "shared",
    });
    // Someone in no group is offered no group, and gets none back.
    expect((await open(id, carol)).frontmatter["forGroup"]).toBeUndefined();
    const save = (forGroup: string): Promise<Response> =>
      api("PUT", "entities", bob, {
        entityType: "note",
        id,
        frontmatter: { forGroup, visibility: "shared" },
        body: "For everyone, amended",
        baseContentHash: note.contentHash,
        ...(note.audience && { audience: note.audience }),
      });
    // Keeping it for a group is chosen when it is written.
    expect((await save("Board")).status).toBe(403);
    expect((await save("")).status).toBe(200);
    expect((await stored(id)).content).toContain("amended");
  });

  it("refuses a note for a group someone is not in, or that does not exist", async () => {
    for (const [cookie, forGroup] of [
      [carol, "Board"],
      [alice, "Nobody"],
    ] as const) {
      const response = await api("POST", "entities", cookie, {
        entityType: "note",
        frontmatter: { forGroup },
        body: "Not for you",
      });
      expect(response.status).toBe(400);
      expect(await response.text()).toContain("forGroup");
    }
    expect(
      await service.listEntities({
        entityType: "note",
        options: { filter: { visibilityScope: "restricted" } },
      }),
    ).toEqual([]);
  });

  it("keeps a restricted note with its group, and gives no access after leaving", async () => {
    const id = await minutes();
    const note = await open(id, bob);
    const save = (frontmatter: Record<string, unknown>): Promise<Response> =>
      api("PUT", "entities", bob, {
        entityType: "note",
        id,
        frontmatter,
        body: "Moved",
        baseContentHash: note.contentHash,
        ...(note.audience && { audience: note.audience }),
      });
    expect((await save({ forGroup: "" })).status).toBe(403);
    expect(
      (await save({ forGroup: "", visibility: "restricted" })).status,
    ).toBe(403);
    expect(await stored(id)).toMatchObject({ visibility: "restricted" });
    expect((await stored(id)).content).not.toContain("Moved");

    await auth.peopleGroups.apply(adminId, {
      action: "remove-member",
      groupId: boardId,
      personId: bobPerson,
    });
    expect((await api("GET", `entities?type=note&id=${id}`, bob)).status).toBe(
      404,
    );
    expect((await save({ forGroup: "Board" })).status).toBe(404);
    expect(named(await fields(bob), "forGroup")).toBeUndefined();
  });

  it("an Admin outside the group keeps a note for it, and reads it by role", async () => {
    const id = await minutes(admin);
    expect((await stored(id)).visibility).toBe("restricted");
    expect((await open(id, bob)).frontmatter["forGroup"]).toBe("Board");
    // By role an Admin sets its level as before; its groups are under Share.
    expect((await open(id, admin)).frontmatter).toMatchObject({
      forGroup: "",
      visibility: "restricted",
    });
  });
});
