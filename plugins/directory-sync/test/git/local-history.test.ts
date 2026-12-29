import { afterEach, describe, expect, it } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSilentLogger } from "@brains/test-utils";
import { getErrorMessage } from "@brains/utils/error";
import { gitBrokerSocketPath } from "../../src/lib/broker/paths";
import { startGitBrokerHost } from "../../src/lib/broker/host";
import { connectGitSync } from "../../src/lib/broker/connect";
import type { BrokerGitSync } from "../../src/lib/broker/git-sync-client";
import { checkoutBranch } from "../../src/lib/local-checkout";
import type { DirectorySyncConfigInput } from "../../src/types";
import { checkpointOf } from "../fixtures";
import { runGit } from "./real-git";

/**
 * A brain without a Git remote keeps history of its content, through the
 * same broker and the same operations as a brain with one.
 */

const cleanups: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

interface Brain {
  root: string;
  content: string;
}

function brain(): Brain {
  const root = mkdtempSync(join(tmpdir(), "test-local-history-"));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  const content = join(root, "brain-data");
  mkdirSync(join(content, "note"), { recursive: true });
  return { root, content };
}

type GitBlock = NonNullable<DirectorySyncConfigInput["git"]>;

/** One start of the brain: its broker and its role's client. */
async function start(
  { root, content }: Brain,
  git?: GitBlock,
  runtime = "runtime",
): Promise<{ sync: BrokerGitSync; stop: () => Promise<void> }> {
  const socketPath = gitBrokerSocketPath(join(root, runtime));
  const host = await startGitBrokerHost({
    socketPath,
    cwd: root,
    dataDir: "./brain-data",
    pluginConfig: git ? { git } : {},
    logger: createSilentLogger(),
  });
  const sync = await connectGitSync({
    socketPath,
    checkoutPath: content,
    branch: git?.gitUrl
      ? (git.branch ?? "main")
      : await checkoutBranch(content, git?.branch ?? "main"),
    remoteUrl: git?.gitUrl ?? "",
    logger: createSilentLogger(),
  });
  const stop = async (): Promise<void> => {
    await sync.cleanup();
    await host.stop();
  };
  cleanups.push(stop);
  return { sync, stop };
}

/** A start whose inherited work is accounted for, as the web role does. */
async function started(
  at: Brain,
  git?: GitBlock,
  runtime?: string,
): Promise<{ sync: BrokerGitSync; stop: () => Promise<void> }> {
  const running = await start(at, git, runtime);
  await running.sync.reopenAdmission(async () => {});
  expect(await running.sync.initialize()).toBeFalsy();
  return running;
}

async function remote({ root }: Brain, name = "remote.git"): Promise<string> {
  const path = join(root, name);
  mkdirSync(path);
  await runGit(["init", "--bare", "--initial-branch=main"], path);
  return path;
}

const write = ({ content }: Brain, path: string, text: string): void =>
  writeFileSync(join(content, path), text);
const read = ({ content }: Brain, path: string): string =>
  readFileSync(join(content, path), "utf8");
const git = async ({ content }: Brain, ...args: string[]): Promise<string> =>
  (await runGit(args, content)).trim();

/** Any contact with origin runs this instead, and leaves a trace. */
async function tripwire(at: Brain): Promise<() => boolean> {
  const trace = join(at.root, "origin-contacted");
  const script = join(at.root, "tripwire.sh");
  writeFileSync(script, `#!/bin/sh\ntouch "${trace}"\nexit 1\n`);
  chmodSync(script, 0o755);
  await git(at, "config", "remote.origin.uploadpack", script);
  await git(at, "config", "remote.origin.receivepack", script);
  return () => existsSync(trace);
}

async function failure(work: Promise<unknown>): Promise<string> {
  return work.then(
    () => "",
    (error: unknown) => getErrorMessage(error),
  );
}

/** A brain that synced with a repository, and stopped. */
async function onceConnected(): Promise<{ at: Brain; url: string }> {
  const at = brain();
  const url = await remote(at);
  // Its own author: two empty first commits of one author, made in the same
  // second, are the same commit.
  const connected = await started(at, { gitUrl: url, authorName: "Once" });
  write(at, "note/a.md", "One\n");
  await connected.sync.commitAndPush();
  await connected.stop();
  return { at, url };
}

describe("a brain that never had a remote", () => {
  it("commits creates, edits and deletes, and reads them back", async () => {
    const at = brain();
    write(at, "note/seed.md", "Seed\n");
    const { sync } = await started(at);

    write(at, "note/a.md", "One\n");
    expect(await sync.commitAndPush()).toMatchObject({
      pushed: false,
      checkpoint: { branch: "main" },
    });
    write(at, "note/a.md", "Two\n");
    await sync.commitAndPush();
    unlinkSync(join(at.content, "note/seed.md"));
    await sync.commitAndPush();

    const versions = await sync.log("note/a.md");
    expect(versions).toHaveLength(2);
    expect(await sync.show(versions[1]?.sha ?? "", "note/a.md")).toBe("One\n");
    expect(await git(at, "ls-tree", "-r", "--name-only", "HEAD")).toBe(
      "note/a.md",
    );
    expect(await sync.log("note/seed.md")).toHaveLength(2);
    expect(await git(at, "remote")).toBe("");
    expect(await sync.getStatus()).toMatchObject({
      isRepo: true,
      connected: true,
      hasChanges: false,
      ahead: 0,
      behind: 0,
    });
  }, 30_000);

  it("commits hand edits in a periodic run, which queues them for import", async () => {
    const at = brain();
    const { sync } = await started(at);
    const before = checkpointOf(await sync.getReconciliationDelta());
    write(at, "note/hand.md", "By hand\n");

    expect(await sync.pull()).toEqual({ files: [] });

    expect(await sync.getReconciliationDelta(before)).toMatchObject({
      mode: "incremental",
      files: ["note/hand.md"],
    });
    expect((await sync.getStatus()).hasChanges).toBe(false);
  }, 30_000);

  it("has nothing to push to", async () => {
    const { sync } = await started(brain());
    expect(await failure(sync.push())).toContain("no remote");
  }, 30_000);

  it("leaves a repository somebody else made in the content directory alone", async () => {
    const at = brain();
    write(at, "note/a.md", "Mine\n");
    await git(at, "init", "--initial-branch=main");
    await git(at, "add", "-A");
    await git(
      at,
      "-c",
      "user.name=Me",
      "-c",
      "user.email=me@example.com",
      "commit",
      "-m",
      "Mine",
    );
    const head = await git(at, "rev-parse", "HEAD");
    write(at, "note/a.md", "Not committed\n");
    const { sync } = await start(at);

    expect(await failure(sync.initialize())).toContain(
      "a Git repository this brain did not make",
    );
    expect(await git(at, "rev-parse", "HEAD")).toBe(head);
    expect(read(at, "note/a.md")).toBe("Not committed\n");
  }, 30_000);
});

describe("a brain whose git setting was removed", () => {
  it("goes on committing on the same branch and history, and never contacts origin", async () => {
    const at = brain();
    const url = await remote(at);
    const connected = await started(at, { gitUrl: url, branch: "content" });
    write(at, "note/a.md", "One\n");
    await connected.sync.commitAndPush();
    await connected.stop();
    const before = await git(at, "rev-parse", "HEAD");
    const contacted = await tripwire(at);
    // Left uncommitted at the switch: an edit, a new file and a deletion.
    write(at, "note/a.md", "Two\n");
    write(at, "note/new.md", "New\n");

    const { sync } = await started(at);

    expect(await git(at, "branch", "--show-current")).toBe("content");
    expect(await git(at, "status", "--porcelain")).toBe("");
    expect(await git(at, "show", "HEAD:note/a.md")).toBe("Two");
    expect(await git(at, "show", "HEAD:note/new.md")).toBe("New");
    expect(await git(at, "rev-parse", "HEAD^")).toBe(before);

    write(at, "note/a.md", "Three\n");
    await sync.commitAndPush();
    await sync.pull();
    await sync.purgeDeletedHistory({
      directories: ["note/"],
      deletedBefore: Date.now(),
    });
    expect(await sync.log("note/a.md")).toHaveLength(3);
    expect(await sync.getStatus()).toMatchObject({
      branch: "content",
      ahead: 0,
      behind: 0,
      connected: true,
    });
    expect(contacted()).toBe(false);
    expect(await git(at, "remote", "get-url", "origin")).toBe(url);
    expect((await runGit(["rev-parse", "content"], url)).trim()).toBe(before);
  }, 60_000);

  it("commits what an interrupted merge left", async () => {
    const { at } = await onceConnected();
    await git(at, "checkout", "-b", "theirs");
    write(at, "note/a.md", "Theirs\n");
    await git(at, "commit", "-am", "theirs");
    await git(at, "checkout", "main");
    write(at, "note/a.md", "Ours\n");
    await git(at, "commit", "-am", "ours");
    await failure(git(at, "merge", "theirs"));

    const { sync } = await started(at);

    expect(read(at, "note/a.md")).toBe("Ours\n");
    expect(await git(at, "status", "--porcelain")).toBe("");
    expect((await sync.pull()).conflicts).toMatchObject([
      { path: "note/a.md", text: "Theirs\n" },
    ]);
  }, 60_000);

  it("refuses a checkout that is on no branch", async () => {
    const { at } = await onceConnected();
    await git(at, "checkout", "--detach");
    const { sync } = await start(at);
    await sync.reopenAdmission(async () => {});
    expect(await failure(sync.initialize())).toContain("on no branch");
  }, 60_000);
});

describe("a git setting added to a brain with local history", () => {
  /** The history kept while no repository was configured. */
  async function keptLocally(at: Brain): Promise<string> {
    const local = await started(at);
    write(at, "note/local.md", "Local\n");
    await local.sync.commitAndPush();
    await local.stop();
    return git(at, "rev-parse", "HEAD");
  }

  it("merges with the repository it came from, and pushes the local commits", async () => {
    const { at, url } = await onceConnected();
    const local = await keptLocally(at);
    const clone = join(at.root, "clone");
    await runGit(["clone", url, clone], at.root);
    writeFileSync(join(clone, "note/remote.md"), "Remote\n");
    await runGit(["add", "-A"], clone);
    await runGit(
      ["-c", "user.name=O", "-c", "user.email=o@x.io", "commit", "-m", "other"],
      clone,
    );
    await runGit(["push"], clone);

    const { sync } = await started(at, { gitUrl: url });
    await sync.pull();
    await sync.commitAndPush();

    expect(read(at, "note/local.md")).toBe("Local\n");
    expect(read(at, "note/remote.md")).toBe("Remote\n");
    expect(await runGit(["show", "main:note/local.md"], url)).toBe("Local\n");
    await runGit(["merge-base", "--is-ancestor", local, "main"], url);
  }, 60_000);

  it("gives an empty repository the whole history", async () => {
    const at = brain();
    const local = await keptLocally(at);
    const url = await remote(at);

    const { sync } = await started(at, { gitUrl: url });
    await sync.pull();

    expect((await runGit(["rev-parse", "main"], url)).trim()).toBe(local);
  }, 60_000);

  it("refuses a repository with other content, and changes neither", async () => {
    const other = await onceConnected();
    const at = brain();
    const local = await keptLocally(at);

    const { sync } = await start(at, { gitUrl: other.url });
    await sync.reopenAdmission(async () => {});

    expect(await sync.initialize()).toEqual({ refused: "both-have-content" });
    expect(await git(at, "rev-parse", "HEAD")).toBe(local);
    expect(read(at, "note/local.md")).toBe("Local\n");
  }, 60_000);

  it("takes the local history along to another configured branch", async () => {
    const at = brain();
    const local = await keptLocally(at);
    const url = await remote(at);

    const { sync } = await started(at, { gitUrl: url, branch: "content" });
    await sync.pull();

    expect(await git(at, "branch", "--show-current")).toBe("content");
    expect((await runGit(["rev-parse", "content"], url)).trim()).toBe(local);
  }, 60_000);

  it("refuses a branch that holds other commits here, rather than leave the local ones", async () => {
    const at = brain();
    const local = await keptLocally(at);
    const url = await remote(at);
    await git(at, "checkout", "--orphan", "content");
    await git(at, "commit", "-m", "another history");
    await git(at, "checkout", "main");

    const { sync } = await start(at, { gitUrl: url, branch: "content" });
    await sync.reopenAdmission(async () => {});

    const message = await failure(sync.initialize());
    expect(message).toContain('"main"');
    expect(message).toContain('"content"');
    expect(await git(at, "rev-parse", "HEAD")).toBe(local);
    expect(read(at, "note/local.md")).toBe("Local\n");
  }, 60_000);

  it("does not bring back what a local purge took out", async () => {
    const at = brain();
    const url = await remote(at);
    mkdirSync(join(at.content, "talk"));
    const connected = await started(at, { gitUrl: url });
    write(at, "talk/secret.md", "SECRET\n");
    await connected.sync.commitAndPush();
    await connected.stop();
    const secret = await git(at, "rev-parse", "HEAD:talk/secret.md");

    const local = await started(at);
    unlinkSync(join(at.content, "talk/secret.md"));
    write(at, "note/kept.md", "Kept\n");
    await local.sync.commitAndPush();
    const purged = await local.sync.purgeDeletedHistory({
      directories: ["talk/"],
      deletedBefore: Date.now() + 60_000,
    });
    expect(purged.purged).toEqual(["talk/secret.md"]);
    expect(await failure(git(at, "cat-file", "-e", secret))).not.toBe("");
    await local.stop();

    const refused = await start(at, { gitUrl: url });
    await refused.sync.reopenAdmission(async () => {});
    expect(await refused.sync.initialize()).toEqual({
      refused: "both-have-content",
    });
    await refused.stop();

    const kept = await started(at, {
      gitUrl: url,
      whenBothHaveContent: "keep-brain",
    });
    await kept.sync.pull();
    expect(existsSync(join(at.content, "talk/secret.md"))).toBe(false);
    expect(read(at, "note/kept.md")).toBe("Kept\n");
  }, 60_000);
});

describe("recovery without a remote", () => {
  it("clears the locks of an operation its previous owner died in", async () => {
    const at = brain();
    const first = await started(at);
    write(at, "note/a.md", "One\n");
    await first.sync.commitAndPush();
    await first.stop();
    // Killed inside a commit: the journal names it, Git's locks stay.
    const runtime = join(at.root, "runtime");
    writeFileSync(
      join(runtime, "broker-journal.jsonl"),
      `${JSON.stringify({
        requestId: "lost-commit",
        checkoutPath: at.content,
        operation: "commit-and-push",
        mutating: true,
        startedAt: Date.now(),
      })}\n`,
    );
    const locks = ["index.lock", "HEAD.lock", "refs/heads/main.lock"].map(
      (name) => join(at.content, ".git", name),
    );
    for (const lock of locks) writeFileSync(lock, "");
    write(at, "note/a.md", "Two\n");

    const { sync } = await start(at);
    expect(await sync.admitsMutations()).toBe(false);
    await sync.reopenAdmission(async () => {});
    await sync.initialize();

    expect(locks.filter((lock) => existsSync(lock))).toEqual([]);
    expect(await git(at, "show", "HEAD:note/a.md")).toBe("Two");
  }, 60_000);

  it("leaves a lock no lost operation explains", async () => {
    const at = brain();
    const first = await started(at);
    await first.stop();
    write(at, "note/a.md", "One\n");
    const lock = join(at.content, ".git", "index.lock");
    writeFileSync(lock, "");

    const { sync } = await start(at);
    await sync.reopenAdmission(async () => {});

    expect(await failure(sync.initialize())).toContain("index.lock");
    expect(existsSync(lock)).toBe(true);
  }, 60_000);

  it("goes on from a restored content directory", async () => {
    const at = brain();
    const first = await started(at);
    write(at, "note/a.md", "One\n");
    const { checkpoint } = await first.sync.commitAndPush();
    await first.stop();
    const restored = brain();
    rmSync(restored.content, { recursive: true });
    await runGit(["-C", at.content, "status"], at.root);
    await Bun.$`cp -a ${at.content} ${restored.content}`.quiet();
    write(restored, "note/a.md", "Edited before the backup\n");

    const { sync } = await started(restored);

    expect(await sync.log("note/a.md")).toHaveLength(2);
    expect(
      await sync.getReconciliationDelta(checkpoint ?? undefined),
    ).toMatchObject({ mode: "incremental", files: ["note/a.md"] });
  }, 60_000);

  it("finishes no bootstrap a removed repository left half done", async () => {
    const { at, url } = await onceConnected();
    writeFileSync(join(at.content, ".git", "brains-checkout-in-progress"), "");
    const local = await started(at);
    write(at, "note/local.md", "Local\n");
    await local.sync.commitAndPush();
    await local.stop();

    const { sync } = await started(at, { gitUrl: url });
    await sync.pull();
    expect(read(at, "note/local.md")).toBe("Local\n");
  }, 60_000);
});
