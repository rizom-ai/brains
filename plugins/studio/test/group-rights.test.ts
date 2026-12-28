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
import { createMockShell } from "@brains/plugins/test";
import { PermissionService } from "@brains/templates";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import type { StudioRequestAccess } from "../src/editor-contracts";
import { handleCreateEntity } from "../src/editor-entity-create";
import { handleGetEntities } from "../src/editor-entity-read";
import { handleUpdateEntity } from "../src/editor-entity-update";
import {
  studioContextOn,
  studioPlugin,
  type StudioPlugin,
} from "./studio-plugins";

const field = z.object({
  name: z.string(),
  description: z.string().optional(),
  default: z.unknown().optional(),
  options: z.array(z.string()).optional(),
  optionLabels: z.record(z.string(), z.string()).optional(),
});
const schemaReply = z.object({ fields: z.array(field) });
const created = z.object({ entityId: z.string() });
const refused = z.object({ error: z.string() });
const opened = z.object({
  entity: z.object({
    frontmatter: z.record(z.string(), z.unknown()),
    body: z.string(),
    contentHash: z.string(),
    audience: z.string().optional(),
    accessFields: z.array(field).optional(),
  }),
});
const typeList = z.object({
  types: z.array(
    z.looseObject({
      entityType: z.string(),
      capabilities: z.record(z.string(), z.boolean()),
    }),
  ),
});

const byAdmins = {
  create: "admin",
  update: "admin",
  delete: "admin",
  extract: "admin",
  publish: "admin",
} as const;

/**
 * Alice and Bob are in Team, Pia is in Press, Carol is in no group. A note
 * is an Admin's, and Team's and Press's by their groups; a letter is every
 * Trusted person's to write and an Admin's or Press's to publish.
 */
describe("what a group may do in Studio", () => {
  let dir: string;
  let service: EntityService;
  let shell: ReturnType<typeof createMockShell>;
  let studio: StudioPlugin;
  let backend: ReturnType<typeof authServicePlugin>;
  let auth: ReturnType<typeof authServiceOf>;
  let admin: string;
  let adminId: string;
  let alice: string;
  let alicePerson: string;
  let bob: string;
  let pia: string;
  let carol: string;
  let guest: string;
  let teamId: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "studio-group-rights-"));
    const logger = createSilentLogger();
    const registry = EntityRegistry.createFresh(logger);
    for (const type of ["note", "letter", "ledger"])
      registry.registerEntityType(
        type,
        baseEntitySchema,
        createTestEntityAdapter(type, { hasBody: true }),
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
    shell = createMockShell({
      domain: "brain.test",
      dataDir: dir,
      entityService: service,
    });
    spyOn(shell, "getEntityRegistry").mockReturnValue(registry);
    const permissions = new PermissionService({
      entityActions: {
        note: byAdmins,
        letter: { ...byAdmins, create: "trusted", update: "trusted" },
        ledger: { ...byAdmins, create: "never", publish: "never" },
        document: { ...byAdmins, create: "trusted" },
      },
      groupActions: {
        Team: { note: ["create", "update"], "*": ["create", "update"] },
        Press: {
          note: ["create", "update", "publish"],
          letter: ["update", "publish"],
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
    const group = async (
      name: string,
      personIds: string[],
    ): Promise<string> => {
      const { id } = await auth.peopleGroups.apply(adminId, {
        action: "create",
        name,
      });
      for (const personId of personIds)
        await auth.peopleGroups.apply(adminId, {
          action: "add-member",
          groupId: id,
          personId,
        });
      return id;
    };
    const first = await user("Alice");
    const second = await user("Bob");
    const third = await user("Pia");
    const visitor = await user("Guest", "public");
    alice = first.cookie;
    alicePerson = first.personId;
    bob = second.cookie;
    pia = third.cookie;
    carol = (await user("Carol")).cookie;
    guest = visitor.cookie;
    teamId = await group("Team", [
      first.personId,
      second.personId,
      visitor.personId,
    ]);
    await group("Press", [third.personId]);
    studio = studioPlugin();
    await studio.register(shell);
    await studio.finalizeRegistration();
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
  async function stored(entityType: string, id: string): Promise<BaseEntity> {
    const found = await service.getEntityRaw({
      entityType,
      id,
      visibilityScope: "restricted",
      source: true,
    });
    if (!found) throw new Error(`Missing ${id}`);
    return found;
  }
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
      }),
    });
  }
  const write = (
    cookie: string,
    entityType: string,
    frontmatter: Record<string, unknown> = {},
  ): Promise<Response> =>
    api("POST", "entities", cookie, {
      entityType,
      frontmatter,
      body: "Something new",
    });
  async function written(response: Response): Promise<string> {
    expect(response.status).toBe(201);
    return created.parse(await response.json()).entityId;
  }
  async function open(
    cookie: string,
    entityType: string,
    id: string,
  ): Promise<z.output<typeof opened>["entity"]> {
    const response = await api(
      "GET",
      `entities?type=${entityType}&id=${id}`,
      cookie,
    );
    expect(response.status).toBe(200);
    return opened.parse(await response.json()).entity;
  }
  /** Open an entry and save it, as the editor does. */
  async function save(
    cookie: string,
    entityType: string,
    id: string,
    frontmatter: Record<string, unknown>,
    body = "Amended",
  ): Promise<Response> {
    const entry = await open(cookie, entityType, id);
    return api("PUT", "entities", cookie, {
      entityType,
      id,
      frontmatter,
      body,
      baseContentHash: entry.contentHash,
      ...(entry.audience && { audience: entry.audience }),
    });
  }
  const visibilityOf = async (
    cookie: string,
    entityType: string,
  ): Promise<z.output<typeof field> | undefined> =>
    schemaReply
      .parse(
        await (await api("GET", `schema?type=${entityType}`, cookie)).json(),
      )
      .fields.find(({ name }) => name === "visibility");
  const capabilities = async (
    cookie: string,
    entityType: string,
  ): Promise<Record<string, boolean> | undefined> =>
    typeList
      .parse(await (await api("GET", "types", cookie)).json())
      .types.find((type) => type.entityType === entityType)?.capabilities;

  describe("the rights table", () => {
    it("lets a member write and edit what their role alone may not", async () => {
      const id = await written(
        await write(alice, "note", { visibility: "shared" }),
      );
      expect(
        (await save(bob, "note", id, { visibility: "shared" })).status,
      ).toBe(200);
      expect((await stored("note", id)).content).toContain("Amended");
      expect(await capabilities(alice, "note")).toMatchObject({
        canCreate: true,
        canUpdate: true,
        canDelete: false,
        canPublish: false,
      });
      expect(await capabilities(pia, "note")).toMatchObject({
        canPublish: true,
      });
    });

    it("refuses anyone else as before, and a Public account at the door", async () => {
      await add("note", "open", "shared");
      const create = await write(carol, "note", { visibility: "shared" });
      expect(create.status).toBe(403);
      expect(refused.parse(await create.json()).error).toBe(
        "Creating `note` requires Admin permission; your current permission is Trusted.",
      );
      const update = await save(carol, "note", "open", {
        visibility: "shared",
      });
      expect(update.status).toBe(403);
      expect(refused.parse(await update.json()).error).toBe(
        "Updating `note` requires Admin permission; your current permission is Trusted.",
      );
      expect(await capabilities(carol, "note")).toMatchObject({
        canCreate: false,
        canUpdate: false,
      });
      expect((await write(guest, "note", {})).status).toBe(403);
      expect((await stored("note", "open")).content).not.toContain("Amended");
    });

    it("never opens what is set to never", async () => {
      expect(
        (await write(alice, "ledger", { visibility: "shared" })).status,
      ).toBe(403);
      expect(
        (await write(admin, "ledger", { visibility: "shared" })).status,
      ).toBe(403);
    });

    it("asks for no memberships while the brain grants no group anything", async () => {
      const list = spyOn(auth.peopleGroups, "list");
      const refusal = async (): Promise<unknown> => {
        list.mockClear();
        const response = await write(carol, "note", { visibility: "shared" });
        return [response.status, await response.json()];
      };
      const granting = await refusal();
      expect(list).toHaveBeenCalledTimes(1);
      spyOn(shell.getPermissionService(), "hasGroupActions").mockReturnValue(
        false,
      );
      expect(await refusal()).toEqual(granting);
      expect(list).not.toHaveBeenCalled();
    });

    it("ends with the membership, at the next request", async () => {
      await auth.peopleGroups.apply(adminId, {
        action: "remove-member",
        groupId: teamId,
        personId: alicePerson,
      });
      expect(
        (await write(alice, "note", { visibility: "shared" })).status,
      ).toBe(403);
    });
  });

  describe("making an entry public", () => {
    it("is refused without the right to publish it, saying who can", async () => {
      await add("letter", "open", "shared");
      for (const response of [
        await write(carol, "letter", { visibility: "public" }),
        await save(carol, "letter", "open", { visibility: "public" }),
        await write(alice, "note", { visibility: "public" }),
      ]) {
        expect(response.status).toBe(403);
        expect(refused.parse(await response.json()).error).toContain(
          "ask an Admin to set its visibility to public",
        );
      }
      expect((await stored("letter", "open")).visibility).toBe("shared");
      expect((await stored("letter", "open")).content).not.toContain("Amended");
      expect(
        (
          await api("POST", "destination", carol, {
            entityType: "letter",
            idPath: ["new"],
            frontmatter: { visibility: "public" },
          })
        ).status,
      ).toBe(403);
    });

    it("is a member's whose group may publish it, and an Admin's", async () => {
      await add("letter", "open", "shared");
      await add("letter", "other", "shared");
      expect(
        (await save(pia, "letter", "open", { visibility: "public" })).status,
      ).toBe(200);
      expect((await stored("letter", "open")).visibility).toBe("public");
      expect(
        (await save(admin, "letter", "other", { visibility: "public" })).status,
      ).toBe(200);
      const id = await written(
        await write(pia, "note", { visibility: "public" }),
      );
      expect((await stored("note", id)).visibility).toBe("public");
      await written(await write(admin, "letter", { visibility: "public" }));
    });

    it("is not what saving a public entry does", async () => {
      await add("letter", "news", "public");
      expect(
        (await save(carol, "letter", "news", { visibility: "public" })).status,
      ).toBe(200);
      expect(await stored("letter", "news")).toMatchObject({
        visibility: "public",
      });
      expect((await stored("letter", "news")).content).toContain("Amended");
    });

    it("is never the default for someone who may not publish", async () => {
      const mine = await written(await write(carol, "letter"));
      expect((await stored("letter", mine)).visibility).toBe("shared");
      const theirs = await written(await write(admin, "letter"));
      expect((await stored("letter", theirs)).visibility).toBe("public");
    });

    it("is asked of an uploaded file as of any new entry", async () => {
      const kept: unknown[] = [];
      shell.getEntityRegistry().registerUploadSaveHandler({
        entityType: "document",
        mediaTypes: ["application/pdf"],
        handler: async ({ visibility }) => {
          kept.push(visibility);
          return {
            success: true,
            data: { entityId: "file", status: "created" },
          };
        },
      });
      const upload = async (
        cookie: string,
        visibility?: string,
      ): Promise<number> => {
        const route = studio
          .getWebRoutes()
          .find((one) => one.path === "/studio/api/upload");
        if (!route) throw new Error("Missing upload");
        const form = new FormData();
        form.set(
          "file",
          new File(["%PDF"], "a.pdf", { type: "application/pdf" }),
        );
        if (visibility) form.set("visibility", visibility);
        return (
          await route.handler(
            new Request("https://brain.test/studio/api/upload", {
              method: "POST",
              headers: { Cookie: cookie, Origin: "https://brain.test" },
              body: form,
            }),
          )
        ).status;
      };
      expect(await upload(carol, "public")).toBe(403);
      expect(kept).toEqual([]);
      expect(await upload(carol)).toBe(201);
      expect(await upload(carol, "shared")).toBe(201);
      expect(await upload(admin)).toBe(201);
      expect(await upload(admin, "public")).toBe(201);
      // Unsaid is public, as it was, from who may publish a document.
      expect(kept).toEqual(["shared", "shared", undefined, "public"]);
    });

    it("is offered only to who may do it", async () => {
      expect(await visibilityOf(carol, "letter")).toMatchObject({
        default: "shared",
        options: ["shared"],
        description:
          "Only an Admin, or someone with the right to publish it, can make this public.",
      });
      const shell = async (cookie: string): Promise<string> => {
        const route = studio
          .getWebRoutes()
          .find(
            (one) => one.path === "/studio/workspaces" && one.method === "GET",
          );
        if (!route) throw new Error("Missing Studio");
        return (
          await route.handler(
            new Request(
              "https://brain.test/studio/workspaces/studio%3Aoverview",
              {
                headers: { Cookie: cookie },
              },
            ),
          )
        ).text();
      };
      // Home's composer and the documents page ask who reads a new entry.
      expect(await shell(carol)).toContain(
        'data-studio-no-public="note document"',
      );
      expect(await shell(pia)).toContain('data-studio-no-public="document"');
      expect(await shell(admin)).not.toContain("data-studio-no-public");
      const may = await visibilityOf(admin, "letter");
      expect(may).toMatchObject({
        default: "public",
        options: ["public", "shared", "restricted"],
      });
      expect(may?.description).toBeUndefined();
      // An entry that is public already keeps its level among the choices.
      await add("letter", "news", "public");
      expect((await open(carol, "letter", "news")).accessFields).toMatchObject([
        { name: "visibility", options: ["public", "shared"] },
      ]);
      expect(
        (await open(admin, "letter", "news")).accessFields,
      ).toBeUndefined();
      // Nobody publishes a ledger.
      expect((await visibilityOf(admin, "ledger"))?.options).toEqual([
        "shared",
        "restricted",
      ]);
    });
  });

  describe("moving a group's entry outward", () => {
    /** A note Alice writes for Team. */
    const minutes = async (): Promise<string> =>
      written(await write(alice, "note", { forGroup: "Team" }));

    it("a member moves it to everyone invited in, and the group goes on editing it", async () => {
      const id = await minutes();
      const entry = await open(bob, "note", id);
      expect(entry.accessFields).toMatchObject([
        {
          name: "visibility",
          options: ["restricted", "shared"],
          optionLabels: { restricted: "Only Team" },
        },
      ]);
      expect(
        (
          await save(bob, "note", id, {
            forGroup: "Team",
            visibility: "shared",
          })
        ).status,
      ).toBe(200);
      expect((await stored("note", id)).visibility).toBe("shared");

      expect((await open(carol, "note", id)).body).toContain("Amended");
      expect(
        (await api("GET", `entities?type=note&id=${id}`, guest)).status,
      ).not.toBe(200);
      expect(
        (await save(alice, "note", id, { visibility: "shared" }, "By Alice"))
          .status,
      ).toBe(200);
      expect((await stored("note", id)).content).toContain("By Alice");
      // The group keeps its grant.
      expect(await auth.entityReadGrants.forGroup(teamId)).toHaveLength(1);
      // Nobody moves it back but an Admin.
      expect(
        (await save(bob, "note", id, { visibility: "restricted" })).status,
      ).toBe(403);
    });

    it("clearing the group moves it too, with a level to move to", async () => {
      const id = await minutes();
      expect(
        (await save(bob, "note", id, { forGroup: "", visibility: "shared" }))
          .status,
      ).toBe(200);
      expect((await stored("note", id)).visibility).toBe("shared");
    });

    it("a member may not detach it, hand it to another group, or make it public", async () => {
      const id = await minutes();
      const before = await stored("note", id);
      for (const frontmatter of [
        { forGroup: "" },
        { forGroup: "", visibility: "restricted" },
        { forGroup: "Press" },
        { forGroup: "Press", visibility: "shared" },
        { forGroup: "Team", visibility: "public" },
        { forGroup: "", visibility: "public" },
      ]) {
        const response = await save(bob, "note", id, frontmatter);
        expect({ frontmatter, status: response.status }).toEqual({
          frontmatter,
          status: 403,
        });
      }
      expect(await stored("note", id)).toEqual(before);
    });

    it("a member whose group publishes makes it public", async () => {
      const id = await written(await write(pia, "note", { forGroup: "Press" }));
      expect((await open(pia, "note", id)).accessFields?.[0]?.options).toEqual([
        "restricted",
        "shared",
        "public",
      ]);
      expect(
        (await save(pia, "note", id, { visibility: "public" })).status,
      ).toBe(200);
      expect((await stored("note", id)).visibility).toBe("public");
    });

    it("needs the right to update the type, and nobody outside the group touches it", async () => {
      await add("letter", "kept", "restricted");
      const record = await stored("letter", "kept");
      const target = await service.sharingTarget(record, true);
      if (!target) throw new Error("No target");
      await auth.entityReadGrants.keepForGroup(adminId, teamId, target);
      const id = await minutes();
      for (const [type, entry] of [
        ["note", id],
        ["letter", "kept"],
      ] as const) {
        const { contentHash } = await stored(type, entry);
        for (const cookie of [carol, pia])
          expect(
            (
              await api("PUT", "entities", cookie, {
                entityType: type,
                id: entry,
                frontmatter: { visibility: "shared" },
                body: "Not mine",
                baseContentHash: contentHash,
              })
            ).status,
          ).toBe(404);
      }
      // Without the right to update, membership alone moves nothing.
      await add("ledger", "kept", "restricted");
      const ledger = await service.sharingTarget(
        await stored("ledger", "kept"),
        true,
      );
      if (!ledger) throw new Error("No target");
      const press = (await auth.peopleGroups.list()).find(
        ({ name }) => name === "Press",
      );
      await auth.entityReadGrants.keepForGroup(
        adminId,
        press?.id ?? "",
        ledger,
      );
      expect(
        (await save(pia, "ledger", "kept", { visibility: "shared" })).status,
      ).toBe(403);
      expect((await stored("ledger", "kept")).visibility).toBe("restricted");
    });
  });

  /**
   * What a save by a guest, whose account is Public, is answered once past
   * the check that keeps the editor for Trusted accounts.
   */
  describe("for a guest, beneath the editor closed to a Public account", () => {
    let circleId: string;
    beforeEach(async () => {
      // Its members may do nothing their role does not allow.
      circleId = (
        await auth.peopleGroups.apply(adminId, {
          action: "create",
          name: "Circle",
        })
      ).id;
      const reader = await auth.createUser({
        displayName: "Reader",
        role: "public",
        status: "active",
      });
      const press = (await auth.peopleGroups.list()).find(
        ({ name }) => name === "Press",
      );
      const editor = await auth.createUser({
        displayName: "Editor",
        role: "public",
        status: "active",
      });
      for (const [groupId, personId] of [
        [circleId, reader.personId],
        [press?.id ?? "", editor.personId],
      ] as const)
        await auth.peopleGroups.apply(adminId, {
          action: "add-member",
          groupId,
          personId,
        });
    });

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
    const request = (path: string, body?: unknown): Request =>
      new Request(`https://brain.test/studio/api/${path}`, {
        ...(body !== undefined && {
          method: "POST",
          body: JSON.stringify(body),
        }),
      });
    const createAs = async (
      name: string,
      frontmatter: Record<string, unknown>,
    ): Promise<Response> =>
      handleCreateEntity(
        await studioContextOn(shell),
        request("entities", {
          entityType: "note",
          frontmatter,
          body: "Something new",
        }),
        await as(name),
        undefined,
        new StudioWorkspaceRegistry(),
      );
    const saveAs = async (
      name: string,
      entityType: string,
      id: string,
      frontmatter: Record<string, unknown>,
    ): Promise<{ status: number; error?: string }> => {
      const read = await handleGetEntities(
        await studioContextOn(shell),
        request(`entities?type=${entityType}&id=${id}`),
        await as(name),
      );
      const audience = read.ok
        ? opened.parse(await read.json()).entity.audience
        : undefined;
      const response = await handleUpdateEntity(
        await studioContextOn(shell),
        request("entities", {
          entityType,
          id,
          frontmatter,
          body: "By a guest",
          ...(audience && { audience }),
          baseContentHash: (await stored(entityType, id)).contentHash,
        }),
        await as(name),
        undefined,
      );
      return z
        .object({ error: z.string().optional() })
        .transform(({ error }) => ({
          status: response.status,
          ...(error !== undefined && { error }),
        }))
        .parse(await response.json());
    };
    const openAs = async (
      name: string,
      id: string,
    ): Promise<z.output<typeof opened>["entity"]> => {
      const response = await handleGetEntities(
        await studioContextOn(shell),
        request(`entities?type=note&id=${id}`),
        await as(name),
      );
      expect(response.status).toBe(200);
      return opened.parse(await response.json()).entity;
    };
    async function keep(
      entityType: string,
      id: string,
      groupId: string,
    ): Promise<void> {
      await add(entityType, id, "restricted");
      await (
        await studioContextOn(shell)
      )
        .entitySharing()
        .keep(
          (await auth.listUsers()).find(({ userId }) => userId === adminId) ??
            (await as("Guest")).principal,
          { entityType, id },
          groupId,
        );
    }

    it("reads and changes nothing without a right of the group's", async () => {
      await keep("note", "minutes", circleId);
      const before = await stored("note", "minutes");
      const entry = await openAs("Reader", "minutes");
      expect(entry.body).toContain("Text of minutes");
      expect(entry.accessFields).toBeUndefined();
      expect(await saveAs("Reader", "note", "minutes", {})).toEqual({
        status: 403,
        error:
          "Updating `note` requires Admin permission; your current permission is Public.",
      });
      expect((await createAs("Reader", { forGroup: "Circle" })).status).toBe(
        403,
      );
      expect(await stored("note", "minutes")).toEqual(before);
    });

    it("writes for the group, and edits its records, where the group may", async () => {
      const id = await written(await createAs("Guest", { forGroup: "Team" }));
      expect(await stored("note", id)).toMatchObject({
        visibility: "restricted",
        groups: ["Team"],
      });
      expect((await open(alice, "note", id)).body).toContain("Something new");
      expect(await saveAs("Guest", "note", id, {})).toEqual({ status: 200 });
      expect(await stored("note", id)).toMatchObject({
        content: expect.stringContaining("By a guest"),
        visibility: "restricted",
        groups: ["Team"],
      });
      // Not for a group they are not in, nor what is not their group's.
      expect((await createAs("Guest", { forGroup: "Press" })).status).toBe(400);
      await add("note", "handbook", "shared");
      expect((await saveAs("Guest", "note", "handbook", {})).status).toBe(404);
    });

    it("moves nothing out to everyone invited in, and is told why", async () => {
      await keep("note", "minutes", teamId);
      const before = await stored("note", "minutes");
      expect((await openAs("Guest", "minutes")).accessFields).toMatchObject([
        { name: "visibility", options: ["restricted"] },
      ]);
      for (const frontmatter of [
        { visibility: "shared" },
        { forGroup: "Team", visibility: "shared" },
        { forGroup: "", visibility: "shared" },
      ])
        expect(await saveAs("Guest", "note", "minutes", frontmatter)).toEqual({
          status: 403,
          error:
            "This is kept for Team. Your account does not read what is shared with everyone invited in, so it cannot move this there: ask an Admin.",
        });
      expect(
        await saveAs("Guest", "note", "minutes", { forGroup: "" }),
      ).toEqual({
        status: 403,
        error:
          "This is kept for Team. Only an Admin gives it to another group or takes it from this one.",
      });
      expect(await stored("note", "minutes")).toEqual(before);
      // A new entry of theirs goes there no more than an old one.
      expect((await createAs("Guest", { visibility: "shared" })).status).toBe(
        403,
      );
    });

    it("makes public only what their group may publish", async () => {
      await keep("note", "minutes", teamId);
      expect(
        await saveAs("Guest", "note", "minutes", { visibility: "public" }),
      ).toMatchObject({
        status: 403,
        error: expect.stringContaining(
          "ask an Admin to set its visibility to public",
        ),
      });
      expect((await createAs("Guest", {})).status).toBe(403);
      expect((await stored("note", "minutes")).visibility).toBe("restricted");

      const press = (await auth.peopleGroups.list()).find(
        ({ name }) => name === "Press",
      );
      await keep("note", "release", press?.id ?? "");
      expect(
        (await openAs("Editor", "release")).accessFields?.[0]?.options,
      ).toEqual(["restricted", "public"]);
      expect(
        await saveAs("Editor", "note", "release", { visibility: "public" }),
      ).toEqual({ status: 200 });
      expect((await stored("note", "release")).visibility).toBe("public");
    });

    it("never does what is set to never, and stops when they leave", async () => {
      const ledger = await handleCreateEntity(
        await studioContextOn(shell),
        request("entities", {
          entityType: "ledger",
          frontmatter: { forGroup: "Team" },
          body: "Something new",
        }),
        await as("Guest"),
        undefined,
        new StudioWorkspaceRegistry(),
      );
      expect(ledger.status).toBe(403);

      await keep("note", "minutes", teamId);
      expect((await saveAs("Guest", "note", "minutes", {})).status).toBe(200);
      const { personId } = (await as("Guest")).principal;
      await auth.peopleGroups.apply(adminId, {
        action: "remove-member",
        groupId: teamId,
        personId,
      });
      expect((await saveAs("Guest", "note", "minutes", {})).status).toBe(404);
      expect((await createAs("Guest", { forGroup: "Team" })).status).toBe(403);
    });
  });
});
