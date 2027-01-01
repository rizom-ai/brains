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
  createTestEntity,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import {
  instantiatePluginPackageDefinition,
  type WebRouteDefinition,
} from "@brains/plugins";
import { createMockShell, registerAll } from "@brains/plugins/test";
import { PermissionService, type PermissionConfig } from "@brains/templates";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import webdavPackage from "../src";
import packageJson from "../package.json";
import { doc } from "./drive";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mP8z8Dwn4GBgYEJRIAAHB0CA7LxDwEAAAAASUVORK5CYII=",
  "base64",
);
const issued = z.looseObject({
  appPassword: z.object({ username: z.string(), password: z.string() }),
});
const byAdmins = {
  create: "admin",
  update: "admin",
  delete: "admin",
  publish: "admin",
} as const;
const rights: PermissionConfig = {
  entityActions: {
    note: byAdmins,
    letter: { ...byAdmins, create: "trusted", update: "trusted" },
    image: { ...byAdmins, create: "trusted", update: "trusted" },
  },
  groupActions: {
    Team: { note: ["create", "update"] },
    Press: { letter: ["update", "publish"], image: ["update", "publish"] },
  },
};

/** The drive over the real entity and auth services, with a rights table. */
describe("what a group may do on the drive", () => {
  let dir: string;
  let service: EntityService;
  let shell: ReturnType<typeof createMockShell>;
  let backend: ReturnType<typeof authServicePlugin>;
  let auth: ReturnType<typeof authServiceOf>;
  let routes: WebRouteDefinition[];
  let admin: string;
  let alice: string;
  let pia: string;
  let carol: string;

  async function appPassword(cookie: string): Promise<string> {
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
          access: "write",
        }),
      }),
    );
    const { username, password } = issued.parse(
      await response.json(),
    ).appPassword;
    return `Basic ${btoa(`${username}:${password}`)}`;
  }

  /** The drive as a brain with this policy starts it. */
  async function start(config: PermissionConfig): Promise<void> {
    const permissions = new PermissionService(config);
    shell.getPermissionService = (): PermissionService => permissions;
    const plugins = instantiatePluginPackageDefinition(
      webdavPackage,
      {},
      { name: packageJson.name, version: packageJson.version },
      { pluginId: "webdav" },
    );
    await registerAll(shell, plugins);
    routes = plugins.flatMap((plugin) => plugin.getWebRoutes?.() ?? []);
  }

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "webdav-group-rights-"));
    const logger = createSilentLogger();
    const registry = EntityRegistry.createFresh(logger);
    for (const type of ["note", "letter"])
      registry.registerEntityType(
        type,
        baseEntitySchema,
        createTestEntityAdapter(type, { hasBody: true }),
      );
    registry.registerEntityType(
      "appointment",
      baseEntitySchema,
      createTestEntityAdapter("appointment", { hasBody: true }),
      { defaultVisibility: "restricted" },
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
      embeddingsEnabled: false,
      embeddingService: createRefusingEmbeddingService(),
    });
    shell = createMockShell({ domain: "brain.test", entityService: service });
    spyOn(shell, "getEntityRegistry").mockReturnValue(registry);
    backend = authServicePlugin({ storageDir: join(dir, "auth") });
    await backend.register(shell);
    auth = authServiceOf(shell.getAuthRegistry());
    const session = await auth.createAuthSession();
    admin = await appPassword(session.cookie);
    const person = async (displayName: string): Promise<[string, string]> => {
      const { userId, personId } = await auth.createUser({
        displayName,
        role: "trusted",
        status: "active",
      });
      const { cookie } = await auth.createAuthSession(userId);
      return [await appPassword(cookie), personId];
    };
    const group = async (name: string, personId: string): Promise<void> => {
      const { id } = await auth.peopleGroups.apply(session.subject, {
        action: "create",
        name,
      });
      await auth.peopleGroups.apply(session.subject, {
        action: "add-member",
        groupId: id,
        personId,
      });
    };
    const [first, alicePerson] = await person("Alice");
    const [second, piaPerson] = await person("Pia");
    alice = first;
    pia = second;
    [carol] = await person("Carol");
    await group("Team", alicePerson);
    await group("Press", piaPerson);
  });
  afterEach(async () => {
    await backend.shutdown?.();
    service.close();
    await rm(dir, { recursive: true, force: true });
  });

  async function put(
    login: string,
    path: string,
    body: BodyInit,
  ): Promise<{ status: number; text: string }> {
    const route = routes.find((candidate) => candidate.method === "PUT");
    if (!route) throw new Error("No PUT route");
    const response = await route.handler(
      new Request(`https://brain.test/dav/${path}`, {
        method: "PUT",
        headers: { authorization: login },
        body,
      }),
    );
    return { status: response.status, text: await response.text() };
  }
  const stored = (entityType: string, id: string): Promise<BaseEntity | null> =>
    service.getEntityRaw({
      entityType,
      id,
      visibilityScope: "restricted",
      source: true,
    });
  async function add(
    entityType: string,
    id: string,
    visibility: BaseEntity["visibility"],
  ): Promise<void> {
    await service.createEntity({
      entity: createTestEntity(entityType, {
        id,
        content: doc(id, `visibility: ${visibility}\n`),
        visibility,
      }),
      options: { contentForm: "document" },
    });
  }

  it("a member writes and edits what their role alone may not", async () => {
    await start(rights);
    expect((await put(alice, "plan.md", doc("Plan"))).status).toBe(201);
    expect((await put(alice, "plan.md", doc("Amended"))).status).toBe(204);
    expect((await stored("note", "plan"))?.content).toContain(
      "Body of Amended",
    );
    for (const path of ["mine.md", "plan.md"])
      expect(await put(carol, path, doc("Mine"))).toMatchObject({
        status: 403,
        text: expect.stringContaining("requires Admin permission"),
      });
    expect(await stored("note", "mine")).toBeNull();
  });

  it("a group's right to edit does not reach the groups a record names", async () => {
    await start(rights);
    await add("note", "plan", "shared");
    const naming = doc("Plan", "visibility: shared\ngroups: [Team]\n");
    expect(await put(alice, "plan.md", naming)).toMatchObject({
      status: 403,
      text: expect.stringContaining("Only an Admin changes the groups"),
    });
    expect((await stored("note", "plan"))?.groups).toBeUndefined();
    expect((await put(admin, "plan.md", naming)).status).toBe(204);
    const without = doc("Plan", "visibility: shared\ngroups: []\n");
    expect((await put(alice, "plan.md", without)).status).toBe(403);
    expect((await put(alice, "plan.md", doc("Amended"))).status).toBe(204);
    expect((await stored("note", "plan"))?.groups).toEqual(["Team"]);
  });

  it("asks for a person's groups only while the brain grants one something", async () => {
    const list = spyOn(auth.peopleGroups, "list");
    /** How often a refused save reads the groups, its own reads included. */
    const asked = async (config: PermissionConfig): Promise<number> => {
      await start(config);
      list.mockClear();
      expect((await put(carol, "plan.md", doc("Plan"))).status).toBe(403);
      return list.mock.calls.length;
    };
    const without = await asked({ entityActions: { note: byAdmins } });
    expect(await asked(rights)).toBe(without + 1);
  });

  it("a file is made public only by someone who may publish it", async () => {
    await start(rights);
    const open = doc("Open", "visibility: public\n");
    await add("letter", "note", "shared");
    for (const path of ["letter/new.md", "letter/note.md"])
      expect(await put(carol, path, open)).toMatchObject({
        status: 403,
        text: expect.stringContaining(
          "ask an Admin to set its visibility to public",
        ),
      });
    expect(await stored("letter", "new")).toBeNull();
    expect((await stored("letter", "note"))?.visibility).toBe("shared");
    expect((await put(pia, "letter/note.md", open)).status).toBe(204);
    expect((await stored("letter", "note"))?.visibility).toBe("public");
    // It is public now: saving it again is no publishing.
    expect(
      (await put(carol, "letter/note.md", doc("Again", "visibility: public\n")))
        .status,
    ).toBe(204);
    expect((await put(admin, "letter/new.md", open)).status).toBe(201);
  });

  it("a new file that names no visibility starts where its type does", async () => {
    await start(rights);
    await add("appointment", "first", "restricted");
    await put(admin, "appointment/mine.md", doc("Mine"));
    const mine = await stored("appointment", "mine");
    expect(mine?.visibility).toBe("restricted");
    expect(mine?.content).toContain("visibility: restricted");
    await add("appointment", "team", "shared");
    await put(carol, "appointment/hers.md", doc("Hers"));
    expect((await stored("appointment", "hers"))?.visibility).toBe("shared");
    const open = doc("Open", "visibility: public\n");
    await put(admin, "appointment/open.md", open);
    const opened = await stored("appointment", "open");
    expect(opened?.visibility).toBe("public");
    expect(opened?.content).toContain("visibility: public");
  });

  it("a new file that names no visibility is public only from who may publish it", async () => {
    await start(rights);
    await add("letter", "first", "shared");
    await put(carol, "letter/hers.md", doc("Hers"));
    const hers = await stored("letter", "hers");
    expect(hers?.visibility).toBe("shared");
    // Stated in the stored file too, so a rebuild from files keeps it.
    expect(hers?.content).toContain("visibility: shared");
    await put(admin, "letter/mine.md", doc("Mine"));
    expect((await stored("letter", "mine"))?.visibility).toBe("public");
    await put(pia, "letter/press.md", doc("Press"));
    expect((await stored("letter", "press"))?.visibility).toBe("public");
    const stagedAsset = await service.stageAsset(PNG, {
      maxBytes: 4096,
      expectedSize: PNG.byteLength,
    });
    await service.createEntity({
      entity: createTestEntity("image", {
        id: "first",
        content: stagedAsset.ref,
        metadata: { format: "png" },
        visibility: "shared",
      }),
      stagedAsset,
    });
    expect((await put(carol, "image/hers.png", PNG)).status).toBe(201);
    expect((await stored("image", "hers"))?.visibility).toBe("shared");
    expect((await put(admin, "image/mine.png", PNG)).status).toBe(201);
    expect((await stored("image", "mine"))?.visibility).toBe("public");
    // An image that is public already stays so, whoever saves it again.
    expect((await put(carol, "image/mine.png", PNG)).status).toBe(204);
    expect((await stored("image", "mine"))?.visibility).toBe("public");
  });
});
