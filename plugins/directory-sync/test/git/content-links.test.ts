import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSilentLogger } from "@brains/test-utils";
import type { IGitSync } from "../../src/types";
import { checkpointOf } from "../fixtures";
import { createBrokerGitSync } from "./broker-git-sync";
import { runGit } from "./real-git";

/**
 * A link committed in the content repository is a link in the checkout. The
 * pull that brings it, and what the brain does after it, leave what it leads
 * to alone.
 */
describe("a pull that brings symbolic links", () => {
  let testDir: string;
  let dataDir: string;
  let cloneDir: string;
  let serverDir: string;
  let gitSync: IGitSync;

  const local = (path: string): string => join(dataDir, path);
  const remote = (path: string): string => join(cloneDir, path);

  const push = async (message: string): Promise<void> => {
    await runGit(["add", "-A"], cloneDir);
    await runGit(["commit", "-m", message], cloneDir);
    await runGit(["push"], cloneDir);
  };

  beforeEach(async () => {
    testDir = mkdtempSync(join(tmpdir(), "test-git-content-links-"));
    const remoteDir = join(testDir, "remote.git");
    dataDir = join(testDir, "brain-data");
    cloneDir = join(testDir, "clone");
    serverDir = join(testDir, "server");
    for (const dir of [remoteDir, dataDir, serverDir]) mkdirSync(dir);
    await runGit(["init", "--bare", "--initial-branch=main"], remoteDir);
    gitSync = await createBrokerGitSync({
      logger: createSilentLogger(),
      dataDir,
      gitUrl: remoteDir,
      authorName: "Test",
      authorEmail: "test@example.com",
    });
    await gitSync.initialize();
    mkdirSync(local("post"));
    writeFileSync(local("post/a.md"), "The brain's post\n");
    await gitSync.commit("base");
    await gitSync.push();
    await runGit(["clone", remoteDir, cloneDir], testDir);
    await runGit(["config", "user.name", "Remote"], cloneDir);
    await runGit(["config", "user.email", "remote@test.com"], cloneDir);
  });

  afterEach(async () => {
    await gitSync.cleanup();
    rmSync(testDir, { recursive: true, force: true });
  });

  it("removes no file of the server when a folder becomes a link to one", async () => {
    writeFileSync(join(serverDir, "a.md"), "The server's own\n");
    rmSync(remote("post"), { recursive: true });
    symlinkSync(serverDir, remote("post"));
    await push("a folder replaced by a link");

    const result = await gitSync.pull();

    expect(result.files).toContain("post");
    expect(lstatSync(local("post")).isSymbolicLink()).toBe(true);
    expect(readFileSync(join(serverDir, "a.md"), "utf8")).toBe(
      "The server's own\n",
    );
    expect((await runGit(["status", "--porcelain"], dataDir)).trim()).toBe("");
  });

  it("takes a link that is gone for no removed file", async () => {
    symlinkSync(join(serverDir, "secret"), remote("leak.md"));
    await push("a link");
    await gitSync.pull();
    const checkpoint = checkpointOf(await gitSync.getReconciliationDelta());
    rmSync(remote("leak.md"));
    rmSync(remote("post/a.md"));
    await push("the link and a post removed");

    const pulled = await gitSync.pull();
    const delta = await gitSync.getReconciliationDelta(checkpoint);

    expect(existsSync(local("post/a.md"))).toBe(false);
    expect(pulled).toMatchObject({
      files: ["post/a.md"],
      deletedFiles: ["post/a.md"],
    });
    expect(delta).toMatchObject({
      files: ["post/a.md"],
      deletedFiles: ["post/a.md"],
    });
  });
});
