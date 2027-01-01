import { createTestEntity } from "@brains/entity-service/test";
import type { BaseEntity } from "@brains/plugins";
import { describe, expect, it, mock } from "bun:test";
import { EntityPlacementError } from "../src/lib/entity-placement-error";
import {
  drainDurableEntityExports,
  type DurableEntityExportDeps,
  type DurableEntityExportIntent,
} from "../src/lib/durable-entity-export";

const intent = {
  entityType: "note",
  entityId: "durable-note",
  operation: "upsert" as const,
  revision: "revision-1",
  markedAt: 10,
};

function createDeps(options?: { pushFails?: boolean }): {
  order: string[];
  deps: DurableEntityExportDeps<string>;
} {
  const order: string[] = [];
  const entity = createTestEntity("note", {
    id: intent.entityId,
    content: "Durable content",
  });
  const acknowledgeEntityExports = mock(async () => {
    order.push("ack");
    return 1;
  });

  const deps: DurableEntityExportDeps<string> = {
    listPendingEntityExports: async () => [intent],
    getEntity: async () => entity,
    writeEntity: async () => {
      order.push("write");
    },
    deleteEntityFile: async () => {
      order.push("delete");
    },
    pendingRemoteDelete: async () => undefined,
    completeRemoteDelete: async () => {},
    commitAndPush: async () => {
      order.push("push");
      if (options?.pushFails) throw new Error("push failed");
      return { pushed: true, checkpoint: "confirmed-checkpoint" };
    },
    saveCheckpoint: async (checkpoint: string) => {
      expect(checkpoint).toBe("confirmed-checkpoint");
      order.push("checkpoint");
    },
    acknowledgeEntityExports,
  };
  return { order, deps };
}

async function captureFailure(
  operation: () => Promise<unknown>,
): Promise<unknown> {
  try {
    await operation();
    return undefined;
  } catch (error) {
    return error;
  }
}

describe("durable entity export draining", () => {
  it.each(["upsert", "delete"] as const)(
    "acknowledges a refused %s without requesting an empty Git checkpoint",
    async (operation) => {
      const { deps, order } = createDeps();
      deps.listPendingEntityExports = async (): Promise<
        DurableEntityExportIntent[]
      > => [{ ...intent, entityId: "book:intro", operation }];
      deps.getEntity = async (): Promise<BaseEntity> =>
        createTestEntity("note", { id: "book:intro" });
      const refuse = async (): Promise<never> => {
        throw new EntityPlacementError("note", "book:intro", "book/intro.md", {
          entityType: "book",
          id: "intro",
        });
      };
      deps.writeEntity = refuse;
      deps.deleteEntityFile = refuse;
      expect(await drainDurableEntityExports(deps)).toEqual({
        processed: 1,
        acknowledged: 1,
        pushed: false,
        failures: [],
      });
      expect(order).toEqual(["ack"]);
    },
  );

  it.each(["upsert", "delete"] as const)(
    "pushes and acknowledges the rest when one %s fails, and hands the failure back",
    async (operation) => {
      const { deps, order } = createDeps();
      const stuck = { ...intent, entityId: "stuck", operation };
      const later = { ...intent, entityId: "later", revision: "revision-2" };
      const error = new Error("disk refused");
      deps.listPendingEntityExports = async (): Promise<
        DurableEntityExportIntent[]
      > => [stuck, later];
      deps.getEntity = async ({ id }): Promise<BaseEntity> =>
        createTestEntity("note", { id });
      deps.writeEntity = async ({ id }): Promise<void> => {
        if (id === "stuck") throw error;
        order.push(`write ${id}`);
      };
      deps.deleteEntityFile = async (): Promise<never> => {
        throw error;
      };

      expect(await drainDurableEntityExports(deps)).toEqual({
        processed: 1,
        acknowledged: 1,
        pushed: true,
        failures: [{ intent: stuck, error }],
      });
      expect(order).toEqual(["write later", "push", "checkpoint", "ack"]);
      expect(deps.acknowledgeEntityExports).toHaveBeenCalledWith({
        intents: [later],
      });
    },
  );

  // A declared type reads back its body alone; the file is the stored
  // document, frontmatter it does not write included.
  it("reads the entity it exports as stored", async () => {
    const { deps } = createDeps();
    const requests: unknown[] = [];
    const read = deps.getEntity;
    deps.getEntity = async (request): Promise<BaseEntity | null> => {
      requests.push(request);
      return read(request);
    };
    await drainDurableEntityExports(deps);
    expect(requests).toEqual([expect.objectContaining({ source: true })]);
  });

  it("acknowledges an entity mutation only after its file is pushed", async () => {
    const { deps, order } = createDeps();

    const result = await drainDurableEntityExports(deps);

    expect(result).toEqual({
      processed: 1,
      acknowledged: 1,
      pushed: true,
      failures: [],
    });
    expect(order).toEqual(["write", "push", "checkpoint", "ack"]);
  });

  it("identifies an upsert intent whose durable entity is missing", async () => {
    const { deps, order } = createDeps();
    deps.getEntity = async (): Promise<null> => null;

    const { failures } = await drainDurableEntityExports(deps);

    expect(failures).toEqual([
      {
        intent,
        error: expect.objectContaining({
          message: expect.stringContaining("note:durable-note"),
        }),
      },
    ]);
    expect(order).not.toContain("ack");
  });

  it("leaves an upsert to the next pass when a delete supersedes it mid-pass", async () => {
    const { deps, order } = createDeps();
    const other = { ...intent, entityId: "other-note", revision: "revision-2" };
    const superseding = {
      ...intent,
      operation: "delete" as const,
      revision: "revision-3",
    };
    const listings = [
      [intent, other],
      [superseding, other],
    ];
    deps.listPendingEntityExports = async (): Promise<
      DurableEntityExportIntent[]
    > => listings.shift() ?? [];
    deps.getEntity = async ({ id }): Promise<BaseEntity | null> =>
      id === intent.entityId ? null : createTestEntity("note", { id });

    const result = await drainDurableEntityExports(deps);

    expect(result).toEqual({
      processed: 1,
      acknowledged: 1,
      pushed: true,
      failures: [],
    });
    expect(deps.acknowledgeEntityExports).toHaveBeenCalledWith({
      intents: [other],
    });
    expect(order).toEqual(["write", "push", "checkpoint", "ack"]);
  });

  it("acknowledges the rest before reporting an upsert whose entity stays missing", async () => {
    const { deps, order } = createDeps();
    const other = { ...intent, entityId: "other-note", revision: "revision-2" };
    deps.listPendingEntityExports = async (): Promise<
      DurableEntityExportIntent[]
    > => [intent, other];
    deps.getEntity = async ({ id }): Promise<BaseEntity | null> =>
      id === intent.entityId ? null : createTestEntity("note", { id });

    const { failures } = await drainDurableEntityExports(deps);

    expect(failures).toEqual([
      {
        intent,
        error: expect.objectContaining({
          message: expect.stringContaining("note:durable-note"),
        }),
      },
    ]);
    expect(deps.acknowledgeEntityExports).toHaveBeenCalledWith({
      intents: [other],
    });
    expect(order).toEqual(["write", "push", "checkpoint", "ack"]);
  });

  it("retains the durable intent when Git cannot confirm a checkpoint", async () => {
    const { deps, order } = createDeps();
    deps.commitAndPush = async (): Promise<{
      pushed: boolean;
      checkpoint: string | null;
    }> => {
      order.push("push");
      return { pushed: false, checkpoint: null };
    };

    const failure = await captureFailure(() => drainDurableEntityExports(deps));

    expect(failure).toEqual(
      expect.objectContaining({
        message: expect.stringContaining(
          "did not return a confirmed checkpoint",
        ),
      }),
    );
    expect(order).toEqual(["write", "push"]);
  });

  it("retains the durable intent when Git push fails", async () => {
    const { deps, order } = createDeps({ pushFails: true });

    const failure = await captureFailure(() => drainDurableEntityExports(deps));

    expect(failure).toEqual(
      expect.objectContaining({ message: "push failed" }),
    );
    expect(order).toEqual(["write", "push"]);
  });
});

describe("durable entity export draining while a remote deletion is pending", () => {
  const recordedAt = Date.parse("2026-12-01T12:00:00.000Z");
  const remoteDelete = {
    entityType: intent.entityType,
    entityId: intent.entityId,
    filePath: "/sync/note/durable-note.md",
    batchId: "pull-batch",
    recordedAt,
  };

  function pendingDeps(entity: BaseEntity | null): {
    order: string[];
    completed: unknown[];
    deps: DurableEntityExportDeps<string>;
  } {
    const { deps, order } = createDeps();
    const completed: unknown[] = [];
    deps.getEntity = async (): Promise<BaseEntity | null> => entity;
    deps.pendingRemoteDelete = async (): Promise<typeof remoteDelete> =>
      remoteDelete;
    deps.completeRemoteDelete = async (target): Promise<void> => {
      completed.push(target);
    };
    return { order, completed, deps };
  }

  it("holds back the entity the remote deleted until its delete job runs", async () => {
    const { deps, order, completed } = pendingDeps(
      createTestEntity("note", {
        id: intent.entityId,
        created: new Date(recordedAt - 60_000).toISOString(),
      }),
    );

    await drainDurableEntityExports(deps);

    expect(order).toEqual(["ack"]);
    expect(completed).toEqual([]);
  });

  it("exports an entity created again after the remote deletion", async () => {
    const { deps, order, completed } = pendingDeps(
      createTestEntity("note", {
        id: intent.entityId,
        created: new Date(recordedAt + 60_000).toISOString(),
      }),
    );

    await drainDurableEntityExports(deps);

    expect(order).toEqual(["write", "push", "checkpoint", "ack"]);
    expect(completed).toEqual([remoteDelete]);
  });

  it("takes the entity's delete as the end of its remote deletion", async () => {
    const { deps, order, completed } = pendingDeps(null);
    deps.listPendingEntityExports = async (): Promise<
      DurableEntityExportIntent[]
    > => [{ ...intent, operation: "delete" }];

    await drainDurableEntityExports(deps);

    expect(order).toEqual(["ack"]);
    expect(completed).toEqual([remoteDelete]);
  });
});
