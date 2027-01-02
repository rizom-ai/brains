import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSilentLogger } from "@brains/test-utils";
import type { IGitSync } from "../../src/types";
import { createBrokerGitSync } from "./broker-git-sync";
import { runGit } from "./real-git";

/**
 * A pull makes commits of its own: what it merged, and what somebody put in
 * the content folder. No export follows them, so the sync that made them
 * takes them to the repository.
 */

let scratch: string;
let remote: string;
let content: string;
let clone: string;
let gitSync: IGitSync;

const put = (dir: string, name: string, text: string): Promise<void> =>
  writeFile(join(dir, name), text);
const inRemote = (name: string): Promise<string> =>
  runGit(["show", `main:${name}`], remote);
async function colleaguePushes(name: string, text: string): Promise<void> {
  await put(clone, name, text);
  await runGit(["add", "-A"], clone);
  await runGit(["commit", "-m", name], clone);
  await runGit(["push"], clone);
}

beforeEach(async () => {
  scratch = await mkdtemp(join(tmpdir(), "pull-pushes-"));
  remote = join(scratch, "remote.git");
  content = join(scratch, "content");
  clone = join(scratch, "clone");
  await mkdir(content);
  await runGit(["init", "--bare", "--initial-branch=main", remote], scratch);
  gitSync = await createBrokerGitSync({
    logger: createSilentLogger(),
    dataDir: content,
    gitUrl: remote,
    authorName: "Brain",
    authorEmail: "brain@example.com",
  });
  await gitSync.initialize();
  await put(content, "plan.md", "First.\n\nSecond.\n\nThird.\n");
  await gitSync.commit("plan");
  await gitSync.push();
  await runGit(["clone", remote, clone], scratch);
  await runGit(["config", "user.name", "Ann"], clone);
  await runGit(["config", "user.email", "ann@example.com"], clone);
});

afterEach(async () => {
  await gitSync.cleanup();
  await rm(scratch, { recursive: true, force: true });
});

describe("a pull", () => {
  it("pushes what it merged", async () => {
    await put(
      content,
      "plan.md",
      "First, by the brain.\n\nSecond.\n\nThird.\n",
    );
    await gitSync.commit("the brain's export");
    await colleaguePushes("plan.md", "First.\n\nSecond.\n\nThird, by Ann.\n");

    await gitSync.pull();

    expect(await inRemote("plan.md")).toBe(
      "First, by the brain.\n\nSecond.\n\nThird, by Ann.\n",
    );
    expect(await gitSync.getStatus()).toMatchObject({ ahead: 0, behind: 0 });
  });

  it("pushes a file somebody put in the content folder", async () => {
    await put(content, "by-hand.md", "By hand.\n");

    await gitSync.pull();

    expect(await inRemote("by-hand.md")).toBe("By hand.\n");
  });

  it("brings the other side's work in when its push is refused, and says so", async () => {
    await colleaguePushes("theirs.md", "By Ann.\n");
    // Takes no commit from now on, however small.
    await runGit(["config", "receive.maxInputSize", "1"], remote);
    await put(content, "by-hand.md", "By hand.\n");

    const pulled = await gitSync.pull();

    expect(pulled.files).toContain("theirs.md");
    expect(await readFile(join(content, "theirs.md"), "utf8")).toBe(
      "By Ann.\n",
    );
    const refused = await gitSync.getStatus();
    expect(refused.ahead).toBeGreaterThan(0);
    expect(refused.notSyncing).toMatchObject({
      state: "failed",
      reason: expect.stringContaining("Changes stay on this server"),
    });

    await runGit(["config", "--unset", "receive.maxInputSize"], remote);
    await gitSync.pull();

    expect(await inRemote("by-hand.md")).toBe("By hand.\n");
    // Over, also once a change waits for its own push.
    await put(content, "later.md", "Later.\n");
    await gitSync.commit("later");
    const working = await gitSync.getStatus();
    expect(working.ahead).toBe(1);
    expect(working.notSyncing).toBeUndefined();
  });
});
