import {
  createMockServicePluginContext,
  createMockShell,
} from "@brains/plugins/test";
import { afterEach, describe, expect, it, mock } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GitReconciliationService } from "../../src/lib/git-reconciliation";
import type { GitReconciliationDelta } from "../../src/types";
import { createMockDirectorySync, createMockGitSync } from "../fixtures";
import { createBrokerGitSync } from "./broker-git-sync";
import { runGit } from "./real-git";

const roots: string[] = [];

afterEach(() => {
  roots
    .splice(0)
    .forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/** An enclosing repository with history, as a checkout inside a project has. */
async function enclosingRepository(): Promise<string> {
  const root = mkdtempSync(join(tmpdir(), "no-history-checkout-"));
  roots.push(root);
  await runGit(["init", "--initial-branch=main"], root);
  writeFileSync(join(root, "project.md"), "# Project");
  await runGit(["add", "-A"], root);
  await runGit(
    [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "commit",
      "-m",
      "project",
    ],
    root,
  );
  return root;
}

async function deltaFor(
  dataDir: string,
  root: string,
): Promise<GitReconciliationDelta> {
  const remoteDir = join(root, "remote.git");
  mkdirSync(remoteDir);
  await runGit(["init", "--bare", "--initial-branch=main"], remoteDir);
  const gitSync = await createBrokerGitSync({
    logger: createMockServicePluginContext().logger,
    dataDir,
    gitUrl: remoteDir,
    authorName: "Test",
    authorEmail: "test@example.com",
  });
  return gitSync.getReconciliationDelta(undefined);
}

describe("a checkout without history of its own", () => {
  it("is not read as the repository that encloses it before its first clone", async () => {
    const root = await enclosingRepository();
    const dataDir = join(root, "brain-data");
    mkdirSync(dataDir);

    expect(await deltaFor(dataDir, root)).toEqual({ mode: "no-history" });
  });

  it("has no history before its first commit", async () => {
    const root = await enclosingRepository();
    const dataDir = join(root, "brain-data");
    mkdirSync(dataDir);
    await runGit(["init", "--initial-branch=main"], dataDir);

    expect(await deltaFor(dataDir, root)).toEqual({ mode: "no-history" });
  });

  it("leaves nothing to replay and records no checkpoint", async () => {
    const runtimeState = createMockShell().getRuntimeState();
    const context = { ...createMockServicePluginContext(), runtimeState };
    const service = new GitReconciliationService(runtimeState);
    const queueSyncBatch = mock(async () => null);

    const result = await service.replayAndQueue({
      gitSync: createMockGitSync({
        getReconciliationDelta: mock(
          async (): Promise<GitReconciliationDelta> => ({ mode: "no-history" }),
        ),
      }),
      directorySync: createMockDirectorySync({ queueSyncBatch }),
      context,
      source: "inherited-work-replay",
    });

    expect(result).toEqual({
      mode: "no-history",
      files: [],
      deletedFiles: [],
      batch: null,
      checkpointAdvanced: false,
    });
    expect(queueSyncBatch).not.toHaveBeenCalled();
    expect(await service.getCheckpoint()).toBeUndefined();
  });
});
