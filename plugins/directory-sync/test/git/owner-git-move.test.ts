import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  setDefaultTimeout,
} from "bun:test";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { TOKEN } from "./fake-github";
import {
  DEPLOYED,
  ownerBrain,
  OTHER,
  REPO,
  type OwnerBrain,
} from "./owner-brain";

// Several starts of a brain on real Git: five seconds is not enough on a busy machine.
setDefaultTimeout(30_000);

/**
 * Moving a brain to another repository, on real repositories: the current one
 * counts until the new one holds everything, and is never changed after.
 */

let brain: OwnerBrain;
afterEach(() => brain.stop());

const head = (repo: string, branch = "main"): Promise<string> =>
  brain.github.git(
    repo,
    "for-each-ref",
    "--format=%(objectname)",
    `refs/heads/${branch}`,
  );
const localHead = (): Promise<string> => brain.git("rev-parse", "HEAD");
const status = (): ReturnType<ReturnType<OwnerBrain["sync"]>["getStatus"]> =>
  brain.sync().getStatus();

/** Somebody else changes a repository. */
async function pushTo(repo: string, name: string): Promise<string> {
  const clone = join(brain.root, `clone-${Bun.randomUUIDv7()}`);
  await brain.github.git(repo, "clone", ".", clone);
  const git = (...args: string[]): Promise<string> =>
    brain.git(
      "-C",
      clone,
      "-c",
      "user.name=C",
      "-c",
      "user.email=c@x.io",
      ...args,
    );
  await Bun.write(join(clone, name), `${name}\n`);
  await git("add", "-A");
  await git("commit", "-m", name);
  await git("push", "origin", "HEAD:refs/heads/main");
  return git("rev-parse", "HEAD");
}

/** The brain syncs with this repository, and nothing is left to do. */
async function expectSyncsWith(repo: string, branch = "main"): Promise<void> {
  const name = `check-${Bun.randomUUIDv7()}.md`;
  brain.write(name, "Checked\n");
  expect(await brain.sync().commitAndPush()).toMatchObject({ pushed: true });
  expect(await head(repo, branch)).toBe(await localHead());
  const now = await status();
  expect(now).toMatchObject({ connected: true, ahead: 0, branch });
  expect(now.notSyncing).toBeUndefined();
  expect(now.moving).toBeUndefined();
}

const starts = [
  ["the repository in brain.yaml", DEPLOYED, true],
  ["a repository connected in Studio", REPO, false],
] as const;

describe.each(starts)("moving from %s", (_name, former, deployed) => {
  beforeEach(async () => {
    brain = await ownerBrain({ deployed });
    brain.write("first.md", "First\n");
    if (!deployed) await brain.connect();
    await brain.sync().commitAndPush();
    await brain.sync().pull();
    expect(await head(former)).toBe(await localHead());
  });

  it("takes everything along, and leaves the former repository as it was", async () => {
    const kept = await localHead();
    await brain.moveTo(OTHER);
    expect((await status()).moving).toMatchObject({ state: "pending" });
    await brain.sync().pull();

    expect(await head(OTHER)).toBe(kept);
    await expectSyncsWith(OTHER);
    expect(await head(former)).toBe(kept);
    // The former token is not kept any longer than it is used.
    expect(brain.saved.setting?.config.from).toBeUndefined();

    await brain.restart();
    await brain.sync().pull();
    await expectSyncsWith(OTHER);
    expect(await head(former)).toBe(kept);
  });

  it("first sends the former repository what it lacks, and takes what it has", async () => {
    await pushTo(former, "theirs.md");
    brain.write("mine.md", "Mine\n");
    await brain.moveTo(OTHER);

    // The brain takes these in before anything else changes.
    expect((await brain.sync().pull()).files).toContain("theirs.md");
    expect(await head(OTHER)).toBe("");
    await brain.sync().pull();

    expect(await head(OTHER)).toBe(await localHead());
    expect(await head(former)).toBe(await localHead());
    expect(existsSync(join(brain.checkout, "theirs.md"))).toBe(true);
    await expectSyncsWith(OTHER);
  });

  it("stays while the former repository can't be reached", async () => {
    await brain.moveTo(OTHER);
    const path = join(brain.root, "github", `${former}.git`);
    await Bun.$`mv ${path} ${path}.gone`.quiet();
    await brain
      .sync()
      .pull()
      .catch(() => undefined);
    expect(await head(OTHER)).toBe("");
    expect((await status()).moving).toMatchObject({
      state: "failed",
      reason: expect.stringContaining("current repository"),
    });

    await Bun.$`mv ${path}.gone ${path}`.quiet();
    await brain.sync().pull();
    await expectSyncsWith(OTHER);
  });

  it("stays when the new repository got content of its own, and forces nothing", async () => {
    await brain.moveTo(OTHER);
    await brain.github.git(OTHER, "symbolic-ref", "HEAD", "refs/heads/main");
    const theirs = await pushTo(OTHER, "own.md");
    brain.write("second.md", "Second\n");
    await brain.sync().pull();

    expect(await head(OTHER)).toBe(theirs);
    expect((await status()).moving).toMatchObject({
      state: "failed",
      reason: expect.stringContaining("content"),
    });
    expect(await head(former)).toBe(await localHead());
    expect(existsSync(join(brain.checkout, "own.md"))).toBe(false);
  });

  it("stays when the new repository is not private any more", async () => {
    await brain.moveTo(OTHER);
    brain.github.describe(OTHER, { private: false, visibility: "public" });
    brain.write("second.md", "Second\n");
    await brain.sync().pull();

    expect(await head(OTHER)).toBe("");
    expect((await status()).moving?.reason).toContain("not private");
    expect(JSON.stringify(await status())).not.toContain(TOKEN);
    expect(await head(former)).toBe(await localHead());
  });

  it("sends nothing to an address the checkout rewrites", async () => {
    await brain.moveTo(OTHER);
    await brain.git(
      "config",
      `url.${brain.github.host.git}/${former}.git.insteadOf`,
      `${brain.github.host.git}/${OTHER}.git`,
    );
    await brain.sync().pull();
    expect((await status()).moving?.reason).toContain("changed by hand");
    expect(await head(OTHER)).toBe("");
  });

  it("goes on after a stop between the push and the switch", async () => {
    await brain.moveTo(OTHER);
    await brain.git(
      "push",
      `${brain.github.host.git}/${OTHER}.git`,
      "HEAD:refs/heads/main",
    );
    brain.write("second.md", "Second\n");
    await brain.restart();
    await brain.sync().pull();
    await expectSyncsWith(OTHER);
  });

  it("goes on after a stop right after the switch", async () => {
    const kept = await localHead();
    const { config } = await brain.moveTo(OTHER);
    await brain.git(
      "push",
      `${brain.github.host.git}/${OTHER}.git`,
      "HEAD:refs/heads/main",
    );
    await brain.halt();
    await Bun.write(
      join(brain.checkout, ".git/rizom-owner-git.attaching.json"),
      JSON.stringify({
        repo: config.repo,
        repositoryId: config.repositoryId,
        branch: config.branch,
      }),
    );
    await brain.restart();
    brain.write("second.md", "Second\n");
    await brain.sync().pull();
    await expectSyncsWith(OTHER);
    expect(await head(former)).toBe(kept);
  });

  it("continues on the branch the owner chose", async () => {
    await brain.moveTo(OTHER, "content");
    await brain.sync().pull();
    await brain.restart();
    await expectSyncsWith(OTHER, "content");
    expect(await brain.git("branch", "--format=%(refname:short)")).toBe(
      "content",
    );
  });

  it("never falls back to the former repository while paused", async () => {
    const kept = await localHead();
    await brain.moveTo(OTHER);
    await brain.sync().pull();
    const { setting } = brain.saved;
    if (!setting) throw new Error("Nothing saved");
    brain.saved.setting = { ...setting, paused: true };
    await brain.restart();
    brain.write("second.md", "Second\n");
    expect(await brain.sync().commitAndPush()).toMatchObject({ pushed: false });
    await brain.sync().pull();

    expect((await status()).notSyncing).toMatchObject({ state: "paused" });
    expect(await head(former)).toBe(kept);
    expect(await head(OTHER)).toBe(kept);

    // Nor when what Studio saved can't be read, whatever brain.yaml names.
    brain.saved.unreadable = true;
    await brain.restart();
    await brain.sync().pull();
    expect(await head(former)).toBe(kept);
    expect((await status()).notSyncing).toMatchObject({ state: "attention" });
  });

  it("does not send to a new repository its approver may not connect any more", async () => {
    await brain.moveTo(OTHER);
    brain.people.set("owner", { admin: false, owner: false, personal: true });
    await brain.sync().pull();
    expect(await head(OTHER)).toBe("");
    const now = await status();
    expect((now.moving ?? now.notSyncing)?.reason).toContain(
      "no longer an active Admin",
    );
  });

  it("can move again", async () => {
    await brain.moveTo(OTHER);
    await brain.sync().pull();
    await expectSyncsWith(OTHER);
    const left = await head(OTHER);
    await brain.restart([OTHER, "example/third"]);
    await brain.moveTo("example/third");
    await brain.sync().pull();
    await expectSyncsWith("example/third");
    expect(await head(OTHER)).toBe(left);
  });
});

describe("a brain with a repository in brain.yaml", () => {
  beforeEach(async () => {
    brain = await ownerBrain({ deployed: true });
    brain.write("notes/first.md", "First\n");
    await brain.sync().commitAndPush();
    await brain.sync().pull();
  });

  it("stays with it until something is connected, whatever can't be read", async () => {
    await expectSyncsWith(DEPLOYED);
    brain.saved.unreadable = true;
    await brain.restart();
    await expectSyncsWith(DEPLOYED);
    expect(brain.github.requests).toEqual([]);
  });

  it("goes on with it while the move is paused, or after it is cancelled", async () => {
    const setting = await brain.moveTo(OTHER);
    brain.saved.setting = { ...setting, paused: true };
    await brain.sync().pull();
    expect((await status()).moving).toMatchObject({ state: "paused" });
    expect(await head(OTHER)).toBe("");
    brain.saved.setting = null;
    await brain.sync().pull();
    await expectSyncsWith(DEPLOYED);
    expect(await head(OTHER)).toBe("");
  });

  it("goes back to it on disconnect, and sends what changed since", async () => {
    await brain.moveTo(OTHER, "content");
    await brain.sync().pull();
    await expectSyncsWith(OTHER, "content");
    const left = await head(OTHER, "content");
    await pushTo(DEPLOYED, "theirs.md");
    brain.saved.setting = null;
    await brain.sync().pull();

    expect(existsSync(join(brain.checkout, "theirs.md"))).toBe(true);
    expect(await head(DEPLOYED)).toBe(await localHead());
    await expectSyncsWith(DEPLOYED);
    await brain.restart();
    await expectSyncsWith(DEPLOYED);
    expect(await head(OTHER, "content")).toBe(left);
  });

  it("does not go back to one that still holds purged entries", async () => {
    await brain.moveTo(OTHER);
    await brain.sync().pull();
    const kept = await head(DEPLOYED);
    await brain.git("rm", "notes/first.md");
    brain.write("kept.md", "Kept\n");
    await brain.sync().commitAndPush();
    const purged = await brain.sync().purgeDeletedHistory({
      directories: ["notes/"],
      deletedBefore: Date.now() + 60_000,
    });
    expect(purged.purged).toEqual(["notes/first.md"]);
    brain.saved.setting = null;
    const refused = await brain.sync().pull().catch(String);

    expect(refused).toContain("both hold content");
    expect(await head(DEPLOYED)).toBe(kept);
    expect(await brain.git("log", "--format=%H", "--", "notes/first.md")).toBe(
      "",
    );
    expect(existsSync(join(brain.checkout, "notes/first.md"))).toBe(false);
  });

  it("does not take the former content back when a moved checkout is lost", async () => {
    await brain.moveTo(OTHER);
    await brain.sync().pull();
    const kept = await head(DEPLOYED);
    await brain.halt();
    rmSync(join(brain.checkout, ".git"), { recursive: true });
    brain.write("notes/first.md", "Changed since\n");
    await brain.restart();
    await brain
      .sync()
      .pull()
      .catch(() => undefined);

    expect(readFileSync(join(brain.checkout, "notes/first.md"), "utf8")).toBe(
      "Changed since\n",
    );
    expect(await head(DEPLOYED)).toBe(kept);
    expect((await status()).notSyncing).toBeDefined();
  });

  it("can't be moved where the operator closed it", async () => {
    await brain.moveTo(OTHER);
    await brain.restart(false);
    await brain.sync().pull();
    await expectSyncsWith(DEPLOYED);
    expect(await head(OTHER)).toBe("");
  });
});
