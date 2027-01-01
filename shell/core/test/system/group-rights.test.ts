import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  authPrincipalResolveContract,
  type ActorRef,
  type AuthPrincipal,
  type PeopleGroup,
} from "@brains/contracts";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createRefusingEmbeddingService,
  createTestEntity,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import {
  toolResponseSchema,
  type ToolContext,
  type ToolResponse,
} from "@brains/mcp-service";
import { MessageBus, answerContract } from "@brains/messaging-service";
import { AuthRegistry } from "@brains/plugins";
import { createMockAuthBackend, createMockShell } from "@brains/plugins/test";
import { PermissionService, type PermissionConfig } from "@brains/templates";
import { createSilentLogger } from "@brains/test-utils";
import { memberGroupNames } from "../../src/initialization/member-groups";
import { createSystemTools } from "../../src/system/tools";
import { createMockSystemServices } from "./mock-services";

const byAdmins = {
  create: "admin",
  update: "admin",
  delete: "admin",
  publish: "admin",
} as const;
const open = { ...byAdmins, create: "trusted", update: "trusted" } as const;
const rights = {
  entityActions: {
    note: byAdmins,
    letter: open,
    ledger: { ...open, publish: "never" },
    sealed: { create: "never", update: "never" },
  },
  groupActions: {
    Team: { "*": ["create", "update"] },
    Press: { letter: ["create", "update", "publish"] },
  },
} satisfies PermissionConfig;

/** Real storage and the real lookup of someone's groups, over stubbed auth. */
describe("what a group may do through the system tools", () => {
  let dir: string;
  let service: EntityService;
  let registry: EntityRegistry;
  let levels: Record<string, AuthPrincipal["permissionLevel"]>;
  let resolved: string[];
  let list: ReturnType<typeof spyOn>;
  let messageBus: MessageBus;
  let authRegistry: AuthRegistry;
  let tools: ReturnType<typeof createSystemTools>;

  function start(config: PermissionConfig): void {
    const permissionService = new PermissionService(config);
    const shell = { authRegistry, messageBus, permissionService };
    tools = createSystemTools(
      createMockSystemServices({
        entityService: service,
        entityRegistry: registry,
        permissionService,
        memberGroupNames: (actor) => memberGroupNames(shell, actor),
      }),
    );
  }

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "core-group-rights-"));
    const logger = createSilentLogger();
    registry = EntityRegistry.createFresh(logger);
    for (const type of ["note", "letter", "ledger", "sealed", "appointment"])
      registry.registerEntityType(
        type,
        baseEntitySchema,
        Object.assign(createTestEntityAdapter(type, { hasBody: true }), {
          buildStub: ({ title }: { title: string }) => ({
            content: `Writing ${title}`,
            metadata: { title, status: "generating" },
          }),
        }),
        type === "appointment" ? { defaultVisibility: "restricted" } : {},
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
    levels = {
      alice: "trusted",
      pia: "trusted",
      carol: "trusted",
      ada: "admin",
      guest: "public",
    };
    authRegistry = new AuthRegistry();
    const backend = createMockAuthBackend();
    const peopleGroups = {
      ...backend.peopleGroups,
      list: async (): Promise<PeopleGroup[]> => [
        {
          id: "grp_team",
          name: "Team",
          memberPersonIds: ["person-alice", "person-guest"],
          hasRoom: false,
        },
        {
          id: "grp_press",
          name: "Press",
          memberPersonIds: ["person-pia"],
          hasRoom: false,
        },
      ],
    };
    list = spyOn(peopleGroups, "list");
    authRegistry.bindBackend({ ...backend, peopleGroups });
    messageBus = MessageBus.createFresh(logger);
    resolved = [];
    answerContract(
      messageBus,
      authPrincipalResolveContract,
      async ({ actor }) => {
        const userId = actor.kind === "user" ? actor.userId : "alice";
        resolved.push(userId);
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
    start(rights);
  });
  afterEach(async () => {
    service.close();
    await rm(dir, { recursive: true, force: true });
  });

  const user = (userId: string): ActorRef => ({ kind: "user", userId });
  const at = (
    who: string | ActorRef,
    more: Partial<ToolContext> = {},
  ): ToolContext => {
    const actor = typeof who === "string" ? user(who) : who;
    return {
      interfaceType: "test",
      actor,
      userPermissionLevel:
        (actor.kind === "user" ? levels[actor.userId] : "trusted") ?? "public",
      ...more,
    };
  };
  async function run(
    name: string,
    input: unknown,
    context: ToolContext,
  ): Promise<ToolResponse> {
    const tool = tools.find((one) => one.name === name);
    if (!tool) throw new Error(`No ${name}`);
    return toolResponseSchema.parse(await tool.handler(input, context));
  }
  /** Ask, then approve what was asked: what the approved call answers. */
  async function approved(
    name: string,
    input: unknown,
    context: ToolContext,
  ): Promise<ToolResponse> {
    const asked = await run(name, input, context);
    return "needsConfirmation" in asked
      ? run(name, asked.args, context)
      : asked;
  }
  const create = (
    who: string | ToolContext,
    entityType: string,
    title: string,
    more: object = {},
  ): Promise<ToolResponse> =>
    approved(
      "system_create",
      {
        entityType,
        title,
        source: { kind: "text", content: `Text of ${title}` },
        ...more,
      },
      typeof who === "string" ? at(who) : who,
    );
  const update = (
    who: string,
    entityType: string,
    id: string,
    operation: object,
  ): Promise<ToolResponse> =>
    approved("system_update", { entityType, id, operation }, at(who));
  const stored = (entityType: string, id: string): Promise<BaseEntity | null> =>
    service.getEntity({ entityType, id, visibilityScope: "restricted" });
  async function add(
    entityType: string,
    id: string,
    visibility: BaseEntity["visibility"],
  ): Promise<void> {
    await service.createEntity({
      entity: createTestEntity(entityType, {
        id,
        content: `Text of ${id}`,
        visibility,
        metadata: { title: id },
      }),
    });
  }

  it("a member writes and edits what their role alone may not", async () => {
    expect(await create("alice", "note", "plan")).toMatchObject({
      success: true,
    });
    expect(
      await update("alice", "note", "plan", { content: "Amended." }),
    ).toMatchObject({ success: true });
    expect((await stored("note", "plan"))?.content).toContain("Amended.");
    // Wherever they ask: what they may do is not a question of who reads it.
    expect(
      await create(
        at("alice", {
          userPermissionLevel: "public",
          actorPermissionLevel: "trusted",
        }),
        "note",
        "asked in a channel",
      ),
    ).toMatchObject({ success: true });

    const refused = {
      success: false,
      error:
        "Creating `note` requires Admin permission; your current permission is Trusted.",
    };
    expect(await create("carol", "note", "mine")).toEqual(refused);
    expect(
      await update("carol", "note", "plan", { content: "Mine." }),
    ).toMatchObject({
      success: false,
      error:
        "Updating `note` requires Admin permission; your current permission is Trusted.",
    });
    // Whoever auth would say an external actor is, it acts on its own level.
    expect(
      await create(
        at({ kind: "external", externalActorId: "x" }),
        "note",
        "outside",
      ),
    ).toEqual(refused);
    expect(await create("alice", "sealed", "never")).toMatchObject({
      success: false,
      error: expect.stringContaining("not allowed through system tools"),
    });
  });

  // The tools that write are offered to no Public caller: this is what they
  // would answer one.
  it("a guest edits what their group may, and never widens who reads it", async () => {
    await add("note", "news", "public");
    await add("note", "plan", "shared");
    const amend = { content: "Amended." };
    expect(await update("guest", "note", "news", amend)).toMatchObject({
      success: true,
    });
    expect((await stored("note", "news"))?.content).toContain("Amended.");
    // What is shared is not there for them, whatever their group may do.
    expect(await update("guest", "note", "plan", amend)).toMatchObject({
      success: false,
    });
    expect(
      await create("guest", "note", "memo", { visibility: "shared" }),
    ).toMatchObject({ success: false });
    for (const more of [{}, { visibility: "public" }])
      expect(await create("guest", "note", "memo", more)).toMatchObject({
        success: false,
        error: expect.stringContaining(
          "ask an Admin to set its visibility to public",
        ),
      });
    expect(await stored("note", "memo")).toBeNull();
    expect(await create("guest", "sealed", "never")).toMatchObject({
      success: false,
      error: expect.stringContaining("not allowed through system tools"),
    });
    start({ entityActions: rights.entityActions });
    expect(await update("guest", "note", "news", amend)).toMatchObject({
      success: false,
      error:
        "Updating `note` requires Admin permission; your current permission is Public.",
    });
  });

  it("a group's right to edit does not reach the groups a record names", async () => {
    await add("note", "plan", "shared");
    const naming = (who: string, groups: string[]): Promise<ToolResponse> =>
      update(who, "note", "plan", { fields: { groups } });
    const refused = {
      success: false,
      error: "Only an Admin changes the groups a record is kept for.",
    };
    expect(await naming("alice", ["Team"])).toEqual(refused);
    expect(await naming("ada", ["Team"])).toMatchObject({ success: true });
    expect(await naming("alice", [])).toEqual(refused);
    expect(
      await update("alice", "note", "plan", { content: "Amended." }),
    ).toMatchObject({ success: true });
    expect((await stored("note", "plan"))?.groups).toEqual(["Team"]);
  });

  it("asks nobody's groups while the brain grants none anything", async () => {
    start({ entityActions: rights.entityActions });
    expect(await create("alice", "note", "plan")).toMatchObject({
      success: false,
    });
    expect(await create("ada", "note", "plan")).toMatchObject({
      success: true,
    });
    expect(resolved).toEqual([]);
    expect(list).not.toHaveBeenCalled();
  });

  it("an entry is made public only by someone who may publish it", async () => {
    await add("letter", "open", "shared");
    const publish = { fields: { visibility: "public" } };
    for (const refusal of [
      await create("carol", "letter", "new", { visibility: "public" }),
      await update("carol", "letter", "open", publish),
      await update("carol", "letter", "open", {
        document: "---\nvisibility: public\n---\nText",
      }),
      await create("alice", "letter", "new", { visibility: "public" }),
    ])
      expect(refusal).toMatchObject({
        success: false,
        error: expect.stringContaining(
          "ask an Admin to set its visibility to public",
        ),
      });
    expect(await stored("letter", "new")).toBeNull();
    expect((await stored("letter", "open"))?.visibility).toBe("shared");

    expect(await update("pia", "letter", "open", publish)).toMatchObject({
      success: true,
    });
    expect((await stored("letter", "open"))?.visibility).toBe("public");
    // It is public now: editing it, level stated or not, is no publishing.
    expect(
      await update("carol", "letter", "open", { content: "Amended." }),
    ).toMatchObject({ success: true });
    expect(
      await update("carol", "letter", "open", {
        fields: { visibility: "public" },
      }),
    ).toMatchObject({ success: true });
    for (const who of ["pia", "ada"])
      expect(
        await create(who, "letter", `by ${who}`, { visibility: "public" }),
      ).toMatchObject({ success: true });
    // Nobody publishes a ledger, and nobody is told an Admin could.
    const never = await create("ada", "ledger", "one", {
      visibility: "public",
    });
    expect(never).toMatchObject({ success: false });
    expect(JSON.stringify(never)).not.toContain("ask an Admin");
  });

  it("a level nobody named is public only from who may publish", async () => {
    const level = async (
      who: string,
      entityType: string,
    ): Promise<string | undefined> => {
      expect(await create(who, entityType, `by ${who}`)).toMatchObject({
        success: true,
      });
      return (await stored(entityType, `by-${who}`))?.visibility;
    };
    expect(await level("carol", "letter")).toBe("shared");
    expect(await level("pia", "letter")).toBe("public");
    expect(await level("ada", "letter")).toBe("public");
    expect(await level("ada", "ledger")).toBe("shared");
    // Where the type starts, or the narrowest level the person may give it.
    expect(await level("ada", "appointment")).toBe("restricted");
    expect(await level("carol", "appointment")).toBe("shared");
    // Made from another entry: the more private of the two.
    const madeFrom = async (
      visibility: BaseEntity["visibility"],
      entityType: string,
    ): Promise<string | undefined> => {
      await add("note", `${visibility}-note`, visibility);
      const title = `from ${visibility}`;
      expect(
        await create("ada", entityType, title, {
          source: {
            kind: "entity",
            entityType: "note",
            entityId: `${visibility}-note`,
          },
        }),
      ).toMatchObject({ success: true });
      return (await stored(entityType, `from-${visibility}`))?.visibility;
    };
    expect(await madeFrom("shared", "appointment")).toBe("restricted");
    expect(await madeFrom("public", "appointment")).toBe("restricted");
    expect(await madeFrom("restricted", "letter")).toBe("restricted");
    const generated = async (who: string): Promise<string | undefined> => {
      expect(
        await approved(
          "system_generate",
          {
            operation: {
              kind: "prompt",
              entityType: "letter",
              title: `for ${who}`,
              prompt: "Write to the press",
            },
          },
          at(who),
        ),
      ).toMatchObject({ success: true });
      return (await stored("letter", `for-${who}`))?.visibility;
    };
    expect(await generated("carol")).toBe("shared");
    expect(await generated("ada")).toBe("public");
    const asked = await run(
      "system_create",
      {
        entityType: "letter",
        title: "preview",
        source: { kind: "text", content: "Text" },
      },
      at("carol"),
    );
    const appointment = {
      entityType: "appointment",
      title: "preview",
      source: { kind: "text", content: "Text" },
    };
    expect(await run("system_create", appointment, at("ada"))).toMatchObject({
      preview: expect.stringContaining("Visibility: restricted"),
      args: { visibility: "restricted" },
    });
    expect(
      await create("ada", "appointment", "for all", { visibility: "public" }),
    ).toMatchObject({ success: true });
    expect((await stored("appointment", "for-all"))?.visibility).toBe("public");
    // The person approving sees where it goes.
    expect(asked).toMatchObject({
      preview: expect.stringContaining("Visibility: shared"),
      args: { visibility: "shared" },
    });
  });
});
