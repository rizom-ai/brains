import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { EntityReadGrantAccess } from "@brains/contracts";
import { migrateConversations } from "@brains/conversation-service/migrate";
import {
  baseEntitySchema,
  type BaseEntity,
  type IEntityService,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createTestEntity,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import { migrateJobQueue } from "@brains/job-queue/migrate";
import { createMockAuthBackend } from "@brains/plugins/test";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { Shell } from "../src/shell";
import { createTestShellConfig } from "./helpers/test-config";

type Settled = Parameters<EntityReadGrantAccess["settleGroups"]>;

describe("whose a record is, in the process that serves the brain", () => {
  let directory: Awaited<ReturnType<typeof createTestDirectory>>;
  const shells: Shell[] = [];
  /** What the Board was given, as the accounts database holds it. */
  let given: Array<{
    grantId: string;
    entityType: string;
    entityId: string;
    sharingKey: string;
  }>;
  let settled: Settled[];

  beforeEach(async () => {
    directory = await createTestDirectory("record-groups");
    given = [];
    settled = [];
    const url = (name: string): { url: string } => ({
      url: `file:${directory.dir}/${name}.db`,
    });
    await Promise.all([
      migrateEntities(url("test")),
      migrateJobQueue(url("test-jobs")),
      migrateConversations(url("test-conv")),
      migrateRuntimeState(url("test-runtime-state")),
    ]);
  });
  afterEach(async () => {
    for (const shell of shells.splice(0).reverse()) await shell.shutdown();
    await directory.cleanup();
  });

  function prepare(processRole: "web" | "worker"): Shell {
    const shell = Shell.createFresh(
      createTestShellConfig(directory.dir),
      { logger: createSilentLogger("record-groups") },
      { processRole },
    );
    shells.push(shell);
    shell
      .getEntityRegistry()
      .registerEntityType(
        "note",
        baseEntitySchema,
        createTestEntityAdapter("note", { hasBody: true }),
      );
    const backend = createMockAuthBackend();
    shell.getAuthRegistry().bindBackend({
      ...backend,
      peopleGroups: {
        ...backend.peopleGroups,
        list: async () => [
          {
            id: "grp_board",
            name: "Board",
            memberPersonIds: [],
            hasRoom: false,
          },
        ],
      },
      entityReadGrants: {
        ...backend.entityReadGrants,
        forGroup: async () => given,
        settleGroups: async (...call): Promise<void> => {
          settled.push(call);
        },
      },
    });
    return shell;
  }
  async function note(
    service: Pick<IEntityService, "getEntityRaw">,
  ): Promise<BaseEntity> {
    const found = await service.getEntityRaw({
      entityType: "note",
      id: "minutes",
      visibilityScope: "restricted",
      source: true,
    });
    if (!found) throw new Error("Missing note");
    return found;
  }
  /** A note given to the Board before records named their groups. */
  async function givenNote(shell: Shell): Promise<string> {
    const service = shell.getEntityService();
    await service.createEntity({
      entity: createTestEntity("note", {
        id: "minutes",
        content: "Minutes",
        visibility: "restricted",
      }),
    });
    const target = await service.sharingTarget(await note(service), true);
    if (!target) throw new Error("No target");
    given = [{ ...target, grantId: "erg_1" }];
    settled = [];
    return target.sharingKey;
  }

  it("names earlier groups once, and settles each write's grants", async () => {
    const shell = prepare("web");
    const service = shell.getEntityService();
    const sharingKey = await givenNote(shell);
    await shell.initialize();
    expect((await note(service)).groups).toEqual(["Board"]);

    settled = [];
    await service.updateEntity({
      entity: { ...(await note(service)), content: "Amended" },
    });
    const address = { entityType: "note", entityId: "minutes" };
    expect(settled).toEqual([
      ["record-groups", { ...address, sharingKey }, ["Board"]],
    ]);

    // A grant whose record stopped naming its group ends: a later start
    // never writes the name back.
    await service.updateEntity({
      entity: { ...(await note(service)), groups: [] },
    });
    expect(settled.at(-1)).toEqual([
      "record-groups",
      { ...address, sharingKey: null },
      [],
    ]);
    await shells.pop()?.shutdown();
    const next = prepare("web");
    await next.initialize();
    expect((await note(next.getEntityService())).groups).toBeUndefined();
  });

  it("leaves grants to the serving process when the worker writes", async () => {
    const shell = prepare("worker");
    const service = shell.getEntityService();
    await givenNote(shell);
    await shell.initialize();
    await service.updateEntity({
      entity: { ...(await note(service)), groups: ["Board"] },
    });
    expect((await note(service)).groups).toEqual(["Board"]);
    expect(settled).toEqual([]);
  });
});
