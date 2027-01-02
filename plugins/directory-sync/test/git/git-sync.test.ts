import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdirSync, writeFileSync, existsSync, rmSync, mkdtempSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { runGit } from "./real-git";
import { createServer, type Socket } from "net";
import { createBrokerGitSync } from "./broker-git-sync";
import type { IGitSync } from "../../src/types";
import type { GitReconciliationCheckpoint } from "../../src/types";
import { checkpointOf } from "../fixtures";
import { getGitRemoteFingerprint } from "../../src/lib/git-options";
import { createSilentLogger } from "@brains/test-utils";

/**
 * TCP server that accepts connections but never replies — simulates a stalled
 * git fetch/push. Destroys lingering sockets on close so aborted git children
 * don't leak past the test.
 */
async function startUnresponsiveServer(): Promise<{
  port: number;
  connected: Promise<void>;
  close: () => Promise<void>;
}> {
  const sockets: Socket[] = [];
  let resolveConnected = (): void => {};
  const connected = new Promise<void>((resolve) => {
    resolveConnected = resolve;
  });
  const server = createServer((socket) => {
    sockets.push(socket);
    resolveConnected();
    socket.on("error", () => {});
  });
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Expected the test server to be listening on a TCP port");
  }
  const port = address.port;
  return {
    port,
    connected,
    close: () =>
      new Promise<void>((resolve) => {
        for (const s of sockets) s.destroy();
        server.close(() => resolve());
      }),
  };
}

describe("GitSync (simplified)", () => {
  let testDir: string;
  let remoteDir: string;
  let dataDir: string;
  let gitSync: IGitSync;

  beforeEach(async () => {
    testDir = mkdtempSync(join(tmpdir(), "test-git-sync-"));
    remoteDir = join(testDir, "remote.git");
    dataDir = join(testDir, "brain-data");
    mkdirSync(testDir, { recursive: true });
    mkdirSync(dataDir, { recursive: true });

    // Create bare remote repo with main as default branch
    mkdirSync(remoteDir, { recursive: true });
    await runGit(["init", "--bare", "--initial-branch=main"], remoteDir);
  });

  afterEach(async () => {
    await gitSync.cleanup();
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });

  /** A clone of the remote, identified, ready to commit. */
  async function seedClone(path: string, name = "Remote"): Promise<void> {
    await runGit(["clone", remoteDir, path], testDir);
    await runGit(["config", "user.name", name], path);
    await runGit(
      ["config", "user.email", `${name.toLowerCase()}@test.com`],
      path,
    );
  }

  async function commitAndPush(path: string, message: string): Promise<void> {
    await runGit(["add", "-A"], path);
    await runGit(["commit", "-m", message], path);
    await runGit(["push"], path);
  }

  async function createGitSync(
    opts: {
      repo?: string;
      gitUrl?: string;
      authToken?: string;
      timeoutMs?: number;
    } = {},
  ): Promise<IGitSync> {
    gitSync = await createBrokerGitSync({
      logger: createSilentLogger(),
      dataDir,
      repo: opts.repo,
      gitUrl: opts.gitUrl ?? remoteDir,
      authorName: "Test",
      authorEmail: "test@example.com",
      authToken: opts.authToken,
      timeoutMs: opts.timeoutMs,
    });
    return gitSync;
  }

  describe("initialize", () => {
    it("should init a git repo in dataDir", async () => {
      const gs = await createGitSync();
      await gs.initialize();
      expect(existsSync(join(dataDir, ".git"))).toBe(true);
    });

    it("should set remote when gitUrl is provided", async () => {
      const gs = await createGitSync();
      await gs.initialize();
      const remote = (
        await runGit(["remote", "get-url", "origin"], dataDir)
      ).trim();
      expect(remote).toBe(remoteDir);
    });

    it("should include pre-existing brain-data files in the initial commit", async () => {
      // Simulate: brain-data already has seed content when git is first
      // initialized (e.g. directory seed copied by copySeedContentIfNeeded,
      // or files dropped in manually before first boot).
      writeFileSync(join(dataDir, "existing-seed.md"), "# Seed");
      mkdirSync(join(dataDir, "nested"), { recursive: true });
      writeFileSync(join(dataDir, "nested", "child.md"), "# Child");

      const gs = await createGitSync();
      await gs.initialize();

      // First (and only) commit should contain the seed files, not just
      // an empty .gitkeep.
      const tracked = (await runGit(["ls-files"], dataDir))
        .trim()
        .split("\n")
        .sort();
      expect(tracked).toContain("existing-seed.md");
      expect(tracked).toContain("nested/child.md");
    });

    it("should preserve checkout errors instead of masking them as branch creation failures", async () => {
      const gs = await createGitSync();
      await gs.initialize();

      writeFileSync(join(dataDir, ".git", "index.lock"), "");

      const gs2 = await createGitSync();
      await expect(gs2.initialize()).rejects.toThrow(/index\.lock/);
    });
  });

  describe("hasRemote", () => {
    it("should return true when remote is configured", async () => {
      const gs = await createGitSync();
      await gs.initialize();
      expect(gs.hasRemote()).toBe(true);
    });

    it("should return false when no remote", async () => {
      const gs = await createBrokerGitSync({
        logger: createSilentLogger(),
        dataDir,
        authorName: "Test",
        authorEmail: "test@example.com",
      });
      await gs.initialize();
      expect(gs.hasRemote()).toBe(false);
    });
  });

  describe("commit", () => {
    it("should stage and commit all changes", async () => {
      const gs = await createGitSync();
      await gs.initialize();

      writeFileSync(join(dataDir, "test.md"), "# Hello");
      await gs.commit("test commit");

      const log = (await runGit(["log", "--oneline"], dataDir)).trim();
      expect(log).toContain("test commit");
    });

    it("should not fail when nothing to commit", async () => {
      const gs = await createGitSync();
      await gs.initialize();

      // Create initial commit so we have a branch
      writeFileSync(join(dataDir, ".gitkeep"), "");
      await gs.commit("initial");

      // Commit again with no changes — should not throw
      await gs.commit("empty");
    });

    it("should commit documentation that mentions conflict markers inline", async () => {
      const gs = await createGitSync();
      await gs.initialize();

      writeFileSync(
        join(dataDir, "conflict-guide.md"),
        [
          "# Conflict guide",
          "",
          "Before committing, check for conflict markers:",
          "",
          "`<<<<<<<`, `=======`, or `>>>>>>>`",
        ].join("\n"),
      );

      await gs.commit("document conflict markers");

      const log = (await runGit(["log", "--oneline"], dataDir)).trim();
      expect(log).toContain("document conflict markers");
    });

    // Git, not a file's text, says what is in conflict: a note may show a
    // whole conflict block, in a code fence or not.
    const conflictExample = [
      "<<<<<<< HEAD",
      "mine",
      "=======",
      "theirs",
      ">>>>>>> feature",
    ];
    for (const [where, lines] of [
      ["inside a code fence", ["```", ...conflictExample, "```"]],
      ["outside a code fence", conflictExample],
    ] as const) {
      it(`commits and pushes a note showing a whole conflict block ${where}`, async () => {
        const gs = await createGitSync();
        await gs.initialize();
        const note = ["# Resolving conflicts", "", ...lines, ""].join("\n");
        mkdirSync(join(dataDir, "note"), { recursive: true });
        writeFileSync(join(dataDir, "note/git-tips.md"), note);

        await gs.commit("git tips");
        await gs.push();
        writeFileSync(join(dataDir, "note/other.md"), "another note\n");
        await gs.commit("another note");
        await gs.push();

        expect(await runGit(["show", "main:note/git-tips.md"], remoteDir)).toBe(
          note,
        );
        expect(await runGit(["show", "main:note/other.md"], remoteDir)).toBe(
          "another note\n",
        );
      });
    }
  });

  describe("commitAndPush", () => {
    it("pushes a clean local commit when the branch has no upstream", async () => {
      const gs = await createGitSync();
      await gs.initialize();

      writeFileSync(join(dataDir, ".gitkeep"), "");
      await gs.commit("initial");
      await gs.push();
      await runGit(["config", "--unset-all", "branch.main.remote"], dataDir);
      await runGit(["config", "--unset-all", "branch.main.merge"], dataDir);

      writeFileSync(join(dataDir, "pending.md"), "# Pending");
      await gs.commit("pending without upstream");

      const before = await gs.getStatus();
      expect(before.ahead).toBe(1);
      expect(before.behind).toBe(0);

      const result = await gs.commitAndPush();
      expect(result.pushed).toBe(true);
      expect(result.checkpoint?.lastObservedRemoteHead).toBe(
        result.checkpoint?.lastReconciledGitHead,
      );

      const remoteLog = await runGit(["log", "--oneline", "main"], remoteDir);
      expect(remoteLog).toContain("pending without upstream");
    });

    it("refuses a checkpoint when observed remote HEAD differs from local HEAD", async () => {
      const gs = await createGitSync();
      await gs.initialize();

      writeFileSync(join(dataDir, ".gitkeep"), "");
      await gs.commit("initial");
      await gs.push();

      const cloneDir = join(testDir, "checkpoint-clone");
      await seedClone(cloneDir);
      writeFileSync(join(cloneDir, "remote.md"), "# Remote");
      await commitAndPush(cloneDir, "remote");
      await runGit(["fetch", "origin"], dataDir);

      const status = await gs.getStatus();
      expect(status.ahead).toBe(0);
      expect(status.behind).toBe(1);
      await expect(gs.commitAndPush()).rejects.toThrow(
        "Git checkpoint is not confirmed",
      );
    });
  });

  describe("push", () => {
    it("should push commits to remote", async () => {
      const gs = await createGitSync();
      await gs.initialize();

      writeFileSync(join(dataDir, "test.md"), "# Hello");
      await gs.commit("test commit");
      await gs.push();

      // Verify remote has the commit
      const remoteLog = (
        await runGit(["log", "--oneline", "main"], remoteDir)
      ).trim();
      expect(remoteLog).toContain("test commit");
    });
  });

  describe("pull", () => {
    it("should bootstrap an empty remote by committing and pushing", async () => {
      // Fresh empty bare remote (no branches). Existing brain-data content
      // should be committed + pushed on first pull attempt, creating the
      // remote branch. Previously this case silently no-op'd and the
      // initial content never left the local machine.
      writeFileSync(join(dataDir, "bootstrap-seed.md"), "# Bootstrap");

      const gs = await createGitSync();
      await gs.initialize();

      // Sanity: remote has no branches yet
      const refsBefore = (await runGit(["branch"], remoteDir)).trim();
      expect(refsBefore).toBe("");

      const result = await gs.pull();
      expect(result.files).toEqual([]);

      // Remote `main` now exists and contains the seed file
      const remoteLog = (
        await runGit(["log", "--oneline", "main"], remoteDir)
      ).trim();
      expect(remoteLog.length).toBeGreaterThan(0);
      const remoteTracked = (
        await runGit(["ls-tree", "-r", "--name-only", "main"], remoteDir)
      ).trim();
      expect(remoteTracked).toContain("bootstrap-seed.md");
    });

    it("should return changed file paths", async () => {
      const gs = await createGitSync();
      await gs.initialize();

      // Push an initial commit so main branch exists
      writeFileSync(join(dataDir, ".gitkeep"), "");
      await gs.commit("initial");
      await gs.push();

      // Simulate remote change: clone, add file, push
      const cloneDir = join(testDir, "clone");
      await seedClone(cloneDir);
      writeFileSync(join(cloneDir, "new-post.md"), "# Remote post");
      await runGit(["add", "-A"], cloneDir);
      await runGit(
        [
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@test.com",
          "commit",
          "-m",
          "remote change",
        ],
        cloneDir,
      );
      await runGit(["push"], cloneDir);

      // Pull should return the changed file
      const result = await gs.pull();
      expect(result.files).toContain("new-post.md");
    });

    it("returns both sides of a remote rename", async () => {
      const gs = await createGitSync();
      await gs.initialize();

      mkdirSync(join(dataDir, "post"), { recursive: true });
      writeFileSync(join(dataDir, "post", "old.md"), "# Old");
      await gs.commit("initial");
      await gs.push();

      const cloneDir = join(testDir, "clone");
      await seedClone(cloneDir);
      await runGit(["mv", "post/old.md", "post/new.md"], cloneDir);
      await runGit(
        [
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@test.com",
          "commit",
          "-m",
          "remote rename",
        ],
        cloneDir,
      );
      await runGit(["push"], cloneDir);

      const result = await gs.pull();
      expect(result.files).toEqual(
        expect.arrayContaining(["post/old.md", "post/new.md"]),
      );
      expect(result.deletedFiles).toContain("post/old.md");
      expect(result.deletedFiles).not.toContain("post/new.md");
    });

    it("should return empty files array when no changes", async () => {
      const gs = await createGitSync();
      await gs.initialize();

      writeFileSync(join(dataDir, ".gitkeep"), "");
      await gs.commit("initial");
      await gs.push();

      const result = await gs.pull();
      expect(result.files).toEqual([]);
    });
  });

  describe("reconciliation delta", () => {
    async function createBaseline(
      gs: IGitSync,
    ): Promise<GitReconciliationCheckpoint> {
      writeFileSync(join(dataDir, "baseline.md"), "# Baseline");
      await gs.commit("baseline");
      await gs.push();
      const delta = await gs.getReconciliationDelta(undefined);
      expect(delta.mode).toBe("full");
      return checkpointOf(delta);
    }

    it("derives incremental checkout changes and only remote-authoritative deletions", async () => {
      const gs = await createGitSync();
      await gs.initialize();
      const checkpoint = await createBaseline(gs);

      const cloneDir = join(testDir, "reconcile-clone");
      await seedClone(cloneDir);
      await runGit(["config", "user.name", "Test"], cloneDir);
      await runGit(["config", "user.email", "test@test.com"], cloneDir);
      writeFileSync(join(cloneDir, "remote.md"), "# Remote");
      await runGit(["rm", "baseline.md"], cloneDir);
      await runGit(["add", "-A"], cloneDir);
      await runGit(["commit", "-m", "remote replacement"], cloneDir);
      await runGit(["push"], cloneDir);

      await gs.pull();
      const delta = await gs.getReconciliationDelta(checkpoint);

      expect(delta.mode).toBe("incremental");
      if (delta.mode !== "incremental")
        throw new Error("Expected incremental delta");
      expect(delta.files).toEqual(
        expect.arrayContaining(["baseline.md", "remote.md"]),
      );
      expect(delta.deletedFiles).toEqual(["baseline.md"]);
      expect(delta.checkpoint.lastReconciledGitHead).not.toBe(
        checkpoint.lastReconciledGitHead,
      );
      expect(delta.checkpoint.lastObservedRemoteHead).not.toBe(
        checkpoint.lastObservedRemoteHead,
      );
    });

    it("tells which files a pull renamed, and none that was edited too", async () => {
      const gs = await createGitSync();
      await gs.initialize();
      const checkpoint = await createBaseline(gs);
      const lines = (name: string): string =>
        Array.from({ length: 10 }, (_, line) => `${name} ${line}\n`).join("");
      const cloneDir = join(testDir, "rename-clone");
      await seedClone(cloneDir);
      writeFileSync(join(cloneDir, "moved.md"), lines("moved"));
      writeFileSync(join(cloneDir, "edited.md"), lines("edited"));
      writeFileSync(join(cloneDir, "rewritten.md"), lines("rewritten"));
      writeFileSync(join(cloneDir, "empty.md"), "");
      await commitAndPush(cloneDir, "four files");
      await gs.pull();
      const before = await gs.getReconciliationDelta(checkpoint);
      if (before.mode !== "incremental") throw new Error("Expected a delta");
      expect(before.renames).toBeUndefined();

      await runGit(["mv", "moved.md", "Café moved.md"], cloneDir);
      await runGit(["mv", "edited.md", "edited-too.md"], cloneDir);
      writeFileSync(
        join(cloneDir, "edited-too.md"),
        `${lines("edited")}One more line\n`,
      );
      await runGit(["mv", "rewritten.md", "other.md"], cloneDir);
      writeFileSync(join(cloneDir, "other.md"), lines("something else"));
      await runGit(["mv", "empty.md", "still-empty.md"], cloneDir);
      await commitAndPush(cloneDir, "renames");
      const pulled = await gs.pull();
      const delta = await gs.getReconciliationDelta(before.checkpoint);

      const renames = [{ from: "moved.md", to: "Café moved.md" }];
      expect(pulled.renames).toEqual(renames);
      if (delta.mode !== "incremental") throw new Error("Expected a delta");
      expect(delta.renames).toEqual(renames);
      // The changed paths list a rename as before: a removal and a new file.
      expect(delta.deletedFiles).toEqual(
        expect.arrayContaining(["edited.md", "moved.md", "rewritten.md"]),
      );
    });

    it("names changed and deleted files as they are, whatever is in the name", async () => {
      const names = ["Café.md", "東京 notes.md", 'the "quoted" one.md'];
      const gs = await createGitSync();
      await gs.initialize();
      const checkpoint = await createBaseline(gs);
      const cloneDir = join(testDir, "names-clone");
      await seedClone(cloneDir);
      for (const name of names) writeFileSync(join(cloneDir, name), name);
      await commitAndPush(cloneDir, "add them");

      expect((await gs.pull()).files.sort()).toEqual([...names].sort());
      const added = await gs.getReconciliationDelta(checkpoint);
      if (added.mode !== "incremental") throw new Error("Expected a delta");
      expect(added.files.sort()).toEqual([...names].sort());

      for (const name of names) rmSync(join(cloneDir, name));
      await commitAndPush(cloneDir, "delete them");
      expect((await gs.pull()).deletedFiles?.sort()).toEqual([...names].sort());
      const removed = await gs.getReconciliationDelta(added.checkpoint);
      if (removed.mode !== "incremental") throw new Error("Expected a delta");
      expect(removed.deletedFiles.sort()).toEqual([...names].sort());
    });

    it("does not classify a local export deletion as a remote deletion", async () => {
      const gs = await createGitSync();
      await gs.initialize();
      const checkpoint = await createBaseline(gs);

      rmSync(join(dataDir, "baseline.md"));
      await gs.commit("local DB export deletion");
      const delta = await gs.getReconciliationDelta(checkpoint);

      expect(delta.mode).toBe("incremental");
      if (delta.mode !== "incremental")
        throw new Error("Expected incremental delta");
      expect(delta.files).toEqual(["baseline.md"]);
      expect(delta.deletedFiles).toEqual([]);
    });

    it("falls back when repository identity or checkpoint ancestry is invalid", async () => {
      const gs = await createGitSync();
      await gs.initialize();
      const checkpoint = await createBaseline(gs);

      const wrongIdentity = await gs.getReconciliationDelta({
        ...checkpoint,
        remoteFingerprint: "f".repeat(64),
      });
      expect(wrongIdentity).toMatchObject({
        mode: "full",
        reason: "repository-identity-mismatch",
      });

      const missingCommit = await gs.getReconciliationDelta({
        ...checkpoint,
        lastReconciledGitHead: "f".repeat(40),
      });
      expect(missingCommit).toMatchObject({
        mode: "full",
        reason: "missing-local-checkpoint",
      });

      const emptyTree = (await runGit(["mktree"], dataDir, "")).trim();
      const unrelatedCommit = (
        await runGit(["commit-tree", emptyTree], dataDir, "rewritten history\n")
      ).trim();
      await runGit(["reset", "--hard", unrelatedCommit], dataDir);
      const nonAncestor = await gs.getReconciliationDelta(checkpoint);
      expect(nonAncestor).toMatchObject({
        mode: "full",
        reason: "non-ancestor-local-checkpoint",
      });
    });

    it("treats a checkpoint captured after local push as already reconciled", async () => {
      const gs = await createGitSync();
      await gs.initialize();
      await createBaseline(gs);

      rmSync(join(dataDir, "baseline.md"));
      await gs.commit("local DB export deletion");
      await gs.push();
      const captured = checkpointOf(await gs.getReconciliationDelta(undefined));
      const delta = await gs.getReconciliationDelta(captured);

      expect(delta).toMatchObject({
        mode: "incremental",
        files: [],
        deletedFiles: [],
      });
    });

    it("never exposes credentials in the repository fingerprint", () => {
      const fingerprint = getGitRemoteFingerprint(
        "https://secret-token@github.com/rizom-ai/content.git",
      );

      expect(fingerprint).toMatch(/^[a-f0-9]{64}$/);
      expect(fingerprint).not.toContain("secret-token");
      expect(fingerprint).toBe(
        getGitRemoteFingerprint("https://github.com/rizom-ai/content.git"),
      );
    });
  });

  describe("network stall timeout", () => {
    const STALL_MS = 1000;

    it("bounds the initial remote probe and reaps it before local fallback", async () => {
      const { port, connected, close } = await startUnresponsiveServer();
      try {
        const start = performance.now();
        const gs = await createGitSync({
          gitUrl: `git://127.0.0.1:${port}/repo.git`,
          timeoutMs: STALL_MS,
        });
        await Promise.all([gs.initialize(), connected]);
        const elapsed = performance.now() - start;

        expect(existsSync(join(dataDir, ".git"))).toBe(true);
        expect(elapsed).toBeGreaterThanOrEqual(STALL_MS * 0.8);
        expect(elapsed).toBeLessThan(10_000);
      } finally {
        await close();
      }
    }, 20_000);

    it("pull still succeeds and returns changes when a timeout is configured", async () => {
      const gs = await createGitSync({ timeoutMs: 10_000 });
      await gs.initialize();

      writeFileSync(join(dataDir, ".gitkeep"), "");
      await gs.commit("initial");
      await gs.push();

      // Remote change pushed by another clone
      const cloneDir = join(testDir, "clone");
      await seedClone(cloneDir);
      writeFileSync(join(cloneDir, "remote-post.md"), "# Remote");
      await runGit(["add", "-A"], cloneDir);
      await runGit(
        [
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@test.com",
          "commit",
          "-m",
          "remote change",
        ],
        cloneDir,
      );
      await runGit(["push"], cloneDir);

      const result = await gs.pull();
      expect(result.files).toContain("remote-post.md");
    });

    it("pull rejects with GitStallError when the remote is unresponsive", async () => {
      const { port, close } = await startUnresponsiveServer();
      try {
        const gs = await createGitSync({ timeoutMs: STALL_MS });
        await gs.initialize();
        writeFileSync(join(dataDir, ".gitkeep"), "");
        await gs.commit("initial");

        // Point origin at the unresponsive server.
        await runGit(
          ["remote", "set-url", "origin", `git://127.0.0.1:${port}/repo.git`],
          dataDir,
        );

        const start = performance.now();
        let error: unknown;
        try {
          await gs.pull();
        } catch (e) {
          error = e;
        }
        const elapsed = performance.now() - start;

        // Rejected via the stall path specifically — not an instant failure.
        expect(String(error)).toContain("Git operation stalled");
        // Waited roughly the stall window, and nowhere near hanging.
        expect(elapsed).toBeGreaterThanOrEqual(STALL_MS * 0.8);
        expect(elapsed).toBeLessThan(10_000);
      } finally {
        await close();
      }
    }, 20_000);

    it("push rejects with GitStallError when the remote is unresponsive", async () => {
      const { port, close } = await startUnresponsiveServer();
      try {
        const gs = await createGitSync({ timeoutMs: STALL_MS });
        await gs.initialize();
        writeFileSync(join(dataDir, "note.md"), "# Note");
        await gs.commit("initial");

        await runGit(
          ["remote", "set-url", "origin", `git://127.0.0.1:${port}/repo.git`],
          dataDir,
        );

        const start = performance.now();
        let error: unknown;
        try {
          await gs.push();
        } catch (e) {
          error = e;
        }
        const elapsed = performance.now() - start;

        expect(String(error)).toContain("Git operation stalled");
        expect(elapsed).toBeGreaterThanOrEqual(STALL_MS * 0.8);
        expect(elapsed).toBeLessThan(10_000);
      } finally {
        await close();
      }
    }, 20_000);

    it("preserves caller abort reason during pull", async () => {
      const gs = await createGitSync({ timeoutMs: 10_000 });
      await gs.initialize();
      writeFileSync(join(dataDir, ".gitkeep"), "");
      await gs.commit("initial");

      const controller = new AbortController();
      const reason = new Error("directory sync shutdown");
      const pulling = gs.pull(controller.signal);
      controller.abort(reason);

      try {
        await pulling;
        throw new Error("Expected pull cancellation");
      } catch (error) {
        expect(error).toBe(reason);
      }
    });

    it("preserves caller abort reason during push", async () => {
      const gs = await createGitSync({ timeoutMs: 10_000 });
      await gs.initialize();
      writeFileSync(join(dataDir, "note.md"), "# Note");
      await gs.commit("initial");

      const controller = new AbortController();
      const reason = new Error("cancel content push");
      const pushing = gs.push(controller.signal);
      controller.abort(reason);

      try {
        await pushing;
        throw new Error("Expected push cancellation");
      } catch (error) {
        expect(error).toBe(reason);
      }
    });

    it("stops waiting on cleanup without disowning the operation", async () => {
      const { port, connected, close } = await startUnresponsiveServer();
      try {
        const gs = await createGitSync({ timeoutMs: 10_000 });
        await gs.initialize();
        writeFileSync(join(dataDir, ".gitkeep"), "");
        await gs.commit("initial");
        await runGit(
          ["remote", "set-url", "origin", `git://127.0.0.1:${port}/repo.git`],
          dataDir,
        );

        const pulling = gs.pull();
        await connected;
        // Client lifecycle only. The operation stays owned by the broker and
        // reaches a terminal result whether this client watches or not —
        // disowning it here is what would turn a lost completion into a
        // duplicate mutation.
        await gs.cleanup();

        const error = await pulling.catch((reason: unknown) => reason);
        expect(String(error)).toContain("unavailable");
        const afterClose = await gs
          .getStatus()
          .catch((reason: unknown) => reason);
        expect(String(afterClose)).toContain("unavailable");
      } finally {
        await close();
      }
    }, 20_000);

    it("does not wedge: operations recover after a stalled pull", async () => {
      const { port, close } = await startUnresponsiveServer();
      try {
        // Start with a working remote so we can prove recovery against it.
        const gs = await createGitSync({ timeoutMs: STALL_MS });
        await gs.initialize();
        writeFileSync(join(dataDir, ".gitkeep"), "");
        await gs.commit("initial");
        await gs.push();

        // Stall a pull against the dead remote.
        await runGit(
          ["remote", "set-url", "origin", `git://127.0.0.1:${port}/repo.git`],
          dataDir,
        );
        let stallError: unknown;
        try {
          await gs.pull();
        } catch (e) {
          stallError = e;
        }
        expect(String(stallError)).toContain("Git operation stalled");

        // Restore the working remote — subsequent operations must succeed
        // promptly, proving the stalled task left no held lock or blocked
        // git instance behind it.
        await runGit(["remote", "set-url", "origin", remoteDir], dataDir);

        const status = await gs.getStatus();
        expect(status.isRepo).toBe(true);

        const result = await gs.pull();
        expect(result.files).toEqual([]);
      } finally {
        await close();
      }
    }, 20_000);
  });

  describe("getStatus", () => {
    it("should return repo status", async () => {
      const gs = await createGitSync();
      await gs.initialize();

      writeFileSync(join(dataDir, "test.md"), "# Hello");
      await gs.commit("initial");

      const status = await gs.getStatus();
      expect(status.isRepo).toBe(true);
      expect(status.branch).toBe("main");
      expect(status.ignored).toBeUndefined();
    });

    it("names what an ignore rule keeps out of the commits", async () => {
      const gs = await createGitSync();
      await gs.initialize();
      writeFileSync(join(dataDir, ".gitignore"), "private-*\ndrafts/\n");
      mkdirSync(join(dataDir, "drafts"));
      writeFileSync(join(dataDir, "drafts", "one.md"), "# One");
      writeFileSync(join(dataDir, "private-plan.md"), "# Plan");
      writeFileSync(join(dataDir, "seen.md"), "# Seen");
      await gs.commit("notes");

      const status = await gs.getStatus();
      expect(status.hasChanges).toBe(false);
      expect(status.ignored).toEqual(["drafts/", "private-plan.md"]);
    });
  });
});
