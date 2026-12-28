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
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createRefusingEmbeddingService,
  createTestEntity,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import { createMockShell } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { studioRuntime } from "./studio-plugins";

describe("a group's records in its members' reads, with real auth and entities", () => {
  let dir: string;
  let service: EntityService;
  let backend: ReturnType<typeof authServicePlugin>;
  let auth: ReturnType<typeof authServiceOf>;
  let sharing: ReturnType<
    Awaited<ReturnType<typeof studioRuntime>>["entitySharing"]
  >;
  let adminId: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "studio-kept-targets-"));
    const logger = createSilentLogger();
    const registry = EntityRegistry.createFresh(logger);
    for (const type of ["note", "post"])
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
    const shell = createMockShell({ entityService: service });
    spyOn(shell, "getEntityRegistry").mockReturnValue(registry);
    backend = authServicePlugin({ storageDir: join(dir, "auth") });
    await backend.register(shell);
    auth = authServiceOf(shell.getAuthRegistry());
    adminId = (await auth.createAuthSession()).subject;
    sharing = (await studioRuntime(shell)).entitySharing();
  });
  afterEach(async () => {
    await backend.shutdown?.();
    service.close();
    await rm(dir, { recursive: true, force: true });
  });

  async function principal(userId: string): Promise<AuthPrincipal> {
    const found = (await auth.listUsers()).find((one) => one.userId === userId);
    if (!found) throw new Error("Missing account");
    return found;
  }
  async function account(
    displayName: string,
    role: "trusted" | "public" = "trusted",
  ): Promise<AuthPrincipal> {
    const { userId } = await auth.createUser({
      displayName,
      role,
      status: "active",
    });
    return principal(userId);
  }
  async function group(
    name: string,
    members: AuthPrincipal[],
  ): Promise<string> {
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
  }
  async function keep(
    entityType: string,
    id: string,
    groupIds: string[],
  ): Promise<void> {
    await service.createEntity({
      entity: createTestEntity(entityType, {
        id,
        content: `About ${id}`,
        visibility: "restricted",
      }),
    });
    const admin = await principal(adminId);
    for (const groupId of groupIds)
      await sharing.keep(admin, { entityType, id }, groupId);
  }
  /** What someone lists at the Trusted scope with their own targets. */
  async function lists(reader: AuthPrincipal): Promise<string[]> {
    const keptTargets = await sharing.keptTargets(reader, "note");
    const rows = await service.listEntities({
      entityType: "note",
      options: { filter: { visibilityScope: "shared", keptTargets } },
    });
    return rows.map(({ id }) => id).sort();
  }

  it("reach its current members and nobody else", async () => {
    const alice = await account("Alice");
    const bob = await account("Bob");
    const carol = await account("Carol");
    const guest = await account("Guest", "public");
    const board = await group("Board", [alice, bob, guest]);
    const staff = await group("Staff", [alice]);
    await keep("note", "minutes", [board, staff]);
    await keep("note", "payroll", [staff]);
    await keep("note", "unkept", []);
    await keep("post", "plan", [board]);

    // One entry for the record both groups hold.
    expect(await sharing.keptTargets(alice)).toHaveLength(3);
    expect(await lists(alice)).toEqual(["minutes", "payroll"]);
    expect(await lists(bob)).toEqual(["minutes"]);
    expect(
      (await sharing.keptTargets(bob)).map(({ entityId }) => entityId).sort(),
    ).toEqual(["minutes", "plan"]);
    expect(await sharing.keptTargets(carol)).toEqual([]);
    expect(await lists(carol)).toEqual([]);
    // A guest, whose account is Public, is a member like the others.
    expect(
      (await sharing.keptTargets(guest)).map(({ entityId }) => entityId).sort(),
    ).toEqual(["minutes", "plan"]);
    // An Admin reads by role.
    expect(await sharing.keptTargets(await principal(adminId))).toEqual([]);

    for (const leaving of [bob, guest]) {
      await auth.peopleGroups.apply(adminId, {
        action: "remove-member",
        groupId: board,
        personId: leaving.personId,
      });
      expect(await sharing.keptTargets(leaving)).toEqual([]);
      expect(await lists(leaving)).toEqual([]);
    }
  });
});
