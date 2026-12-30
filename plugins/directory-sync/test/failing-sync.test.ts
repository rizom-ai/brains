import { createMockShell, recordStudioWorkspaces } from "@brains/plugins/test";
import {
  createServicePluginContext,
  type BaseEntity,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import { createTestEntity } from "@brains/entity-service/test";
import { createSilentLogger } from "@brains/test-utils";
import { beforeEach, describe, expect, it } from "bun:test";
import { DirectorySyncOperationStatusService } from "../src/lib/directory-sync-operation-status";
import { DirectorySyncRuntime } from "../src/lib/directory-sync-runtime";
import type { DurableEntityExportIntent } from "../src/lib/durable-entity-export";
import { DurableEntityExportDispatcher } from "../src/lib/durable-entity-export-dispatcher";
import {
  DirectorySyncWorkspaceProvider,
  type DirectorySyncWorkspaceSnapshot,
} from "../src/lib/studio-workspace";
import {
  directorySyncConfigSchema,
  type GitSyncStatus,
  type IDirectorySync,
  type IGitSync,
} from "../src/types";
import { createMockDirectorySync, createMockGitSync } from "./fixtures";
import { syncContextOn } from "./sync-runtime";

const admin: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "operator-1",
  actor: { kind: "user", userId: "operator-1" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

const MINUTE = 60_000;
const START = Date.parse("2026-07-16T10:00:00.000Z");

/** A checkout that reached its repository before, and holds nothing new. */
const level: GitSyncStatus = {
  isRepo: true,
  connected: true,
  hasChanges: false,
  branch: "main",
  ahead: 0,
  behind: 0,
  files: [],
};

let now: number;
let status: DirectorySyncOperationStatusService;
let page: (options?: {
  git?: () => Promise<GitSyncStatus>;
  exists?: () => boolean;
}) => {
  snapshot: () => Promise<DirectorySyncWorkspaceSnapshot>;
  text: () => Promise<string>;
};

beforeEach(async () => {
  now = START;
  const shell = createMockShell();
  const context = await syncContextOn(
    shell,
    createServicePluginContext(shell, "directory-sync"),
  );
  const { registered } = recordStudioWorkspaces(shell, {
    host: () => "/studio/workspaces/sync",
  });
  status = new DirectorySyncOperationStatusService(
    context.runtimeState,
    context.jobs,
    context.logger,
    "/tmp/brain-data",
    { now: (): number => now },
  );
  await status.initialize();
  page = ({ git, exists = (): boolean => true } = {}): ReturnType<
    typeof page
  > => {
    const directorySync = createMockDirectorySync();
    const provider = new DirectorySyncWorkspaceProvider({
      context,
      config: directorySyncConfigSchema.parse({ initialSync: false }),
      operationStatus: status,
      getDirectorySync: (): IDirectorySync =>
        createMockDirectorySync({
          getStatus: async () => ({
            ...(await directorySync.getStatus()),
            exists: exists(),
          }),
        }),
      getGitSync: (): IGitSync | undefined =>
        git && createMockGitSync({ getStatus: git }),
    });
    return {
      snapshot: () => provider.getSnapshot(),
      text: async (): Promise<string> => {
        if (registered.length === 0) await provider.registerStudioWorkspace();
        const registration: StudioWorkspaceRegistration | undefined =
          registered.at(-1);
        if (!registration) throw new Error("Missing sync workspace");
        return JSON.stringify(await registration.dataProvider(admin));
      },
    };
  };
});

async function run(
  source: "periodic" | "manual" | "watcher",
  state: "pulling" | "scanning" | "importing",
): Promise<string> {
  const id = await status.startRun(source, state);
  if (!id) throw new Error("Expected a tracked run");
  return id;
}

const failPull = async (message = "Could not resolve host"): Promise<void> =>
  status.failRun(await run("periodic", "pulling"), message);

/** Export one saved note, over a checkout that has something to push or not. */
async function exportNote(pushed: boolean): Promise<void> {
  let pending: DurableEntityExportIntent[] = [
    {
      entityType: "note",
      entityId: "plan",
      operation: "upsert",
      revision: "1",
      markedAt: now,
    },
  ];
  const runtime = new DirectorySyncRuntime();
  const dispatcher = new DurableEntityExportDispatcher({
    runtime,
    directorySync: {
      pendingDelete: async (): Promise<undefined> => undefined,
      completePendingDelete: async (): Promise<void> => {},
      writeEntityFile: async (): Promise<void> => {},
      removeEntityFiles: async (): Promise<void> => {},
    },
    entityService: {
      listPendingEntityExports: async (): Promise<
        DurableEntityExportIntent[]
      > => pending,
      hasPendingEntityExports: async (): Promise<boolean> => pending.length > 0,
      getEntityRaw: async (): Promise<BaseEntity> =>
        createTestEntity("note", { id: "plan" }),
      acknowledgeEntityExports: async ({ intents }): Promise<number> => {
        pending = [];
        return intents.length;
      },
    },
    gitSync: createMockGitSync({
      commitAndPush: async () => ({
        pushed,
        checkpoint: {
          remoteFingerprint: "f".repeat(64),
          branch: "main",
          lastReconciledGitHead: "a".repeat(40),
        },
      }),
    }),
    saveCheckpoint: async (): Promise<void> => {},
    operationStatus: status,
    logger: createSilentLogger(),
    debounceMs: 100,
  });
  await dispatcher.settleBeforeCleanup();
  await runtime.close();
}

const gitFailures = async (): Promise<string[]> =>
  (await status.getSnapshot()).issues
    .filter(({ kind }) => kind === "git")
    .map(({ message }) => message);

describe("Content sync, after a sync that failed", () => {
  it("says so however often it is opened, with the time it began", async () => {
    const { snapshot, text } = page({ git: async () => level });
    await failPull();
    now = START + 2 * MINUTE;
    await failPull("The remote refused the token");

    await snapshot();
    expect((await snapshot()).health).toBe("attention");
    expect(await gitFailures()).toEqual([
      "The remote refused the token",
      "Could not resolve host",
    ]);
    const shown = await text();
    expect(shown).toContain('"label":"State","value":"Needs attention"');
    expect(shown).toContain(
      "The last sync with the repository failed, and none has worked since 2026-07-16 10:00 UTC.",
    );

    now = START + 4 * MINUTE;
    await status.completeRun(await run("periodic", "pulling"), "Checked");
    expect(await snapshot()).toMatchObject({ health: "healthy", issues: [] });
    expect(await text()).not.toContain("none has worked since");
  });

  it("says so on a brain without a repository", async () => {
    const { snapshot, text } = page();
    await status.failRun(
      await run("manual", "scanning"),
      "The folder could not be read",
      "source",
    );

    await snapshot();
    expect(await snapshot()).toMatchObject({
      health: "attention",
      issues: [{ kind: "source", message: "The folder could not be read" }],
    });
    expect(await text()).toContain(
      "The last sync of the content folder failed, and none has worked since 2026-07-16 10:00 UTC.",
    );

    await status.completeRun(await run("manual", "scanning"), "Scanned");
    expect((await snapshot()).health).toBe("healthy");
  });

  it("keeps apart what it sees itself, which goes when it is over", async () => {
    let readable = false;
    let exists = false;
    const { snapshot } = page({
      git: async () => {
        if (!readable)
          throw new Error("No index at https://operator:secret@example.com");
        return level;
      },
      exists: () => exists,
    });
    await failPull();

    const seen = await snapshot();
    expect(seen.issues.map(({ kind }) => kind).sort()).toEqual([
      "git",
      "git",
      "source",
    ]);
    expect(JSON.stringify(seen)).not.toContain("secret");
    // A read of the page is no sync, so it leaves nothing on record.
    expect(await gitFailures()).toEqual(["Could not resolve host"]);

    readable = true;
    exists = true;
    expect((await snapshot()).issues).toMatchObject([
      { kind: "git", message: "Could not resolve host" },
    ]);
  });
});

describe("a pull that failed", () => {
  it("stands while a watched change imports", async () => {
    await failPull();

    now = START + MINUTE;
    await status.completeRun(await run("watcher", "importing"), "1 imported");

    expect(await gitFailures()).toEqual(["Could not resolve host"]);
  });

  it("stands when a sync that pulled before it finishes", async () => {
    const importing = await run("manual", "pulling");
    await status.markScanning(importing);
    now = START + MINUTE;
    await status.recordFailedPull("Could not resolve host");

    now = START + 2 * MINUTE;
    await status.completeRun(importing, "Imported");

    expect(await gitFailures()).toEqual(["Could not resolve host"]);
  });

  it("is over once a pull works, though a file it brought does not import", async () => {
    await failPull();
    const id = await run("periodic", "pulling");
    await status.markScanning(id);
    await status.failRun(id, "1 file could not be imported", "import");

    expect(await gitFailures()).toEqual([]);
  });

  it("is over once an export is pushed, not when there was none to push", async () => {
    await failPull();

    await exportNote(false);
    expect(await gitFailures()).toEqual(["Could not resolve host"]);

    await exportNote(true);
    expect(await gitFailures()).toEqual([]);
  });

  it("is over on a brain that has no repository any more", async () => {
    await failPull();

    now = START + MINUTE;
    await status.completeRun(await run("manual", "scanning"), "Scanned");

    expect(await gitFailures()).toEqual([]);
  });
});

describe("the health check of a repository that cannot be pulled", () => {
  it("warns once pulls have failed for half an hour, and never degrades the brain for it", async () => {
    await failPull();
    // One failed pull, however long ago, may have been a moment.
    now = START + 29 * MINUTE;
    expect(await status.getOperationalHealth()).toMatchObject({
      status: "healthy",
    });
    await failPull("The remote refused the token");
    expect(await status.getOperationalHealth()).toMatchObject({
      status: "healthy",
    });

    now = START + 30 * MINUTE;
    await failPull();
    const warning = {
      status: "warning",
      message:
        "Directory Git pulls fail: none has worked since 2026-07-16 10:00 UTC",
    } as const;
    expect(await status.getOperationalHealth()).toMatchObject(warning);
    // The next pull under way is not one that works.
    now = START + 32 * MINUTE;
    const next = await run("periodic", "pulling");
    expect(await status.getOperationalHealth()).toMatchObject(warning);

    await status.markScanning(next);
    expect(await status.getOperationalHealth()).toMatchObject({
      status: "healthy",
    });
  });
});
