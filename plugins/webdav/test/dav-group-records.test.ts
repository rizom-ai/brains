import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import {
  agentAskContract,
  commentListContract,
  entrySearchAcrossBrainsContract,
  publishRequestContract,
} from "@brains/contracts";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createMockEmbeddingService,
  createTestEntity,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import {
  defineServicePlugin,
  instantiatePluginPackageDefinition,
  serviceRuntime,
  type ServiceRuntime,
  type WebRouteDefinition,
} from "@brains/plugins";
import { createMockShell, registerAll } from "@brains/plugins/test";
import { PermissionService, type PermissionConfig } from "@brains/templates";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import webdavPackage from "../src";
import packageJson from "../package.json";
import { doc, hrefs } from "./drive";

const SYNC = { "x-brain-sync": "1" };
/** A `Destination` header for a path on this drive. */
const dest = (path: string): Record<string, string> => ({
  destination: `https://brain.test${path}`,
});
const RESTRICTED = "visibility: restricted\n";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mP8z8Dwn4GBgYEJRIAAHB0CA7LxDwEAAAAASUVORK5CYII=",
  "base64",
);
const issued = z.looseObject({
  appPassword: z.object({ username: z.string(), password: z.string() }),
});

/** A person as their mount signs in: an `Authorization` header, or none. */
type Login = string | undefined;

/** The drive over the real entity and auth services, on databases of its own. */
describe("a group's records on its members' drives", () => {
  let dir: string;
  let service: EntityService;
  let shell: ReturnType<typeof createMockShell>;
  let permissions: PermissionService;
  let backend: ReturnType<typeof authServicePlugin>;
  let auth: ReturnType<typeof authServiceOf>;
  let routes: WebRouteDefinition[];
  let adminId: string;
  let boardId: string;
  let admin: Login;
  let alice: Login;
  let bob: Login;
  let bobPerson: string;
  let bobId: string;
  let carol: Login;

  /** An app password as a person makes one under Account → Drive. */
  async function appPassword(
    cookie: string,
    access: "read" | "write",
  ): Promise<string> {
    const response = await auth.handleRequest(
      new Request("https://brain.test/auth/account/mutations", {
        method: "POST",
        headers: {
          Cookie: cookie,
          Origin: "https://brain.test",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "createAppPassword",
          confirmation: "createAppPassword",
          label: "Laptop",
          access,
        }),
      }),
    );
    const { username, password } = issued.parse(
      await response.json(),
    ).appPassword;
    return `Basic ${btoa(`${username}:${password}`)}`;
  }

  async function person(
    displayName: string,
    access: "read" | "write" = "write",
  ): Promise<{ login: string; userId: string; personId: string }> {
    const { userId, personId } = await auth.createUser({
      displayName,
      role: "trusted",
      status: "active",
    });
    const { cookie } = await auth.createAuthSession(userId);
    return { login: await appPassword(cookie, access), userId, personId };
  }

  const addMember = (personId: string): Promise<unknown> =>
    auth.peopleGroups.apply(adminId, {
      action: "add-member",
      groupId: boardId,
      personId,
    });

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "webdav-group-records-"));
    const logger = createSilentLogger();
    const registry = EntityRegistry.createFresh(logger);
    for (const type of ["note", "post", "conflict"])
      registry.registerEntityType(
        type,
        baseEntitySchema,
        createTestEntityAdapter(type, { hasBody: true }),
      );
    registry.registerEntityType(
      "image",
      baseEntitySchema,
      createTestEntityAdapter("image"),
      { binaryStorage: "asset" },
    );
    const dbConfig = { url: `file:${dir}/entities.db` };
    await migrateEntities(dbConfig, logger);
    service = EntityService.createFresh({
      dbConfig,
      embeddingDbConfig: { url: `file:${dir}/embeddings.db` },
      entityRegistry: registry,
      logger,
      jobQueueService: createMockShell().getJobQueueService(),
      embeddingsEnabled: true,
      embeddingService: createMockEmbeddingService(),
    });
    await service.initialize();
    shell = createMockShell({ domain: "brain.test", entityService: service });
    spyOn(shell, "getEntityRegistry").mockReturnValue(registry);
    // One for the whole test, which may put other rules in its place.
    permissions = new PermissionService({});
    shell.getPermissionService = (): PermissionService => permissions;
    backend = authServicePlugin({ storageDir: join(dir, "auth") });
    await backend.register(shell);
    auth = authServiceOf(shell.getAuthRegistry());
    const session = await auth.createAuthSession();
    adminId = session.subject;
    admin = await appPassword(session.cookie, "write");
    boardId = (
      await auth.peopleGroups.apply(adminId, {
        action: "create",
        name: "Board",
      })
    ).id;
    const first = await person("Alice");
    const second = await person("Bob");
    alice = first.login;
    bob = second.login;
    bobId = second.userId;
    bobPerson = second.personId;
    carol = (await person("Carol")).login;
    await addMember(first.personId);
    await addMember(bobPerson);

    const plugins = instantiatePluginPackageDefinition(
      webdavPackage,
      {},
      { name: packageJson.name, version: packageJson.version },
      { pluginId: "webdav" },
    );
    await registerAll(shell, plugins);
    routes = plugins.flatMap((plugin) => plugin.getWebRoutes?.() ?? []);
    await add("note", "welcome", "public");
    await add("note", "handbook", "shared");
  });
  afterEach(async () => {
    await backend.shutdown?.();
    service.close();
    await rm(dir, { recursive: true, force: true });
  });

  async function add(
    entityType: string,
    id: string,
    visibility: BaseEntity["visibility"],
  ): Promise<void> {
    await service.createEntity({
      entity: createTestEntity(entityType, {
        id,
        content: doc(
          id,
          visibility === "public" ? "" : `visibility: ${visibility}\n`,
        ),
        visibility,
      }),
      options: { contentForm: "document" },
    });
  }
  async function stored(
    id: string,
    entityType = "note",
  ): Promise<BaseEntity | null> {
    return service.getEntityRaw({
      entityType,
      id,
      visibilityScope: "restricted",
      source: true,
    });
  }
  /** Give the board a restricted record, as Studio keeps one for a group. */
  async function give(id: string, entityType = "note"): Promise<void> {
    const record = await stored(id, entityType);
    const target = record && (await service.sharingTarget(record, true));
    if (!target) throw new Error(`No target for ${id}`);
    await auth.entityReadGrants.keepForGroup(adminId, boardId, target);
    await service.updateEntity({ entity: { ...record, groups: ["Board"] } });
  }
  async function keep(id: string, entityType = "note"): Promise<void> {
    await add(entityType, id, "restricted");
    await give(id, entityType);
  }
  async function dav(
    login: Login,
    method: string,
    path: string,
    options: { headers?: Record<string, string>; body?: BodyInit } = {},
  ): Promise<Response> {
    const route = routes.find((candidate) => candidate.method === method);
    if (!route) throw new Error(`No ${method} route`);
    return route.handler(
      new Request(`https://brain.test${path}`, {
        method,
        headers: {
          ...(login !== undefined && { authorization: login }),
          ...options.headers,
        },
        ...(options.body !== undefined && { body: options.body }),
      }),
    );
  }
  const list = async (login: Login, path = "/dav/"): Promise<string[]> =>
    hrefs(await dav(login, "PROPFIND", path, { headers: { depth: "1" } }));
  const paths = async (
    login: Login,
    query: string,
    key: "results" | "related",
  ): Promise<string[]> => {
    const response = await dav(login, "GET", `/dav/.brain/${query}`, {
      headers: SYNC,
    });
    const found = z
      .record(z.string(), z.unknown())
      .parse(await response.json())[key];
    return z
      .array(z.looseObject({ path: z.string() }))
      .parse(found)
      .map(({ path }) => path)
      .sort();
  };
  const status = async (
    login: Login,
    method: string,
    path: string,
    options?: Parameters<typeof dav>[3],
  ): Promise<number> => (await dav(login, method, path, options)).status;

  /** Everything a mount can ask about the board's records, as answered. */
  async function asked(login: Login): Promise<unknown[]> {
    const answers: unknown[] = [];
    for (const [method, path, headers] of [
      ["PROPFIND", "/dav/", { depth: "1" }],
      ["PROPFIND", "/dav/", { depth: "1", ...SYNC }],
      ["PROPFIND", "/dav/post/", { depth: "1" }],
      ["PROPFIND", "/dav/minutes.md", { depth: "0" }],
      ["GET", "/dav/minutes.md", {}],
      ["HEAD", "/dav/minutes.md", {}],
      ["GET", "/dav/post/plan.md", {}],
      ["GET", "/dav/.brain/search?q=minutes", SYNC],
      ["GET", "/dav/.brain/search?q=body", SYNC],
      ["GET", "/dav/.brain/related?path=minutes.md", SYNC],
      ["GET", "/dav/.brain/related?path=handbook.md", SYNC],
      ["GET", "/dav/.brain/comments?path=minutes.md", SYNC],
      ["DELETE", "/dav/minutes.md", {}],
      ["MOVE", "/dav/minutes.md", dest("/dav/renamed.md")],
      ["MOVE", "/dav/minutes.md", dest("/dav/minutes.md~")],
      ["PROPPATCH", "/dav/minutes.md", {}],
    ] as const) {
      const response = await dav(login, method, path, { headers });
      answers.push([
        method,
        path,
        response.status,
        [...response.headers],
        await response.text(),
      ]);
    }
    return answers;
  }
  const embed = async (entityType: string, id: string): Promise<void> => {
    const entity = await stored(id, entityType);
    if (!entity) throw new Error(`Missing ${id}`);
    await service.storeEmbedding({
      entityId: id,
      entityType,
      embedding: new Float32Array(1536).fill(0.1),
      contentHash: entity.contentHash,
    });
  };

  it("are in the folders they belong to, open, and are found", async () => {
    await keep("minutes");
    await keep("plan", "post");
    await add("note", "unkept", "restricted");
    for (const [type, id] of [
      ["note", "minutes"],
      ["note", "unkept"],
      ["note", "handbook"],
      ["post", "plan"],
    ] as const)
      await embed(type, id);

    expect(await list(alice)).toEqual([
      "/dav/",
      // Only the board's post is in it.
      "/dav/post/",
      "/dav/handbook.md",
      "/dav/minutes.md",
      "/dav/welcome.md",
    ]);
    expect(await list(alice, "/dav/post/")).toEqual([
      "/dav/post/",
      "/dav/post/plan.md",
    ]);
    const opened = await dav(alice, "GET", "/dav/minutes.md");
    expect(opened.status).toBe(200);
    expect(await opened.text()).toContain("Body of minutes");
    expect(await paths(alice, "search?q=minutes", "results")).toContain(
      "minutes.md",
    );
    expect(await paths(alice, "search?q=body", "results")).not.toContain(
      "unkept.md",
    );
    expect(await paths(alice, "related?path=minutes.md", "related")).toEqual([
      "handbook.md",
      "post/plan.md",
    ]);
    expect(await paths(alice, "related?path=handbook.md", "related")).toEqual([
      "minutes.md",
      "post/plan.md",
    ]);
    expect(await status(alice, "GET", "/dav/unkept.md")).toBe(404);
  });

  it("change nothing for anyone else", async () => {
    const guest = await person("Guest");
    await addMember(guest.personId);
    await auth.updateUserRole(guest.userId, "public");
    const others: Login[] = [
      carol,
      guest.login,
      undefined,
      `Basic ${btoa("dav-nobody:wrong")}`,
    ];
    await embed("note", "handbook");
    const before = await Promise.all(others.map(asked));

    await keep("minutes");
    await keep("plan", "post");
    await embed("note", "minutes");
    await embed("post", "plan");

    expect(await Promise.all(others.map(asked))).toEqual(before);
    // A taken name is taken, as for any record a person may not see.
    expect(
      await status(carol, "PUT", "/dav/minutes.md", { body: doc("Mine") }),
    ).toBe(412);
    expect((await stored("minutes"))?.content).toContain("Body of minutes");
  });

  // Auth resolves no app password of a Public account. Past that, the drive
  // of a guest, who is one in the group, holds the group's records.
  it("would be on a guest's drive beside what is public, and nothing shared", async () => {
    const guest = await person("Guest");
    await addMember(guest.personId);
    const { resolveAppPassword } = auth;
    spyOn(auth, "resolveAppPassword").mockImplementation(async (request) => {
      const grant = await resolveAppPassword.call(auth, request);
      return (
        grant && {
          ...grant,
          principal: {
            ...grant.principal,
            role: "public",
            permissionLevel: "public",
          },
        }
      );
    });
    await keep("minutes");
    await keep("plan", "post");
    await add("note", "unkept", "restricted");
    for (const id of ["minutes", "handbook", "unkept"]) await embed("note", id);

    expect(await list(guest.login)).toEqual([
      "/dav/",
      "/dav/post/",
      "/dav/minutes.md",
      "/dav/welcome.md",
    ]);
    expect(await status(guest.login, "GET", "/dav/minutes.md")).toBe(200);
    for (const path of ["/dav/handbook.md", "/dav/unkept.md"])
      expect(await status(guest.login, "GET", path)).toBe(404);
    const found = await paths(guest.login, "search?q=body", "results");
    expect(found).toEqual(["minutes.md"]);

    // No rule here says who may edit: the record keeps its readers anyway.
    const before = await stored("minutes");
    expect(await status(guest.login, "DELETE", "/dav/minutes.md")).toBe(403);
    for (const visibility of ["shared", "public"])
      expect(
        await status(guest.login, "PUT", "/dav/minutes.md", {
          body: doc("Opened", `visibility: ${visibility}\n`),
        }),
      ).toBe(403);
    const save = (): Promise<number> =>
      status(guest.login, "PUT", "/dav/minutes.md", {
        body: doc("By a guest", RESTRICTED),
      });
    const updates = { "*": { update: "admin" } } as const;
    const govern = (config: PermissionConfig): void => {
      const rules = new PermissionService(config);
      spyOn(permissions, "hasGroupActions").mockImplementation(() =>
        rules.hasGroupActions(),
      );
      spyOn(permissions, "assertEntityActionAllowed").mockImplementation(
        (...asked) => rules.assertEntityActionAllowed(...asked),
      );
    };
    govern({ entityActions: updates });
    expect(await save()).toBe(403);
    expect(await stored("minutes")).toEqual(before);
    // The group may edit, so its guest does.
    govern({
      entityActions: updates,
      groupActions: { Board: { note: ["update"] } },
    });
    expect(await save()).toBe(204);
    expect(await stored("minutes")).toMatchObject({
      content: expect.stringContaining("Body of By a guest"),
      visibility: "restricted",
      groups: ["Board"],
    });

    await auth.peopleGroups.apply(adminId, {
      action: "remove-member",
      groupId: boardId,
      personId: guest.personId,
    });
    expect(await list(guest.login)).toEqual(["/dav/", "/dav/welcome.md"]);
    expect(await status(guest.login, "GET", "/dav/minutes.md")).toBe(404);
  });

  it("are to an Admin what they were before they were the group's", async () => {
    await add("note", "minutes", "restricted");
    await add("post", "plan", "restricted");
    const read = async (): Promise<unknown[]> => [
      await list(admin),
      await list(admin, "/dav/post/"),
      await paths(admin, "search?q=minutes", "results"),
      await (await dav(admin, "GET", "/dav/minutes.md")).text(),
    ];
    const before = await read();
    await give("minutes");
    await give("plan", "post");
    // Its file names the group, and nothing else is different.
    const named = await read();
    expect(named.pop()).toBe(
      String(before.pop()).replace(
        "visibility: restricted\n",
        "visibility: restricted\ngroups:\n  - Board\n",
      ),
    );
    expect(named).toEqual(before);

    expect(
      await status(admin, "PUT", "/dav/minutes.md", {
        body: doc("Open", "visibility: shared\n"),
      }),
    ).toBe(204);
    expect((await stored("minutes"))?.visibility).toBe("shared");
    expect(await status(admin, "DELETE", "/dav/post/plan.md")).toBe(204);
  });

  it("are gone at the next request once someone leaves", async () => {
    await keep("minutes");
    expect(await status(bob, "GET", "/dav/minutes.md")).toBe(200);
    await auth.peopleGroups.apply(adminId, {
      action: "remove-member",
      groupId: boardId,
      personId: bobPerson,
    });
    expect(await status(bob, "GET", "/dav/minutes.md")).toBe(404);
    expect(await list(bob)).not.toContain("/dav/minutes.md");
    expect(await paths(bob, "search?q=minutes", "results")).not.toContain(
      "minutes.md",
    );
    expect(
      await status(bob, "PUT", "/dav/minutes.md", { body: doc("Late") }),
    ).toBe(412);
    expect((await stored("minutes"))?.content).toContain("Body of minutes");
    expect(await status(alice, "GET", "/dav/minutes.md")).toBe(200);
  });

  it("are not saved by someone who left while the save was under way", async () => {
    await keep("minutes");
    const { list: groups } = auth.peopleGroups;
    let calls = 0;
    // The request's reads see the group; the save's own question does not.
    const spy = spyOn(auth.peopleGroups, "list").mockImplementation(
      async () => {
        calls += 1;
        return calls <= 2 ? groups() : [];
      },
    );
    const response = await dav(bob, "PUT", "/dav/minutes.md", {
      body: doc("Late", RESTRICTED),
    });
    spy.mockRestore();
    expect(calls).toBeGreaterThan(2);
    expect(response.status).toBe(403);
    expect((await stored("minutes"))?.content).toContain("Body of minutes");
  });

  it("are saved by a member, over the version they opened", async () => {
    await keep("minutes");
    const opened = await dav(alice, "GET", "/dav/minutes.md");
    const etag = opened.headers.get("etag") ?? "";
    const text = (await opened.text()).replace("Body of", "Amended body of");
    expect(
      await status(alice, "PUT", "/dav/minutes.md", {
        headers: { "if-match": etag },
        body: text,
      }),
    ).toBe(204);
    const after = await stored("minutes");
    expect(after?.content).toContain("Amended body of minutes");
    expect(after?.visibility).toBe("restricted");
    // The other member still reads it, and nobody else does.
    expect(await (await dav(bob, "GET", "/dav/minutes.md")).text()).toContain(
      "Amended",
    );
    expect(await status(carol, "GET", "/dav/minutes.md")).toBe(404);
    // The version Alice opened is no longer the one stored.
    expect(
      await status(bob, "PUT", "/dav/minutes.md", {
        headers: { "if-match": etag },
        body: doc("Older", RESTRICTED),
      }),
    ).toBe(412);
    // An editor's atomic save: a temporary file renamed onto the note.
    await dav(bob, "PUT", "/dav/.minutes.md.swp", {
      body: doc("Atomic", RESTRICTED),
    });
    expect(
      await status(bob, "MOVE", "/dav/.minutes.md.swp", {
        headers: dest("/dav/minutes.md"),
      }),
    ).toBe(204);
    expect((await stored("minutes"))?.content).toContain("Body of Atomic");
    expect(await status(alice, "GET", "/dav/minutes.md")).toBe(200);
  });

  it("keep their readers whatever a member's file says of them", async () => {
    await keep("minutes");
    const before = await stored("minutes");
    for (const visibility of ["shared", "public"]) {
      expect(
        await status(alice, "PUT", "/dav/minutes.md", {
          body: doc("Opened", `visibility: ${visibility}\n`),
        }),
      ).toBe(403);
      expect(await stored("minutes")).toEqual(before);
    }
    expect(await status(carol, "GET", "/dav/minutes.md")).toBe(404);

    // A file that names none says nothing about who reads it.
    expect(
      await status(alice, "PUT", "/dav/minutes.md", { body: doc("Silent") }),
    ).toBe(204);
    const after = await stored("minutes");
    expect(after?.content).toContain("Body of Silent");
    // Stated in the stored file too, so a rebuild from files keeps it.
    expect(after?.content).toContain("visibility: restricted");
    expect(after?.visibility).toBe("restricted");
    expect(await status(bob, "GET", "/dav/minutes.md")).toBe(200);
    expect(await status(carol, "GET", "/dav/minutes.md")).toBe(404);
  });

  it("name their groups in a file only an Admin changes", async () => {
    await keep("minutes");
    const before = await stored("minutes");
    const named = (groups: string): string =>
      doc("Named", `${RESTRICTED}groups: ${groups}\n`);
    for (const groups of ["[]", "[Finance]", "[Board, Finance]"])
      expect(
        await status(alice, "PUT", "/dav/minutes.md", { body: named(groups) }),
      ).toBe(403);
    expect(await stored("minutes")).toEqual(before);
    // Nor on a record their role lets them write, or a new one.
    const handbook = await stored("handbook");
    for (const path of ["/dav/handbook.md", "/dav/agenda.md"])
      expect(
        await status(alice, "PUT", path, {
          body: doc("Named", "visibility: shared\ngroups: [Board]\n"),
        }),
      ).toBe(403);
    expect(await stored("handbook")).toEqual(handbook);
    expect(await stored("agenda")).toBeNull();

    // The same names, or none at all, leave the record with its group.
    for (const body of [named("[Board]"), doc("Silent", RESTRICTED)]) {
      expect(await status(alice, "PUT", "/dav/minutes.md", { body })).toBe(204);
      expect((await stored("minutes"))?.groups).toEqual(["Board"]);
    }
    expect(await status(bob, "GET", "/dav/minutes.md")).toBe(200);

    expect(
      await status(admin, "PUT", "/dav/minutes.md", {
        body: named("[Finance]"),
      }),
    ).toBe(204);
    expect((await stored("minutes"))?.groups).toEqual(["Finance"]);
    // One line taken out is a change to the file like any other.
    expect(
      await status(admin, "PUT", "/dav/minutes.md", { body: named("[]") }),
    ).toBe(204);
    expect((await stored("minutes"))?.groups).toBeUndefined();
    expect(
      await status(admin, "PUT", "/dav/agenda.md", { body: named("[Board]") }),
    ).toBe(201);
    expect((await stored("agenda"))?.groups).toEqual(["Board"]);
    // Read as public it would open to everyone what is meant for a few.
    for (const path of ["/dav/welcome.md", "/dav/new.md"])
      expect(
        await status(admin, "PUT", path, {
          body: doc("Named", "visibility: public\ngroups: [Board]\n"),
        }),
      ).toBe(422);
    expect(await stored("new")).toBeNull();
    // An entry its group had is taken public, and the group's no longer.
    expect(
      await status(admin, "PUT", "/dav/agenda.md", {
        body: doc("Named", "visibility: public\ngroups: [Board]\n"),
      }),
    ).toBe(204);
    expect((await stored("agenda"))?.groups).toBeUndefined();
    // A list of names is what the field holds.
    expect(
      await status(admin, "PUT", "/dav/agenda.md", { body: named("Board") }),
    ).toBe(422);
  });

  it("are read but not saved with a read-only app password", async () => {
    await keep("minutes");
    const { cookie } = await auth.createAuthSession(bobId);
    const reader = await appPassword(cookie, "read");
    expect(await status(reader, "GET", "/dav/minutes.md")).toBe(200);
    expect(await list(reader)).toContain("/dav/minutes.md");
    expect(
      await status(reader, "PUT", "/dav/minutes.md", {
        body: doc("Mine", RESTRICTED),
      }),
    ).toBe(403);
    expect((await stored("minutes"))?.content).toContain("Body of minutes");
  });

  it("are not made, deleted or renamed by a member", async () => {
    await keep("minutes");
    const before = await stored("minutes");
    expect(
      await status(alice, "PUT", "/dav/agenda.md", {
        body: doc("Agenda", RESTRICTED),
      }),
    ).toBe(403);
    expect(await stored("agenda")).toBeNull();
    expect(await status(alice, "DELETE", "/dav/minutes.md")).toBe(403);
    expect(
      await status(alice, "MOVE", "/dav/minutes.md", {
        headers: dest("/dav/renamed.md"),
      }),
    ).toBe(403);
    expect(await stored("renamed")).toBeNull();
    expect(await stored("minutes")).toEqual(before);
    // The grant is on the record still: the other member reads it.
    expect(await status(bob, "GET", "/dav/minutes.md")).toBe(200);

    // The action policy allows a Trusted person both on their own level.
    expect(
      await status(alice, "MOVE", "/dav/handbook.md", {
        headers: dest("/dav/guidebook.md"),
      }),
    ).toBe(201);
    expect(await status(alice, "DELETE", "/dav/guidebook.md")).toBe(204);
  });

  it("keep a file's bytes, whose replacement would end the group's access", async () => {
    const stagedAsset = await service.stageAsset(PNG, {
      maxBytes: 4096,
      expectedSize: PNG.byteLength,
    });
    await service.createEntity({
      entity: createTestEntity("image", {
        id: "seal",
        content: stagedAsset.ref,
        metadata: { format: "png" },
        visibility: "restricted",
      }),
      stagedAsset,
    });
    await give("seal", "image");
    const before = await stored("seal", "image");
    const opened = await dav(alice, "GET", "/dav/image/seal.png");
    expect(Buffer.from(await opened.arrayBuffer())).toEqual(PNG);
    expect(
      await status(alice, "PUT", "/dav/image/seal.png", { body: PNG }),
    ).toBe(403);
    expect(await stored("seal", "image")).toEqual(before);
    expect(await status(bob, "GET", "/dav/image/seal.png")).toBe(200);
  });

  it("are not handed on by the drive's own calls", async () => {
    await keep("minutes");
    const heard: Array<{ name: string; payload: unknown }> = [];
    for (const { name } of [
      agentAskContract,
      commentListContract,
      entrySearchAcrossBrainsContract,
      publishRequestContract,
    ])
      shell.getMessageBus().subscribe(name, async ({ payload }) => {
        heard.push({ name, payload });
        return { success: false, error: "Not here" };
      });
    const post = (call: string, body: unknown): Promise<Response> =>
      dav(alice, "POST", `/dav/.brain/${call}`, {
        headers: SYNC,
        body: JSON.stringify(body),
      });

    expect((await post("publish", { path: "minutes.md" })).status).toBe(409);
    const comments = await dav(
      alice,
      "GET",
      "/dav/.brain/comments?path=minutes.md",
      { headers: SYNC },
    );
    expect(await comments.json()).toEqual({ threads: [], proposals: [] });
    await dav(alice, "GET", "/dav/.brain/related?path=minutes.md&brains=all", {
      headers: SYNC,
    });
    expect(heard).toEqual([]);

    await post("ask", { question: "What is this?", path: "minutes.md" });
    expect(heard.map(({ name }) => name)).toEqual([agentAskContract.name]);
    expect(JSON.stringify(heard)).not.toContain("Body of minutes");
  });

  it("are asked for through a binding only the drive has", async () => {
    let runtime: ServiceRuntime | undefined;
    const plugins = instantiatePluginPackageDefinition(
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
    );
    await registerAll(shell, plugins);
    if (!runtime) throw new Error("No runtime");
    const reached = runtime;
    expect(() => reached.groupRecords()).toThrow("Only the drive");
  });
});
