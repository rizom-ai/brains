import { describe, expect, it, mock } from "bun:test";
import {
  createMockServicePluginContext,
  createMockShell,
} from "@brains/plugins/test";
import {
  peerContentRead,
  trackPeerContent,
  type OperatorCaller,
  type ServicePluginContext,
} from "@brains/plugins";
import { DirectorySyncOperationStatusService } from "../src/lib/directory-sync-operation-status";
import {
  readHistory,
  readStatus,
  runSync,
  type SyncOperationsDeps,
} from "../src/lib/sync-operations";
import type { BatchResult } from "../src/lib/batch-operations";
import { GIT_NOT_CONNECTED_YET } from "../src/lib/git-connect-refusal";
import type { GitLogEntry } from "../src/types";
import { createMockDirectorySync, createMockGitSync } from "./fixtures";

const admin: OperatorCaller = {
  actor: { id: "u-ada", displayName: "Ada" },
  ref: { kind: "user", userId: "u-ada" },
  permission: "admin",
  isAnchor: false,
};

const inMatrix: OperatorCaller = {
  ...admin,
  conversation: {
    conversationId: "matrix:!room",
    interfaceType: "matrix",
    channelId: "!room",
    readers: { kind: "asker" },
  },
};

const batch: BatchResult = {
  batchId: "batch-123",
  operationCount: 5,
  exportOperationsCount: 0,
  importOperationsCount: 5,
  totalFiles: 10,
};

function depsWith(
  overrides: Partial<SyncOperationsDeps> & {
    context?: ServicePluginContext;
  } = {},
): SyncOperationsDeps & { queueSyncBatch: ReturnType<typeof mock> } {
  const queueSyncBatch = mock(async (): Promise<BatchResult | null> => batch);
  return {
    directorySync: createMockDirectorySync({ queueSyncBatch }),
    context: createMockServicePluginContext(),
    pluginId: "directory-sync",
    queueSyncBatch,
    ...overrides,
  };
}

describe("the sync action", () => {
  it("queues a scan of the directory, naming the conversation it was asked in", async () => {
    const deps = depsWith();

    const result = await runSync(deps, inMatrix, {}, "agent");

    expect(result).toEqual({
      accepted: true,
      status: "queued",
      batchId: "batch-123",
    });
    expect(deps.queueSyncBatch).toHaveBeenCalledWith(
      expect.anything(),
      "matrix:!room",
      expect.objectContaining({
        interfaceType: "matrix",
        channelId: "!room",
        readers: { kind: "asker" },
      }),
    );
  });

  it("names the package outside a conversation, and the admin from Studio", async () => {
    const deps = depsWith();

    await runSync(deps, admin, {}, "agent");
    await runSync(deps, admin, {}, "studio");

    expect(deps.queueSyncBatch.mock.calls.map((call) => call[1])).toEqual([
      "plugin:directory-sync",
      "studio:u-ada",
    ]);
  });

  it("says when there is nothing to sync", async () => {
    const deps = depsWith();
    deps.queueSyncBatch.mockResolvedValue(null);

    expect(await runSync(deps, admin, {}, "agent")).toEqual({
      accepted: false,
      status: "settled",
    });
  });

  it("with git, queues the pull and scan as one job, a full rescan when asked", async () => {
    const enqueue = mock(async () => "job-123");
    const context = createMockServicePluginContext();
    const deps = depsWith({
      context: { ...context, jobs: { ...context.jobs, enqueue } },
      gitSync: createMockGitSync(),
    });

    const result = await runSync(deps, admin, { full: true }, "agent");

    expect(result).toEqual({
      accepted: true,
      status: "queued",
      jobId: "job-123",
    });
    expect(enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "sync-request",
        data: expect.objectContaining({ full: true }),
      }),
    );
    expect(deps.queueSyncBatch).not.toHaveBeenCalled();
  });

  it("refuses a caller who is not signed in", async () => {
    expect(
      await runSync(depsWith(), null, {}, "agent").catch(
        (error: unknown) => error,
      ),
    ).toMatchObject({ code: "permission_denied" });
  });
});

describe("the status read", () => {
  it("says git is not configured when it is not", async () => {
    expect(await readStatus(depsWith())).toMatchObject({
      syncPath: expect.any(String),
      watching: expect.any(Boolean),
      git: { configured: false },
    });
  });

  it("reports the git branch and changes when it is", async () => {
    const deps = depsWith({
      gitSync: createMockGitSync({
        getStatus: async () => ({
          isRepo: true,
          connected: true,
          hasChanges: true,
          ahead: 1,
          behind: 0,
          branch: "main",
          lastCommit: "abc",
          remote: "origin",
          files: [],
        }),
      }),
    });

    expect(await readStatus(deps)).toMatchObject({
      git: { isRepo: true, branch: "main", hasChanges: true, ahead: 1 },
    });
  });

  it("says the repository is not connected yet while it has never been reached", async () => {
    const deps = depsWith({
      gitSync: createMockGitSync({
        getStatus: async () => ({
          isRepo: true,
          connected: false,
          hasChanges: false,
          ahead: 1,
          behind: 0,
          branch: "main",
          files: [],
        }),
      }),
    });

    expect(await readStatus(deps)).toMatchObject({
      git: {
        isRepo: true,
        connected: false,
        notConnected: GIT_NOT_CONNECTED_YET,
      },
    });
  });

  // A deployed brain whose startup import failed kept its production site on
  // the previous version's pages, and its status said nothing about the
  // failure: the status reports the last startup import and the open issues.
  it("reports the last startup import and the files it could not import", async () => {
    const context = createMockServicePluginContext();
    const operationStatus = new DirectorySyncOperationStatusService(
      createMockShell().getRuntimeState(),
      context.jobs,
      context.logger,
      "/data/brain",
    );
    const runId = await operationStatus.startRun("startup", "importing");
    if (!runId) throw new Error("Expected a tracked run");
    await operationStatus.failRun(
      runId,
      "Failed to import site-content/home/hero.md: unknown key",
      "import",
    );

    expect(
      await readStatus(depsWith({ context, operationStatus })),
    ).toMatchObject({
      lastStartupImport: {
        outcome: "failed",
        summary: "Failed to import site-content/home/hero.md: unknown key",
      },
      issues: [
        expect.objectContaining({
          kind: "import",
          message: "Failed to import site-content/home/hero.md: unknown key",
        }),
      ],
    });
  });
});

describe("the history read", () => {
  const log: GitLogEntry[] = [
    {
      sha: "abc123",
      date: "2026-03-28T14:30:00+00:00",
      message: "Update post",
    },
  ];

  it("lists an entry's commits, ten unless asked for more", async () => {
    const logMock = mock(async () => log);
    const deps = depsWith({ gitSync: createMockGitSync({ log: logMock }) });

    expect(
      await readHistory(deps, { entityType: "post", id: "hello" }),
    ).toEqual({ entityType: "post", id: "hello", commits: log });
    expect(logMock).toHaveBeenCalledWith("post/hello.md", 10);
  });

  it("looks for a note where notes are kept, at the content root", async () => {
    const logMock = mock(async () => log);
    const deps = depsWith({ gitSync: createMockGitSync({ log: logMock }) });

    await readHistory(deps, { entityType: "note", id: "hello" });
    await readHistory(deps, { entityType: "note", id: "projects:hello" });

    expect(logMock).toHaveBeenCalledWith("hello.md", 10);
    expect(logMock).toHaveBeenCalledWith("projects/hello.md", 10);
  });

  it("reads an entry as it was at a revision", async () => {
    const show = mock(async () => "# Old content");
    const deps = depsWith({ gitSync: createMockGitSync({ show }) });

    expect(
      await readHistory(deps, {
        entityType: "post",
        id: "hello",
        sha: "abc123",
      }),
    ).toEqual({
      entityType: "post",
      id: "hello",
      sha: "abc123",
      content: "# Old content",
    });
    expect(show).toHaveBeenCalledWith("abc123", "post/hello.md");
  });

  it("counts an earlier version as read when another brain's content is in it", async () => {
    const show = mock(
      async () =>
        "---\ntitle: Old\nfromBrains:\n  - third.example\n---\nTheirs\n",
    );
    const deps = depsWith({ gitSync: createMockGitSync({ show }) });
    const read = await trackPeerContent(async () => {
      await readHistory(deps, { entityType: "post", id: "old", sha: "abc" });
      return peerContentRead();
    });
    expect(read).toEqual(["third.example"]);
  });

  it("is refused without git", async () => {
    expect(
      await readHistory(depsWith(), { entityType: "post", id: "hello" }).catch(
        (error: unknown) => error,
      ),
    ).toMatchObject({ code: "not_found" });
  });
});
