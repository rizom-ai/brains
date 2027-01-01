import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  authPrincipalResolveContract,
  type ActorRef,
  type AuthPrincipal,
  type EntitySharingTarget,
  type PeopleGroup,
} from "@brains/contracts";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createRefusingEmbeddingService,
  createTestEntity,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import type { ToolContext } from "@brains/mcp-service";
import { MessageBus, answerContract } from "@brains/messaging-service";
import { AuthRegistry } from "@brains/plugins";
import { createMockAuthBackend, createMockShell } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  keptRecordsOf,
  memberGroupIds,
} from "../../src/initialization/member-groups";
import { createSystemTools } from "../../src/system/tools";
import { createMockSystemServices } from "./mock-services";

const SECRET = "harpsichord";

/** Real storage and the real lookup of a member's records, over stubbed auth. */
describe("what is kept for someone's groups", () => {
  let dir: string;
  let service: EntityService;
  let groups: PeopleGroup[];
  let grants: Record<string, EntitySharingTarget[]>;
  let levels: Record<string, AuthPrincipal["permissionLevel"]>;
  let tools: ReturnType<typeof createSystemTools>;
  let noted: Set<string>;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "core-kept-records-"));
    const logger = createSilentLogger();
    const registry = EntityRegistry.createFresh(logger);
    registry.registerEntityType(
      "note",
      baseEntitySchema,
      createTestEntityAdapter("note", { hasBody: true }),
    );
    registry.registerEntityType(
      "slip",
      baseEntitySchema,
      createTestEntityAdapter("slip", { hasBody: true }),
      { embeddable: false },
    );
    registry.registerEntityType(
      "image",
      baseEntitySchema,
      createTestEntityAdapter("image", { hasBody: true }),
      { binaryStorage: "data-url" },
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
    const group = (id: string, name: string, member: string): PeopleGroup => ({
      id,
      name,
      memberPersonIds: [`person-${member}`],
      hasRoom: false,
    });
    groups = [
      group("grp_board", "Board", "alice"),
      group("grp_staff", "Staff", "bob"),
    ];
    grants = {};
    levels = {
      alice: "trusted",
      bob: "trusted",
      ada: "admin",
      guest: "public",
    };
    noted = new Set();
    const authRegistry = new AuthRegistry();
    const backend = createMockAuthBackend();
    authRegistry.bindBackend({
      ...backend,
      peopleGroups: { ...backend.peopleGroups, list: async () => groups },
      entityReadGrants: {
        ...backend.entityReadGrants,
        forGroup: async (id) =>
          (grants[id] ?? []).map((one, index) => ({
            ...one,
            grantId: `erg_${index}`,
          })),
      },
    });
    const messageBus = MessageBus.createFresh(logger);
    answerContract(
      messageBus,
      authPrincipalResolveContract,
      async ({ actor }) => {
        // Auth knows whose a linked platform account is.
        const userId =
          actor.kind === "user"
            ? actor.userId
            : actor.kind === "external" && actor.externalActorId === "ext_alice"
              ? "alice"
              : "";
        const permissionLevel = levels[userId];
        return {
          principal: permissionLevel
            ? {
                userId,
                personId: `person-${userId}`,
                displayName: userId,
                permissionLevel,
              }
            : null,
        };
      },
      { owner: "auth", logger },
    );
    const shell = {
      authRegistry,
      messageBus,
      entityService: service,
      entityRegistry: registry,
    };
    tools = createSystemTools(
      createMockSystemServices({
        entityService: service,
        entityRegistry: registry,
        keptRecords: (actor, askedAt) => keptRecordsOf(shell, actor, askedAt),
        memberGroupIds: (actor) => memberGroupIds(shell, actor),
      }),
    );
    await save("note", "open", "shared", "Everyone plays the piano.");
  });

  afterEach(async () => {
    service.close();
    await rm(dir, { recursive: true, force: true });
  });

  async function save(
    entityType: string,
    id: string,
    visibility: "shared" | "restricted",
    content: string,
    source: Record<string, string> = {},
  ): Promise<void> {
    await service.createEntity({
      entity: createTestEntity(entityType, {
        id,
        content,
        visibility,
        metadata: { title: `Title of ${id}`, ...source },
      }),
    });
  }
  async function keep(
    id: string,
    groupId = "grp_board",
    entityType = "note",
  ): Promise<void> {
    await save(entityType, id, "restricted", `The ${SECRET} is in ${id}.`);
    const record = await service.getEntity({
      entityType,
      id,
      visibilityScope: "restricted",
    });
    const target = record && (await service.sharingTarget(record, true));
    if (!target) throw new Error("Not kept");
    grants[groupId] = [...(grants[groupId] ?? []), target];
  }

  function at(actor: ActorRef, more: Partial<ToolContext> = {}): ToolContext {
    return {
      interfaceType: "test",
      actor,
      userPermissionLevel:
        (actor.kind === "user" ? levels[actor.userId] : undefined) ?? "public",
      onlyAskerReads: true,
      noteGroupRecords: (ids) => ids.forEach((id) => noted.add(id)),
      ...more,
    };
  }
  const user = (userId: string): ActorRef => ({ kind: "user", userId });
  async function run(
    name: string,
    input: unknown,
    context: ToolContext,
  ): Promise<unknown> {
    const tool = tools.find((one) => one.name === name);
    if (!tool) throw new Error(`No ${name}`);
    return tool.handler(input, context);
  }
  /** A write as proposed and then approved, or what it was refused with. */
  async function confirmed(
    name: string,
    input: unknown,
    userId: string,
  ): Promise<unknown> {
    const context = at(user(userId));
    const proposed = await run(name, input, context);
    const confirmation = z
      .object({
        needsConfirmation: z.literal(true),
        args: z.record(z.string(), z.unknown()),
      })
      .safeParse(proposed);
    return confirmation.success
      ? run(name, confirmation.data.args, context)
      : proposed;
  }
  const reads = [
    ["system_get", { entityType: "note", id: "minutes" }],
    ["system_get", { entityType: "note", id: "Title of minutes" }],
    ["system_list", { entityType: "note" }],
    ["system_list", { entityType: "note", limit: 1 }],
    ["system_search", { query: SECRET, scope: { kind: "all" }, minScore: 0 }],
    [
      "system_search",
      { query: SECRET, scope: { kind: "type", entityType: "slip" } },
    ],
    [
      "system_update",
      {
        entityType: "note",
        id: "minutes",
        operation: { content: "New text." },
      },
    ],
  ] as const;
  const all = (context: ToolContext): Promise<unknown[]> =>
    Promise.all(reads.map(([name, input]) => run(name, input, context)));

  it("is found by a member where only they read the answer, and named as the group's", async () => {
    await keep("minutes");
    await keep("receipt", "grp_board", "slip");
    const alice = at(user("alice"));
    for (const id of ["minutes", "Title of minutes"]) {
      noted.clear();
      expect(
        await run("system_get", { entityType: "note", id }, alice),
      ).toMatchObject({
        data: {
          entity: {
            id: "minutes",
            visibility: "restricted",
            keptFor: ["Board"],
          },
        },
      });
      expect([...noted]).toEqual(["grp_board"]);
    }

    noted.clear();
    const listed = await run("system_list", { entityType: "note" }, alice);
    expect(listed).toMatchObject({ data: { count: 2 } });
    expect(JSON.stringify(listed)).toContain('"keptFor":["Board"]');
    expect([...noted]).toEqual(["grp_board"]);
    expect(
      await run("system_list", { entityType: "note", limit: 1 }, alice),
    ).toMatchObject({ data: { count: 1 } });

    for (const scope of [
      { kind: "all" },
      { kind: "type", entityType: "slip" },
    ]) {
      noted.clear();
      const found = await run(
        "system_search",
        { query: SECRET, scope, minScore: 0 },
        alice,
      );
      expect(JSON.stringify(found)).toContain(`The ${SECRET} is in`);
      expect(JSON.stringify(found)).toContain('"keptFor":["Board"]');
      expect([...noted]).toEqual(["grp_board"]);
    }
  });

  it("is found with the picture that came from it, by nobody else", async () => {
    await keep("minutes");
    await save("image", "scan", "shared", "data:image/png;base64,AA==", {
      sourceEntityType: "note",
      sourceEntityId: "minutes",
    });
    const scan = { entityType: "image", id: "scan" };
    expect(await run("system_get", scan, at(user("alice")))).toMatchObject({
      success: true,
    });
    expect(
      await run("system_list", { entityType: "image" }, at(user("alice"))),
    ).toMatchObject({ data: { count: 1 } });
    expect(await run("system_get", scan, at(user("bob")))).toMatchObject({
      success: false,
    });
    expect(
      await run("system_list", { entityType: "image" }, at(user("bob"))),
    ).toMatchObject({ data: { count: 0 } });
  });

  it("tells whose records a search counted, though none was strong enough", async () => {
    await keep("minutes");
    const found = await run(
      "system_search",
      { query: SECRET, scope: { kind: "all" }, minScore: 1 },
      at(user("alice")),
    );
    expect(found).toMatchObject({
      data: { results: [], belowThreshold: { weakerMatches: 1 } },
    });
    expect([...noted]).toEqual(["grp_board"]);
  });

  it("says nothing of groups about what the member's level reads anyway", async () => {
    await keep("minutes");
    const open = await run(
      "system_get",
      { entityType: "note", id: "open" },
      at(user("alice")),
    );
    expect(JSON.stringify(open)).not.toContain("keptFor");
    expect(noted.size).toBe(0);
  });

  it("lets only an Admin change whose it is, in any form of update", async () => {
    await keep("minutes");
    const name = async (id: string, names: string[]): Promise<void> => {
      const entity = await service.getEntityRaw({
        entityType: "note",
        id,
        visibilityScope: "restricted",
        source: true,
      });
      if (!entity) throw new Error(`Missing ${id}`);
      await service.updateEntity({ entity: { ...entity, groups: names } });
    };
    const groupsOf = async (id: string): Promise<string[] | undefined> =>
      (
        await service.getEntity({
          entityType: "note",
          id,
          visibilityScope: "restricted",
        })
      )?.groups;
    await name("minutes", ["Board"]);
    await name("open", ["Board"]);
    const header = (visibility: string, names: string): string =>
      `---\nvisibility: ${visibility}\ngroups: ${names}\n---\nText\n`;
    const update = (
      userId: string,
      id: string,
      operation: Record<string, unknown>,
    ): Promise<unknown> =>
      confirmed("system_update", { entityType: "note", id, operation }, userId);
    for (const [id, visibility] of [
      ["minutes", "restricted"],
      ["open", "shared"],
    ] as const) {
      for (const operation of [
        { fields: { groups: ["Staff"] } },
        { fields: { groups: null } },
        { document: header(visibility, "[Board, Staff]") },
        { document: header(visibility, "[]") },
        { edits: [{ oldText: "Board", newText: "Staff" }] },
      ])
        expect(await update("alice", id, operation)).toMatchObject({
          success: false,
          error: expect.stringContaining("Admin"),
        });
      expect(await groupsOf(id)).toEqual(["Board"]);
      // The same names, or a text without them, are no change to them.
      for (const operation of [
        { document: header(visibility, "[Board]") },
        { document: `---\nvisibility: ${visibility}\n---\nMore\n` },
        { content: "Only text." },
      ])
        expect(await update("alice", id, operation)).toMatchObject({
          success: true,
        });
      expect(await groupsOf(id)).toEqual(["Board"]);

      for (const [operation, names] of [
        [{ fields: { groups: ["Staff"] } }, ["Staff"]],
        [{ document: header(visibility, "[Board]") }, ["Board"]],
        [{ edits: [{ oldText: "Board", newText: "Staff" }] }, ["Staff"]],
        [{ fields: { groups: null } }, undefined],
      ] as const) {
        expect(await update("ada", id, operation)).toMatchObject({
          success: true,
        });
        expect(await groupsOf(id)).toEqual(names && [...names]);
      }
    }
    expect(
      await update("ada", "open", { fields: { groups: "Board" } }),
    ).toMatchObject({ success: false });
  });

  it("lets only an Admin create a record for a group", async () => {
    const create = async (
      userId: string,
      visibility: string,
    ): Promise<unknown> =>
      confirmed(
        "system_create",
        {
          entityType: "note",
          title: `By ${userId}`,
          source: {
            kind: "document",
            document: `---\nvisibility: ${visibility}\ngroups: [Board]\n---\nText\n`,
          },
        },
        userId,
      );
    expect(await create("alice", "shared")).toMatchObject({
      success: false,
      error: expect.stringContaining("Admin"),
    });
    // Public, it would open to everyone what is meant for a few.
    expect(await create("ada", "public")).toMatchObject({ success: false });
    expect(await service.listRecordsWithGroups()).toEqual([]);
    expect(await create("ada", "restricted")).toMatchObject({ success: true });
    expect(await service.listRecordsWithGroups()).toEqual([
      { entityType: "note", id: "by-ada", groups: ["Board"] },
    ]);
  });

  it("answers everyone else, and everywhere else, as if it did not exist", async () => {
    const alice = user("alice");
    const { onlyAskerReads: _, ...unmarked } = at(alice);
    const { noteGroupRecords: __, ...untold } = at(alice);
    const contexts: Record<string, ToolContext> = {
      "a member of another group": at(user("bob")),
      "a Public caller in no group": at(user("guest")),
      "someone the brain has no account for": at(user("nobody"), {
        userPermissionLevel: "trusted",
      }),
      "a platform account not speaking as its person": at(
        { kind: "external", externalActorId: "ext_alice" },
        { userPermissionLevel: "trusted" },
      ),
      "a service": at(
        { kind: "service", serviceId: "mcp" },
        { userPermissionLevel: "trusted" },
      ),
      "a place nothing is known about": unmarked,
      "a turn that cannot say whose record it read": untold,
      "a shared channel": at(alice, { actorPermissionLevel: "trusted" }),
      "another group's room": at(alice, { readerGroupId: "grp_staff" }),
      "a public place": at(alice, { userPermissionLevel: "public" }),
    };
    const before = new Map<string, unknown[]>();
    for (const [name, context] of Object.entries(contexts))
      before.set(name, await all(context));
    await keep("minutes");
    await keep("receipt", "grp_board", "slip");
    for (const [name, context] of Object.entries(contexts))
      expect({ name, results: await all(context) }).toEqual({
        name,
        results: before.get(name) ?? [],
      });
    expect(noted.size).toBe(0);
  });

  describe("for a guest: a Public account in the group", () => {
    const guest = (): ToolContext => at(user("guest"));
    const read = (id: string, context = guest()): Promise<unknown> =>
      run("system_get", { entityType: "note", id }, context);
    beforeEach(() => {
      groups = groups.map((group) =>
        group.id === "grp_board"
          ? {
              ...group,
              memberPersonIds: [...group.memberPersonIds, "person-guest"],
            }
          : group,
      );
    });

    it("is found, and nothing shared or another group's", async () => {
      await keep("minutes");
      await keep("receipt", "grp_board", "slip");
      await keep("payroll", "grp_staff");
      await save("note", "memo", "shared", `The ${SECRET} is for us all.`);

      expect(await read("minutes")).toMatchObject({
        success: true,
        data: { entity: { id: "minutes", keptFor: ["Board"] } },
      });
      expect([...noted]).toEqual(["grp_board"]);
      const listed = await run("system_list", { entityType: "note" }, guest());
      expect(listed).toMatchObject({
        data: { count: 1, entities: [{ id: "minutes" }] },
      });
      const found = JSON.stringify(
        await run(
          "system_search",
          { query: SECRET, scope: { kind: "all" }, minScore: 0 },
          guest(),
        ),
      );
      expect(found).toContain("is in minutes");
      expect(found).toContain("is in receipt");
      expect(found).not.toContain("payroll");
      expect(found).not.toContain("for us all");
      for (const id of ["open", "memo", "payroll"])
        expect(await read(id)).toMatchObject({ success: false });
    });

    it("is found as a draft too, though a public draft is not", async () => {
      await keep("minutes");
      const draft = async (
        id: string,
        visibility: "public" | "restricted",
      ): Promise<void> => {
        await service.createEntity({
          entity: createTestEntity("note", {
            id,
            content: "Unfinished.",
            visibility,
            metadata: { title: id, status: "draft" },
          }),
        });
      };
      await draft("agenda", "restricted");
      await draft("teaser", "public");
      const record = await service.getEntity({
        entityType: "note",
        id: "agenda",
        visibilityScope: "restricted",
      });
      const target = record && (await service.sharingTarget(record, true));
      if (!target) throw new Error("Not kept");
      grants["grp_board"] = [...(grants["grp_board"] ?? []), target];

      expect(await read("agenda")).toMatchObject({ success: true });
      expect(await read("teaser")).toMatchObject({ success: false });
      const listed = JSON.stringify(
        await run("system_list", { entityType: "note" }, guest()),
      );
      expect(listed).toContain("agenda");
      expect(listed).not.toContain("teaser");
    });

    it("is not found where others read the answer, or once they left", async () => {
      const { onlyAskerReads: _, ...unmarked } = guest();
      const { noteGroupRecords: __, ...untold } = guest();
      const elsewhere: ToolContext[] = [
        unmarked,
        untold,
        at(user("guest"), { actorPermissionLevel: "public" }),
        at(user("guest"), { readerGroupId: "grp_staff" }),
        // Nobody signed in, at the same level.
        at({ kind: "external", externalActorId: "visitor" }),
        at({ kind: "service", serviceId: "site" }),
      ];
      const before = await Promise.all(elsewhere.map(all));
      await keep("minutes");
      expect(await Promise.all(elsewhere.map(all))).toEqual(before);

      expect(await read("minutes")).toMatchObject({ success: true });
      groups = [];
      expect(await read("minutes")).toMatchObject({ success: false });
    });

    it("stays the group's, whatever a guest asks to change of it", async () => {
      await keep("minutes");
      for (const visibility of ["shared", "public"])
        expect(
          await confirmed(
            "system_update",
            {
              entityType: "note",
              id: "minutes",
              operation: { fields: { visibility } },
            },
            "guest",
          ),
        ).toMatchObject({
          success: false,
          error: expect.stringContaining("kept for Board"),
        });
      expect(await stored()).toMatchObject({ visibility: "restricted" });
    });

    it("ends when their account does", async () => {
      await keep("minutes");
      expect(await read("minutes")).toMatchObject({ success: true });
      const asked = guest();
      delete levels["guest"];
      expect(await read("minutes", asked)).toMatchObject({ success: false });
    });
  });

  it("reads by role for an Admin, as before", async () => {
    await keep("minutes");
    const read = await run(
      "system_get",
      { entityType: "note", id: "minutes" },
      at(user("ada")),
    );
    expect(JSON.stringify(read)).toContain(SECRET);
    expect(JSON.stringify(read)).not.toContain("keptFor");
    expect(noted.size).toBe(0);
  });

  it("ends at the next call once they leave the group", async () => {
    await keep("minutes");
    const get = { entityType: "note", id: "minutes" };
    expect(await run("system_get", get, at(user("alice")))).toMatchObject({
      success: true,
    });
    const proposed = await run(
      "system_update",
      { ...get, operation: { content: "Late." } },
      at(user("alice")),
    );
    groups = [];
    expect(await run("system_get", get, at(user("alice")))).toMatchObject({
      success: false,
    });
    expect(
      await run("system_update", argsOf(proposed), at(user("alice"))),
    ).toMatchObject({ success: false });
    expect(await stored()).toMatchObject({
      content: expect.stringContaining(`The ${SECRET} is in minutes.`),
    });
  });

  function argsOf(response: unknown): unknown {
    if (typeof response !== "object" || response === null)
      throw new Error("Nothing to confirm");
    if (!("needsConfirmation" in response) || !("args" in response))
      throw new Error(`Nothing to confirm: ${JSON.stringify(response)}`);
    return response.args;
  }
  const stored = (): Promise<unknown> =>
    service.getEntity({
      entityType: "note",
      id: "minutes",
      visibilityScope: "restricted",
    });

  it("is edited by a member, who cannot change who reads it", async () => {
    await keep("minutes");
    const alice = at(user("alice"));
    const update = (operation: unknown): Promise<unknown> =>
      run(
        "system_update",
        { entityType: "note", id: "minutes", operation },
        alice,
      );
    for (const operation of [
      { content: "Agreed: sell it." },
      { edits: [{ oldText: "sell", newText: "keep" }] },
    ]) {
      noted.clear();
      const proposed = await update(operation);
      expect([...noted]).toEqual(["grp_board"]);
      noted.clear();
      expect(await run("system_update", argsOf(proposed), alice)).toMatchObject(
        { success: true, data: { updated: "minutes" } },
      );
      expect([...noted]).toEqual(["grp_board"]);
    }
    expect(await stored()).toMatchObject({
      content: expect.stringContaining("Agreed: keep it."),
      visibility: "restricted",
    });

    for (const operation of [
      { fields: { visibility: "shared" } },
      { fields: { visibility: "public" } },
      { document: "---\nvisibility: shared\n---\nFor everyone." },
      { document: "---\nvisibility: public\n---\nFor everyone." },
      {
        edits: [
          { oldText: "visibility: restricted", newText: "visibility: shared" },
        ],
      },
    ])
      expect(await update(operation)).toMatchObject({
        success: false,
        error: expect.stringContaining("kept for Board"),
      });
    // A document that no longer states it keeps it as it is.
    const unstated = await update({
      edits: [{ oldText: "visibility: restricted\n", newText: "" }],
    });
    await run("system_update", argsOf(unstated), alice);
    expect(await stored()).toMatchObject({ visibility: "restricted" });
    // Still the group's: the same record, not one saved in its place.
    expect(
      await run("system_get", { entityType: "note", id: "minutes" }, alice),
    ).toMatchObject({ success: true });
  });

  it("is not found for deleting", async () => {
    await keep("minutes");
    const input = { entityType: "note", id: "minutes" };
    expect(await run("system_delete", input, at(user("alice")))).toMatchObject({
      success: false,
    });
    expect(await stored()).not.toBeNull();
  });
});
