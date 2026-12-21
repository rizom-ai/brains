import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTestEntity } from "@brains/entity-service/test";
import type { BatchJobStatus } from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import {
  createMockProgressReporter,
  createSilentLogger,
} from "@brains/test-utils";
import { DirectoryDeleteJobHandler } from "../src/handlers/directoryDeleteJobHandler";
import { directorySyncContextOf } from "../src/lib/sync-context";
import { DirectorySyncService } from "../src/service";
import { directorySyncConfigSchema } from "../src/types";
import { directorySyncRuntime } from "./sync-runtime";

const paths: string[] = [];
afterEach(() => {
  for (const path of paths.splice(0))
    rmSync(path, { recursive: true, force: true });
});

/**
 * A brain runs a web process and a worker that share its databases: the
 * web process pulls and records a remote deletion, the worker runs the
 * delete job. Once that job is done the deletion is no longer pending in
 * either process.
 */
describe("a pending remote deletion across a brain's processes", () => {
  it("is cleared in the web process once the worker's delete job is done", async () => {
    const dataDir = mkdtempSync(join(tmpdir(), "pending-delete-processes-"));
    paths.push(dataDir);
    const syncPath = join(dataDir, "brain-data");
    const webShell = createMockShell({ dataDir, servesHttp: true });
    webShell.addEntities([createTestEntity("note", { id: "remote-deleted" })]);
    const workerShell = createMockShell({
      dataDir,
      entityService: webShell.getEntityService(),
    });
    // One brain: both processes read and write the same runtime state.
    workerShell.getRuntimeState = webShell.getRuntimeState;
    // And the same job queue, where the pull's batch is still running.
    webShell.jobs.getBatchStatus = async (
      batchId,
    ): Promise<BatchJobStatus> => ({
      batchId,
      totalOperations: 1,
      completedOperations: 0,
      failedOperations: 0,
      errors: [],
      status: "processing",
    });
    workerShell.jobs.getBatchStatus = webShell.jobs.getBatchStatus;
    const config = directorySyncConfigSchema.parse({
      autoSync: false,
      initialSync: false,
      syncPath,
    });
    const web = new DirectorySyncService(
      config,
      directorySyncContextOf(await directorySyncRuntime(webShell)),
    );
    const workerContext = directorySyncContextOf(
      await directorySyncRuntime(workerShell, { executionOnly: true }),
    );
    const worker = new DirectorySyncService(config, workerContext);
    await web.registerCommon();
    await worker.registerCommon();
    const webSync = web.getDirectorySync();
    const workerSync = worker.getDirectorySync();
    if (!webSync || !workerSync) throw new Error("Directory sync not created");

    await webSync.recordPendingPullDeletes(
      ["note/remote-deleted.md"],
      "pull-batch",
    );
    expect(await webSync.pendingDelete("note", "remote-deleted")).toBeDefined();

    await new DirectoryDeleteJobHandler(
      createSilentLogger("pending-delete-processes"),
      workerContext,
      workerSync,
    ).process(
      {
        entityType: "note",
        entityId: "remote-deleted",
        filePath: join(syncPath, "note", "remote-deleted.md"),
      },
      "delete-job",
      createMockProgressReporter(),
    );

    expect(
      await webSync.pendingDelete("note", "remote-deleted"),
    ).toBeUndefined();
  });
});
