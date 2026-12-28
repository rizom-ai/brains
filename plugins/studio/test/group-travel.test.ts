import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import { DirectorySync } from "@brains/directory-sync";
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
import {
  defineEntity,
  defineEntityPackage,
  defineServicePlugin,
  followRecordGroups,
  initialSyncCompletedChannel,
  instantiatePluginPackageDefinition,
  nameGrantedGroups,
  serviceRuntime,
  type ServiceRuntime,
} from "@brains/plugins";
import {
  createMockMessageBus,
  createMockShell,
  isDeclaredEntityType,
  registerAll,
} from "@brains/plugins/test";
import { PermissionService } from "@brains/templates";
import { createSilentLogger, waitUntil } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { studioPlugin } from "./studio-plugins";

const created = z.object({ entityId: z.string() });
const opened = z.object({
  entity: z.object({
    frontmatter: z.record(z.string(), z.unknown()),
    body: z.string(),
    contentHash: z.string(),
    audience: z.string().optional(),
  }),
});
const panelReply = z.object({
  confirmation: z.string(),
  contentHash: z.string(),
  groups: z.array(z.object({ groupId: z.string(), name: z.string() })),
  groupReaders: z.array(z.object({ grantId: z.string(), name: z.string() })),
  candidates: z.array(z.object({ personId: z.string(), name: z.string() })),
  readers: z.array(z.object({ grantId: z.string(), name: z.string() })),
});
type Panel = z.output<typeof panelReply>;

const byAdmins = {
  create: "admin",
  update: "admin",
  delete: "admin",
  publish: "admin",
} as const;
const report = defineEntity({
  type: "report",
  purpose: "A type with fields of its own.",
  metadata: z.object({ title: z.string() }),
});

interface Person {
  cookie: string;
  personId: string;
}

interface Brain {
  runtime: ServiceRuntime;
  service: EntityService;
  auth: ReturnType<typeof authServiceOf>;
  deps: Parameters<typeof nameGrantedGroups>[0];
  admin: string;
  adminId: string;
  person(displayName: string): Promise<Person>;
  group(name: string, members: Person[]): Promise<string>;
  api(
    method: "GET" | "POST" | "PUT",
    path: string,
    cookie: string,
    body?: unknown,
  ): Promise<Response>;
  stop(): Promise<void>;
  /** Whether they open the note by its id in Studio. */
  opens(id: string, person: Person): Promise<boolean>;
  /** A note by its id, or another type's record by its file's path. */
  stored(path: string): Promise<BaseEntity>;
  open(id: string, cookie: string): Promise<z.output<typeof opened>["entity"]>;
  /** What the export writes to the content repository. */
  exported(id: string): Promise<string>;
  import(id: string, text: string): Promise<void>;
  /** The first import of everything in the content repository. */
  startup(): Promise<void>;
  grants(groupId: string): Promise<string[]>;
  share(input: unknown): Promise<Response>;
}

/** A whole brain over one content folder: records, accounts, sync, Studio. */
async function startBrain(dir: string, files: string): Promise<Brain> {
  await mkdir(dir, { recursive: true });
  const logger = createSilentLogger();
  const messageBus = createMockMessageBus();
  const registry = EntityRegistry.createFresh(logger);
  registry.registerEntityType(
    "note",
    baseEntitySchema,
    createTestEntityAdapter("note", { hasBody: true }),
  );
  for (const plugin of instantiatePluginPackageDefinition(
    defineEntityPackage({ id: "reports", entities: [report] }),
    {},
    { name: "@fixture/reports", version: "0.1.0" },
  )) {
    if (!isDeclaredEntityType(plugin)) throw new Error("Not a declared type");
    registry.registerEntityType(
      plugin.entityType,
      plugin.schema,
      plugin.adapter,
    );
  }
  const dbConfig = { url: `file:${dir}/entities.db` };
  await migrateEntities(dbConfig, logger);
  const service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: createMockShell().getJobQueueService(),
    embeddingsEnabled: false,
    embeddingService: createRefusingEmbeddingService(),
    messageBus,
  });
  const shell = createMockShell({
    domain: "brain.test",
    entityService: service,
    messageBus,
  });
  spyOn(shell, "getEntityRegistry").mockReturnValue(registry);
  // Anyone invited in writes notes; reports are the Board's, by its own right.
  const permissions = new PermissionService({
    entityActions: {
      note: { ...byAdmins, create: "trusted", update: "trusted" },
      report: byAdmins,
    },
    groupActions: {
      Board: { report: ["create", "update"] },
      Press: { note: ["update", "publish"] },
    },
  });
  shell.getPermissionService = (): PermissionService => permissions;
  const deps = {
    entityService: service,
    auth: shell.getAuthRegistry(),
    logger,
  };
  const unfollow = followRecordGroups({ ...deps, messageBus });
  const backend = authServicePlugin({ storageDir: join(dir, "auth") });
  await backend.register(shell);
  const auth = authServiceOf(shell.getAuthRegistry());
  const session = await auth.createAuthSession();
  const adminId = session.subject;
  const studio = studioPlugin();
  await studio.register(shell);
  let runtime: ServiceRuntime | undefined;
  await registerAll(
    shell,
    instantiatePluginPackageDefinition(
      defineServicePlugin(
        { id: "probe", config: z.object({}) },
        {
          subscriptions: (context) => {
            runtime = serviceRuntime(context);
            return [];
          },
        },
      ),
      {},
      { name: "@brains/probe", version: "0.1.0" },
      { pluginId: "probe" },
    ),
  );
  const sync = new DirectorySync({
    syncPath: files,
    entityService: service,
    logger,
  });
  await sync.initialize();

  const person = async (displayName: string): Promise<Person> => {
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
  const group = async (name: string, members: Person[]): Promise<string> => {
    const { id } = await auth.peopleGroups.apply(adminId, {
      action: "create",
      name,
    });
    for (const { personId } of members)
      await auth.peopleGroups.apply(adminId, {
        action: "add-member",
        groupId: id,
        personId,
      });
    return id;
  };
  const api = async (
    method: "GET" | "POST" | "PUT",
    path: string,
    cookie: string,
    body?: unknown,
  ): Promise<Response> => {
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
  };
  const stored = async (path: string): Promise<BaseEntity> => {
    const [first = "", id] = path.split("/");
    const found = await service.getEntityRaw({
      entityType: id === undefined ? "note" : first,
      id: id ?? first,
      visibilityScope: "restricted",
      source: true,
    });
    if (!found) throw new Error(`Missing ${path}`);
    return found;
  };
  if (!runtime) throw new Error("No service runtime");
  return {
    runtime,
    service,
    auth,
    deps,
    admin: session.cookie,
    adminId,
    person,
    group,
    api,
    async stop(): Promise<void> {
      unfollow();
      await studio.shutdown();
      await backend.shutdown?.();
      service.close();
    },
    async opens(id: string, { cookie }: Person): Promise<boolean> {
      const { status } = await api(
        "GET",
        `entities?type=note&id=${id}`,
        cookie,
      );
      expect([200, 404]).toContain(status);
      return status === 200;
    },
    stored,
    async open(
      id: string,
      cookie: string,
    ): Promise<z.output<typeof opened>["entity"]> {
      const response = await api("GET", `entities?type=note&id=${id}`, cookie);
      expect(response.status).toBe(200);
      return opened.parse(await response.json()).entity;
    },
    async exported(id: string): Promise<string> {
      await sync.fileOps.writeEntity(await stored(id));
      return readFile(join(files, `${id}.md`), "utf-8");
    },
    async import(id: string, text: string): Promise<void> {
      const file = join(files, `${id}.md`);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, text);
      await sync.importEntities([`${id}.md`]);
    },
    async startup(): Promise<void> {
      await sync.importEntities();
      await messageBus.send({
        type: initialSyncCompletedChannel.name,
        payload: { success: true },
        sender: "test",
        broadcast: true,
      });
    },
    async grants(groupId: string): Promise<string[]> {
      return (await auth.entityReadGrants.forGroup(groupId)).map(
        ({ entityId }) => entityId,
      );
    },
    async share(input: unknown): Promise<Response> {
      return api("POST", "record-sharing", session.cookie, input);
    },
  };
}

const KEPT = "---\nvisibility: restricted\ngroups:\n  - Board\n---\n";

describe("a group's record travels with its file", () => {
  let root: string;
  let files: string;
  let brain: Brain;
  let alice: Person;
  let bob: Person;
  let carol: Person;
  let boardId: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "studio-group-travel-"));
    files = join(root, "content");
    brain = await startBrain(join(root, "one"), files);
    alice = await brain.person("Alice");
    bob = await brain.person("Bob");
    carol = await brain.person("Carol");
    boardId = await brain.group("Board", [alice, bob]);
  });
  afterEach(async () => {
    await brain.stop();
    await rm(root, { recursive: true, force: true });
  });

  /** A note Alice writes for the board. */
  async function minutes(): Promise<string> {
    const response = await brain.api("POST", "entities", alice.cookie, {
      entityType: "note",
      idPath: ["minutes"],
      frontmatter: { forGroup: "Board" },
      body: "Minutes of the first meeting",
    });
    expect(response.status).toBe(201);
    return created.parse(await response.json()).entityId;
  }
  async function sharedNote(id = "plan"): Promise<void> {
    await brain.import(id, "---\nvisibility: shared\n---\nThe plan\n");
  }
  const boardOnly = async (id: string, on = brain): Promise<void> => {
    expect(await on.opens(id, bob)).toBe(true);
    expect(await on.opens(id, carol)).toBe(false);
  };

  it("names the group in the file, and that file again changes nothing", async () => {
    const id = await minutes();
    await boardOnly(id);
    const file = await brain.exported(id);
    expect(file).toBe(`${KEPT}Minutes of the first meeting\n`);
    const before = await brain.stored(id);
    const grants = await brain.auth.entityReadGrants.forGroup(boardId);
    await brain.import(id, file);
    expect(await brain.stored(id)).toEqual(before);
    expect(await brain.auth.entityReadGrants.forGroup(boardId)).toEqual(grants);
    await boardOnly(id);
  });

  it("keeps the group through an edit outside the brain", async () => {
    const id = await minutes();
    const [before] = await brain.auth.entityReadGrants.forGroup(boardId);
    const file = await brain.exported(id);
    await brain.import(id, file.replace("first", "second"));
    expect((await brain.stored(id)).content).toContain("second meeting");
    const after = await brain.auth.entityReadGrants.forGroup(boardId);
    expect(after).toHaveLength(1);
    expect(after[0]?.sharingKey).not.toBe(before?.sharingKey);
    await boardOnly(id);
    // A file that says nothing about groups takes none away.
    await brain.import(id, "---\nvisibility: restricted\n---\nThird\n");
    expect((await brain.stored(id)).groups).toEqual(["Board"]);
    await boardOnly(id);
    expect(await brain.exported(id)).toBe(`${KEPT}Third\n`);
  });

  it("places a note with a group from its file, and takes it back", async () => {
    await sharedNote();
    expect(await brain.opens("plan", carol)).toBe(true);
    await brain.import("plan", `${KEPT}The plan\n`);
    expect((await brain.stored("plan")).groups).toEqual(["Board"]);
    await boardOnly("plan");
    await brain.import(
      "plan",
      "---\nvisibility: restricted\ngroups: []\n---\nThe plan\n",
    );
    expect(await brain.opens("plan", bob)).toBe(false);
    expect(await brain.grants(boardId)).toEqual([]);
  });

  it("follows a note to its new name", async () => {
    const id = await minutes();
    await brain.service.renameEntity({
      entityType: "note",
      id,
      newId: "minutes-2027",
    });
    await boardOnly("minutes-2027");
    expect(await brain.grants(boardId)).toEqual(["minutes-2027"]);
  });

  it("comes back in a brain rebuilt from its files", async () => {
    const id = await minutes();
    await brain.exported(id);
    const second = await startBrain(join(root, "two"), files);
    try {
      const member = await second.person("Bob");
      const outsider = await second.person("Carol");
      const nextId = await second.group("board", [member]);
      expect(nextId).not.toBe(boardId);
      await second.startup();
      expect(await second.opens(id, member)).toBe(true);
      expect(await second.opens(id, outsider)).toBe(false);
    } finally {
      await second.stop();
    }
  });

  it("waits for a group that is created after the files are read", async () => {
    const id = await minutes();
    await brain.exported(id);
    const second = await startBrain(join(root, "two"), files);
    try {
      const member = await second.person("Bob");
      const outsider = await second.person("Carol");
      await second.startup();
      expect(await second.opens(id, member)).toBe(false);
      expect((await second.stored(id)).groups).toEqual(["Board"]);
      const groupId = await second.group("Board", [member]);
      // Announced after the group is saved, never holding that up.
      await waitUntil(
        async () => (await second.grants(groupId)).length > 0,
        "the group to be given its note",
      );
      expect(await second.grants(groupId)).toEqual([id]);
      expect(await second.opens(id, member)).toBe(true);
      expect(await second.opens(id, outsider)).toBe(false);
    } finally {
      await second.stop();
    }
  });

  it("gives nobody access through a name no group has", async () => {
    await brain.import(
      "plan",
      "---\nvisibility: restricted\ngroups: [Nobody, Board of Trustees]\n---\nThe plan\n",
    );
    expect(await brain.stored("plan")).toMatchObject({
      visibility: "restricted",
      groups: ["Board of Trustees", "Nobody"],
    });
    for (const one of [alice, bob, carol])
      expect(await brain.opens("plan", one)).toBe(false);
    expect((await brain.open("plan", brain.admin)).body).toContain("The plan");
  });

  it("sets aside a file that names a group on a public record", async () => {
    await brain.import("open", "---\ngroups: [Board]\n---\nFor whom?\n");
    expect(
      await brain.service.getEntity({
        entityType: "note",
        id: "open",
        visibilityScope: "restricted",
      }),
    ).toBeNull();
    expect(await readFile(join(files, "open.md.invalid"), "utf-8")).toContain(
      "For whom?",
    );
  });

  const save = async (
    { cookie }: Pick<Person, "cookie">,
    id: string,
    change: {
      frontmatter?: Record<string, unknown>;
      body?: string;
      audience?: string;
    },
  ): Promise<Response> => {
    const note = await brain.open(id, cookie);
    const audience = change.audience ?? note.audience;
    return brain.api("PUT", "entities", cookie, {
      entityType: "note",
      id,
      frontmatter: change.frontmatter ?? {},
      body: change.body ?? note.body,
      baseContentHash: note.contentHash,
      ...(audience && { audience }),
    });
  };

  it("has no groups once it is public, and nobody is given it", async () => {
    const id = await minutes();
    expect(
      (
        await save({ cookie: brain.admin }, id, {
          frontmatter: { visibility: "public" },
        })
      ).status,
    ).toBe(200);
    const open = await brain.stored(id);
    expect(open.visibility).toBe("public");
    expect(open.groups).toBeUndefined();
    expect(open.content).not.toContain("groups");
    expect(await brain.grants(boardId)).toEqual([]);
  });

  it("lets only an Admin change a record's groups in the editor", async () => {
    const id = await minutes();
    const financeId = await brain.group("Finance", [bob]);
    await sharedNote();
    const refused = [
      { on: id, change: { frontmatter: { groups: ["Board", "Finance"] } } },
      { on: id, change: { frontmatter: { groups: [] } } },
      { on: id, change: { body: "---\ngroups: [Finance]\n---\nMine\n" } },
      { on: "plan", change: { body: "---\ngroups: [Finance]\n---\nMine\n" } },
    ];
    for (const { on, change } of refused) {
      const before = await brain.stored(on);
      expect((await save(bob, on, change)).status).toBe(403);
      expect(await brain.stored(on)).toEqual(before);
    }
    // Saying what is there already, or nothing, is not a change.
    expect(
      (await save(bob, id, { body: "---\ngroups: [Board]\n---\nSame\n" }))
        .status,
    ).toBe(200);
    expect((await save(bob, id, { body: "None named" })).status).toBe(200);
    expect((await brain.stored(id)).groups).toEqual(["Board"]);
    await boardOnly(id);

    const admin = { cookie: brain.admin };
    expect(
      (await save(admin, id, { frontmatter: { groups: ["Finance"] } })).status,
    ).toBe(200);
    expect(await brain.opens(id, alice)).toBe(false);
    expect(await brain.grants(financeId)).toEqual([id]);
    expect(
      (await save(admin, id, { body: "---\ngroups: [Board]\n---\nBack\n" }))
        .status,
    ).toBe(200);
    await boardOnly(id);
    expect(await brain.grants(financeId)).toEqual([]);
  });

  it("goes on naming its group when a member shares it with everyone", async () => {
    const id = await minutes();
    const out = { visibility: "shared", forGroup: "Board" };
    // The move carries no other group along with it.
    for (const groups of [["Board", "Finance"], []])
      expect(
        (await save(bob, id, { frontmatter: { ...out, groups } })).status,
      ).toBe(403);
    await boardOnly(id);

    expect((await save(bob, id, { frontmatter: out })).status).toBe(200);
    expect(await brain.stored(id)).toMatchObject({
      visibility: "shared",
      groups: ["Board"],
    });
    expect(await brain.exported(id)).toBe(
      "---\nvisibility: shared\ngroups:\n  - Board\n---\nMinutes of the first meeting\n",
    );
    expect(await brain.grants(boardId)).toEqual([id]);
    expect(await brain.opens(id, carol)).toBe(true);
    // Its group is still an Admin's to change, for everyone who edits it now.
    for (const person of [bob, carol])
      expect(
        (await save(person, id, { frontmatter: { groups: [] } })).status,
      ).toBe(403);
    // Back to restricted, it is the group's again: the Admin is told that
    // others still read it, and saves.
    const admin = { cookie: brain.admin };
    const back = { frontmatter: { visibility: "restricted" } };
    const told = await save(admin, id, back);
    expect(told.status).toBe(412);
    const { acknowledgement: audience } = z
      .object({ acknowledgement: z.string() })
      .parse(await told.json());
    expect((await save(admin, id, { ...back, audience })).status).toBe(200);
    await boardOnly(id);
  });

  it("leaves its group when someone with the right to publish makes it public", async () => {
    const id = await minutes();
    const open = { frontmatter: { visibility: "public" } };
    const before = await brain.stored(id);
    expect((await save(bob, id, open)).status).toBe(403);
    expect(await brain.stored(id)).toEqual(before);
    await boardOnly(id);

    await brain.group("Press", [bob]);
    expect((await save(bob, id, open)).status).toBe(200);
    const published = await brain.stored(id);
    expect(published.visibility).toBe("public");
    expect(published.groups).toBeUndefined();
    expect(published.content).not.toContain("groups");
    expect(await brain.grants(boardId)).toEqual([]);
  });

  it("lets a group's right to edit a type change no record's groups", async () => {
    const write = (
      method: "POST" | "PUT",
      { cookie }: Person,
      frontmatter: Record<string, unknown>,
      more: Record<string, unknown> = {},
    ): Promise<Response> =>
      brain.api(method, "entities", cookie, {
        entityType: "report",
        frontmatter: { title: "Tide", ...frontmatter },
        body: "Text",
        ...more,
      });
    const own = { forGroup: "Board" };
    expect((await write("POST", carol, {})).status).toBe(403);
    expect((await write("POST", bob, { groups: ["Finance"] })).status).toBe(
      403,
    );
    const made = await write("POST", bob, own);
    expect(made.status).toBe(201);
    const { entityId } = created.parse(await made.json());
    const before = await brain.stored(`report/${entityId}`);
    expect(before.groups).toEqual(["Board"]);

    const { contentHash, audience } = opened.parse(
      await (
        await brain.api(
          "GET",
          `entities?type=report&id=${entityId}`,
          bob.cookie,
        )
      ).json(),
    ).entity;
    const at = { id: entityId, baseContentHash: contentHash, audience };
    for (const change of [
      { ...own, groups: ["Board", "Finance"] },
      { ...own, groups: [] },
      { forGroup: "" },
    ])
      expect((await write("PUT", bob, change, at)).status).toBe(403);
    expect(await brain.stored(`report/${entityId}`)).toEqual(before);
    expect(
      (await write("PUT", bob, { ...own, title: "Tides" }, at)).status,
    ).toBe(200);
    expect((await brain.stored(`report/${entityId}`)).groups).toEqual([
      "Board",
    ]);
  });

  it("lets a member name no group but their own when they write", async () => {
    await brain.group("Finance", [bob]);
    const write = (
      frontmatter: Record<string, unknown>,
      body = "Text",
      cookie = alice.cookie,
    ): Promise<Response> =>
      brain.api("POST", "entities", cookie, {
        entityType: "note",
        frontmatter,
        body,
      });
    const header = "---\ngroups: [Finance]\n---\nText\n";
    expect((await write({ groups: ["Finance"] })).status).toBe(403);
    expect((await write({ visibility: "shared" }, header)).status).toBe(403);
    expect((await write({ forGroup: "Board" }, header)).status).toBe(403);
    expect(await brain.service.listRecordsWithGroups()).toEqual([]);
    expect(
      (
        await write(
          { visibility: "restricted", groups: ["Finance"] },
          "Text",
          brain.admin,
        )
      ).status,
    ).toBe(201);
    expect(await brain.service.listRecordsWithGroups()).toHaveLength(1);
  });

  const prepare = async (id: string): Promise<Panel> => {
    const { contentHash } = await brain.stored(id);
    const response = await brain.share({
      action: "prepare",
      entityType: "note",
      id,
      contentHash,
    });
    expect(response.status).toBe(200);
    return panelReply.parse(await response.json());
  };
  const act = async (
    id: string,
    panel: Panel,
    action: Record<string, string>,
  ): Promise<Panel> => {
    const response = await brain.share({
      ...action,
      entityType: "note",
      id,
      contentHash: panel.contentHash,
      confirmation: panel.confirmation,
      operationId: crypto.randomUUID(),
    });
    expect(response.status).toBe(200);
    return panelReply.parse(await response.json());
  };

  it("shares with a group through the record, one step after another", async () => {
    await brain.import("plan", "---\nvisibility: restricted\n---\nThe plan\n");
    const prepared = await prepare("plan");
    const given = await act("plan", prepared, {
      action: "grant-group",
      groupId: boardId,
    });
    expect((await brain.stored("plan")).groups).toEqual(["Board"]);
    expect(await brain.exported("plan")).toBe(`${KEPT}The plan\n`);
    expect(given.groupReaders.map(({ name }) => name)).toEqual(["Board"]);
    await boardOnly("plan");

    // The panel's own answer is enough for the next step.
    const [candidate] = given.candidates.filter(({ name }) => name === "Carol");
    if (!candidate) throw new Error("Carol is no candidate");
    const both = await act("plan", given, {
      action: "grant",
      personId: candidate.personId,
    });
    const [reader] = both.groupReaders;
    if (!reader) throw new Error("No group reader");
    const ended = await act("plan", both, {
      action: "revoke",
      grantId: reader.grantId,
    });
    expect(ended.groupReaders).toEqual([]);
    expect(ended.readers.map(({ name }) => name)).toEqual(["Carol"]);
    expect((await brain.stored("plan")).groups).toBeUndefined();
    expect(await brain.opens("plan", bob)).toBe(false);
    // Nothing written afterwards brings it back.
    await save({ cookie: brain.admin }, "plan", { body: "Later" });
    expect(await brain.grants(boardId)).toEqual([]);
    // Who shared and who ended it is on record.
    const audit = await brain.auth.queryAuditEvents({
      limit: 50,
      offset: 0,
    });
    expect(
      audit.events
        .filter(({ action }) => action.startsWith("auth.entity_read"))
        .map(({ actorUserId }) => actorUserId),
    ).toEqual([brain.adminId, brain.adminId, brain.adminId]);
  });

  it("keeps its group when an Admin narrows who else reads it", async () => {
    await brain.import(
      "plan",
      "---\nvisibility: shared\ngroups: [Board]\n---\nThe plan\n",
    );
    expect(await brain.opens("plan", carol)).toBe(true);
    expect(await brain.grants(boardId)).toEqual(["plan"]);
    const narrow = (audience?: string): Promise<Response> =>
      save({ cookie: brain.admin }, "plan", {
        frontmatter: { visibility: "restricted" },
        ...(audience && { audience }),
      });
    // Asked once more, with the group still named among its readers.
    const review = z
      .strictObject({
        error: z.string(),
        code: z.literal("sharing-audience"),
        acknowledgement: z.string(),
      })
      .parse(await (await narrow()).json());
    expect((await narrow(review.acknowledgement)).status).toBe(200);
    await boardOnly("plan");
  });

  it("does not tell a person it is shared with whose record it is", async () => {
    const id = await minutes();
    const panel = await prepare(id);
    const candidate = panel.candidates.find(({ name }) => name === "Carol");
    if (!candidate) throw new Error("Carol is no candidate");
    await act(id, panel, { action: "grant", personId: candidate.personId });
    const shelf = z.object({
      records: z.array(z.looseObject({ grantId: z.string() })),
    });
    const list = shelf.parse(
      await (await brain.api("GET", "shared-records", carol.cookie)).json(),
    );
    const [record] = list.records;
    if (!record) throw new Error("Nothing shared with Carol");
    const detail = await (
      await brain.api(
        "GET",
        `shared-records?grant=${record.grantId}`,
        carol.cookie,
      )
    ).text();
    expect(detail).toContain("Minutes of the first meeting");
    expect(JSON.stringify(list) + detail).not.toContain("Board");
  });

  it("refuses to share a version the Admin has not seen", async () => {
    await brain.import("plan", "---\nvisibility: restricted\n---\nThe plan\n");
    const panel = await prepare("plan");
    await save({ cookie: brain.admin }, "plan", { body: "Changed" });
    const response = await brain.share({
      action: "grant-group",
      groupId: boardId,
      entityType: "note",
      id: "plan",
      contentHash: panel.contentHash,
      confirmation: panel.confirmation,
      operationId: crypto.randomUUID(),
    });
    expect(response.status).toBe(409);
    expect((await brain.stored("plan")).groups).toBeUndefined();
    expect(await brain.grants(boardId)).toEqual([]);
  });

  it("leaves a person's own access to what already ends it", async () => {
    const id = await minutes();
    const panel = await prepare(id);
    const candidate = panel.candidates.find(({ name }) => name === "Carol");
    if (!candidate) throw new Error("Carol is no candidate");
    await act(id, panel, { action: "grant", personId: candidate.personId });
    const own = async (): Promise<boolean> => {
      const grants = await brain.auth.entityReadGrants.forPerson(
        carol.personId,
      );
      const read = await Promise.all(
        grants.map((grant) => brain.service.readGrantedEntity(grant)),
      );
      return read.some((record) => record !== null);
    };
    expect(await own()).toBe(true);
    const admin = { cookie: brain.admin };
    // Naming other groups, or none, leaves it.
    await brain.group("Finance", []);
    await save(admin, id, { frontmatter: { groups: ["Finance"] } });
    expect(await own()).toBe(true);
    await save(admin, id, { frontmatter: { groups: [] } });
    expect(await own()).toBe(true);
    // An edit outside the brain makes the record a new instance, as before.
    const file = await brain.exported(id);
    await brain.import(id, file.replace("first", "second"));
    expect(await own()).toBe(false);
  });

  it("keeps what a service keeps for a group, as its room's pickup does", async () => {
    await brain.import("plan", "---\nvisibility: restricted\n---\nThe plan\n");
    const before = await brain.stored("plan");
    const board = await brain.runtime.peopleGroup(boardId);
    const address = { entityType: "note", id: "plan" };
    const kept = await board?.share(address);
    const after = await brain.stored("plan");
    expect(after.groups).toEqual(["Board"]);
    expect(kept).toEqual({
      replaced: before.contentHash,
      hash: after.contentHash,
    });
    await boardOnly("plan");
    // Again changes nothing, and a record that is gone is not made.
    expect(await board?.share(address)).toEqual({
      replaced: after.contentHash,
      hash: after.contentHash,
    });
    expect(await board?.share({ ...address, id: "gone" })).toBeUndefined();
  });

  it("writes only the groups into the file of a type with fields of its own", async () => {
    const file =
      "---\ntitle: Tide\nhanded: Ann\nvisibility: restricted\n---\nBody\n";
    await brain.import("report/tide", file);
    const address = { entityType: "report", id: "tide" };
    await (await brain.runtime.peopleGroup(boardId))?.share(address);
    const named = await brain.exported("report/tide");
    expect(named).toBe(
      file.replace(
        "visibility: restricted\n",
        "visibility: restricted\ngroups:\n  - Board\n",
      ),
    );
    await brain.import("report/tide", named.replace("Body", "Outside"));
    const seen = async ({ cookie }: Person): Promise<number> =>
      (await brain.api("GET", "entities?type=report&id=tide", cookie)).status;
    expect([await seen(bob), await seen(carol)]).toEqual([200, 404]);
    // The editor sends the type's own fields, and never the groups.
    const { frontmatter, contentHash, audience } = opened.parse(
      await (
        await brain.api("GET", "entities?type=report&id=tide", bob.cookie)
      ).json(),
    ).entity;
    expect(frontmatter).toMatchObject({ forGroup: "Board", title: "Tide" });
    expect(frontmatter).not.toHaveProperty("groups");
    const saved = await brain.api("PUT", "entities", bob.cookie, {
      ...address,
      frontmatter: { title: "Tides", forGroup: "Board" },
      body: "Inside",
      baseContentHash: contentHash,
      ...(audience && { audience }),
    });
    expect(saved.status).toBe(200);
    // A field the type does not name goes to the header's end, as before.
    expect(await brain.exported("report/tide")).toBe(
      "---\ntitle: Tides\nvisibility: restricted\ngroups:\n  - Board\nhanded: Ann\n---\nInside\n",
    );
    expect([await seen(alice), await seen(carol)]).toEqual([200, 404]);
  });

  it("writes the group into records shared before they named one, once", async () => {
    await brain.import("plan", "---\nvisibility: restricted\n---\nThe plan\n");
    const target = await brain.service.sharingTarget(
      await brain.stored("plan"),
      true,
    );
    if (!target) throw new Error("No target");
    await brain.auth.entityReadGrants.keepForGroup(
      brain.adminId,
      boardId,
      target,
    );
    await nameGrantedGroups(brain.deps);
    expect((await brain.stored("plan")).groups).toEqual(["Board"]);
    await brain.startup();
    await boardOnly("plan");
  });

  it("ends a grant its record does not name", async () => {
    await brain.import("plan", "---\nvisibility: restricted\n---\nThe plan\n");
    const target = await brain.service.sharingTarget(
      await brain.stored("plan"),
      true,
    );
    if (!target) throw new Error("No target");
    await brain.auth.entityReadGrants.keepForGroup(
      brain.adminId,
      boardId,
      target,
    );
    await brain.startup();
    expect(await brain.grants(boardId)).toEqual([]);
    expect(await brain.opens("plan", bob)).toBe(false);
  });
});
