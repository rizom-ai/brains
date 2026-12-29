import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { caughtError, createSilentLogger } from "@brains/test-utils";
import type { IGitSync } from "../../src/types";
import { checkpointOf } from "../fixtures";
import { createBrokerGitSync } from "./broker-git-sync";
import { runGit } from "./real-git";

/**
 * Purging deleted files from history: what was deleted from a purged folder
 * leaves every commit, locally and on the remote, and nothing else does.
 */
describe("purging deleted files from history", () => {
  let testDir: string;
  let remoteDir: string;
  let dataDir: string;
  let gitSync: IGitSync;

  beforeEach(async () => {
    testDir = mkdtempSync(join(tmpdir(), "test-history-purge-"));
    remoteDir = join(testDir, "remote.git");
    dataDir = join(testDir, "brain-data");
    mkdirSync(remoteDir, { recursive: true });
    mkdirSync(join(dataDir, "talk"), { recursive: true });
    mkdirSync(join(dataDir, "note"), { recursive: true });
    await runGit(["init", "--bare", "--initial-branch=main"], remoteDir);
    gitSync = await createBrokerGitSync({
      logger: createSilentLogger(),
      dataDir,
      gitUrl: remoteDir,
      authorName: "Test",
      authorEmail: "test@example.com",
    });
    await gitSync.initialize();
  });

  afterEach(async () => {
    await gitSync.cleanup();
    rmSync(testDir, { recursive: true, force: true });
  });

  async function write(path: string, text: string): Promise<void> {
    writeFileSync(join(dataDir, path), text);
    await gitSync.commitAndPush();
  }

  async function remove(path: string): Promise<void> {
    unlinkSync(join(dataDir, path));
    await gitSync.commitAndPush();
  }

  /** Every commit's every file, in the repository at `dir`. */
  async function everyText(dir: string): Promise<string> {
    const commits = (await runGit(["rev-list", "--all"], dir))
      .trim()
      .split("\n")
      .filter(Boolean);
    const texts = await Promise.all(
      commits.map((commit) =>
        runGit(["grep", "-h", "-e", ".", commit], dir).catch(() => ""),
      ),
    );
    return texts.join("\n");
  }

  it("takes a deleted file of a purged folder out of every commit, here and on the remote", async () => {
    await write("talk/secret.md", "SECRET-TALK\n");
    await write("note/kept.md", "KEPT-NOTE\n");
    await write("note/old.md", "OLD-NOTE\n");
    const secretBlob = (
      await runGit(["rev-parse", "HEAD:talk/secret.md"], dataDir)
    ).trim();
    await remove("talk/secret.md");
    await remove("note/old.md");
    const treeBefore = (
      await runGit(["rev-parse", "HEAD^{tree}"], dataDir)
    ).trim();

    const result = await gitSync.purgeDeletedHistory({
      directories: ["talk/"],
      deletedBefore: Date.now() + 60_000,
    });

    expect(result.purged).toEqual(["talk/secret.md"]);
    expect(await everyText(dataDir)).not.toContain("SECRET-TALK");
    expect(await everyText(remoteDir)).not.toContain("SECRET-TALK");
    // Only the purged folder: another folder's deleted file keeps its history.
    expect(await everyText(remoteDir)).toContain("OLD-NOTE");
    // What the checkout holds now is what it held before.
    expect((await runGit(["rev-parse", "HEAD^{tree}"], dataDir)).trim()).toBe(
      treeBefore,
    );
    expect((await runGit(["rev-parse", "HEAD"], dataDir)).trim()).toBe(
      (await runGit(["rev-parse", "main"], remoteDir)).trim(),
    );
    // Not kept locally either, not even unreachable.
    expect(
      await runGit(["cat-file", "-e", secretBlob], dataDir).then(
        () => "kept",
        () => "gone",
      ),
    ).toBe("gone");
  });

  it("takes out a file with accents in its name, and keeps one that is there again", async () => {
    await write("talk/Café.md", "SECRET-TALK\n");
    await write("talk/Tōkyō.md", "FIRST-VERSION\n");
    await remove("talk/Café.md");
    await remove("talk/Tōkyō.md");
    await write("talk/Tōkyō.md", "SECOND-VERSION\n");

    const result = await gitSync.purgeDeletedHistory({
      directories: ["talk/"],
      deletedBefore: Date.now() + 60_000,
    });

    expect(result.purged).toEqual(["talk/Café.md"]);
    expect(await everyText(dataDir)).not.toContain("SECRET-TALK");
    expect(await everyText(remoteDir)).not.toContain("SECRET-TALK");
    expect(await everyText(remoteDir)).toContain("FIRST-VERSION");
  });

  it("waits until a deletion is due, then takes every deleted file at once", async () => {
    await write("talk/first.md", "FIRST\n");
    await remove("talk/first.md");
    const afterFirst = Date.now();
    await Bun.sleep(1100);
    await write("talk/second.md", "SECOND\n");
    await remove("talk/second.md");

    const early = await gitSync.purgeDeletedHistory({
      directories: ["talk/"],
      deletedBefore: afterFirst - 60_000,
    });
    expect(early.purged).toEqual([]);
    expect(await everyText(dataDir)).toContain("FIRST");

    const due = await gitSync.purgeDeletedHistory({
      directories: ["talk/"],
      deletedBefore: afterFirst + 500,
    });
    expect(due.purged.sort()).toEqual(["talk/first.md", "talk/second.md"]);
    expect(await everyText(remoteDir)).not.toContain("FIRST");
    expect(await everyText(remoteDir)).not.toContain("SECOND");
  });

  it("keeps the history of a file that is there again", async () => {
    await write("talk/back.md", "FIRST-VERSION\n");
    await remove("talk/back.md");
    await write("talk/back.md", "SECOND-VERSION\n");

    const result = await gitSync.purgeDeletedHistory({
      directories: ["talk/"],
      deletedBefore: Date.now() + 60_000,
    });

    expect(result.purged).toEqual([]);
    expect(await everyText(remoteDir)).toContain("FIRST-VERSION");
  });

  it("carries the reconciliation checkpoint onto the rewritten history", async () => {
    await write("talk/gone.md", "GONE\n");
    await remove("talk/gone.md");
    const checkpoint = checkpointOf(await gitSync.getReconciliationDelta());

    const result = await gitSync.purgeDeletedHistory({
      directories: ["talk/"],
      deletedBefore: Date.now() + 60_000,
      checkpoint,
    });

    expect(result.checkpoint).not.toBeNull();
    const head = (await runGit(["rev-parse", "HEAD"], dataDir)).trim();
    expect(result.checkpoint?.lastReconciledGitHead).toBe(head);
    expect(result.checkpoint?.lastObservedRemoteHead).toBe(head);
    const delta = await gitSync.getReconciliationDelta(
      result.checkpoint ?? undefined,
    );
    expect(delta.mode).toBe("incremental");
  });

  it("leaves history alone while the remote holds commits the checkout lacks", async () => {
    await write("talk/gone.md", "GONE\n");
    await remove("talk/gone.md");
    const clone = join(testDir, "clone");
    await runGit(["clone", remoteDir, clone], testDir);
    await runGit(["config", "user.name", "Other"], clone);
    await runGit(["config", "user.email", "other@example.com"], clone);
    writeFileSync(join(clone, "note.md"), "other\n");
    await runGit(["add", "-A"], clone);
    await runGit(["commit", "-m", "elsewhere"], clone);
    await runGit(["push"], clone);
    // The checkout learns of it, and has not merged it.
    await runGit(["fetch", "origin"], dataDir);

    const result = await gitSync.purgeDeletedHistory({
      directories: ["talk/"],
      deletedBefore: Date.now() + 60_000,
    });

    expect(result.purged).toEqual([]);
    expect(result.skipped).toBe("remote-not-merged");
    expect(await everyText(remoteDir)).toContain("GONE");
  });

  it("restores the branch when the remote refuses the rewrite", async () => {
    await write("talk/gone.md", "GONE\n");
    await remove("talk/gone.md");
    const head = (await runGit(["rev-parse", "HEAD"], dataDir)).trim();
    // Someone pushes after the checkout last looked: the lease no longer holds.
    const clone = join(testDir, "clone");
    await runGit(["clone", remoteDir, clone], testDir);
    await runGit(["config", "user.name", "Other"], clone);
    await runGit(["config", "user.email", "other@example.com"], clone);
    writeFileSync(join(clone, "note.md"), "other\n");
    await runGit(["add", "-A"], clone);
    await runGit(["commit", "-m", "elsewhere"], clone);
    await runGit(["push"], clone);

    const refused = await gitSync
      .purgeDeletedHistory({
        directories: ["talk/"],
        deletedBefore: Date.now() + 60_000,
      })
      .then(
        () => null,
        (error: unknown) => caughtError(error),
      );
    expect(refused?.message).toContain("rejected");

    expect((await runGit(["rev-parse", "HEAD"], dataDir)).trim()).toBe(head);
    expect(await everyText(remoteDir)).toContain("GONE");
  });
});
