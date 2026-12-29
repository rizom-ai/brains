import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createSilentLogger } from "@brains/test-utils";
import { startGitBrokerHost } from "../../src/lib/broker/host";
import { bindingName } from "../../src/lib/owner-git-policy";
import { TOKEN } from "./fake-github";
import {
  DEPLOYED,
  ownerBrain,
  OTHER,
  REPO,
  type OwnerBrain,
} from "./owner-brain";

/**
 * The broker of a brain whose operator lets Studio connect a repository, on
 * real repositories: what it sends where, and when it sends nothing.
 */

let brain: OwnerBrain;
beforeEach(async () => {
  brain = await ownerBrain();
});
afterEach(() => brain.stop());

/** The commit the repository's branch is on; empty while it has none. */
const remoteHead = (repo = REPO, branch = "main"): Promise<string> =>
  brain.github.git(
    repo,
    "for-each-ref",
    "--format=%(objectname)",
    `refs/heads/${branch}`,
  );
const localHead = (): Promise<string> => brain.git("rev-parse", "HEAD");

async function connected(): Promise<void> {
  brain.write("first.md", "First\n");
  await brain.connect();
  await brain.sync().pull();
  expect(await remoteHead()).toBe(await localHead());
}

/** The broker says nothing is wrong. */
async function expectSyncing(): Promise<void> {
  const status = await brain.sync().getStatus();
  expect(status).toMatchObject({ connected: true, ahead: 0 });
  expect(status.notSyncing).toBeUndefined();
}

describe("connecting while the brain runs", () => {
  it("keeps local history until something is connected", async () => {
    brain.write("first.md", "First\n");
    expect(await brain.sync().commitAndPush()).toMatchObject({ pushed: false });
    await brain.sync().pull();

    expect(await brain.git("log", "--format=%s", "--", "first.md")).not.toBe(
      "",
    );
    const status = await brain.sync().getStatus();
    expect(status.remote).toBeUndefined();
    expect(status.notSyncing).toBeUndefined();
    expect(brain.github.requests).toEqual([]);
  });

  it("pushes the history kept so far to the empty repository, without a restart", async () => {
    brain.write("first.md", "First\n");
    await brain.sync().commitAndPush();
    const kept = await localHead();
    await brain.connect();
    expect(await brain.sync().getStatus()).toMatchObject({
      connected: false,
      notSyncing: { state: "pending" },
    });

    // An edit alone does not start the repository; the sync does.
    expect(await brain.sync().commitAndPush()).toMatchObject({ pushed: false });
    expect(await remoteHead()).toBe("");
    await brain.sync().pull();

    expect(await remoteHead()).toBe(kept);
    await expectSyncing();
    brain.write("second.md", "Second\n");
    expect(await brain.sync().commitAndPush()).toMatchObject({ pushed: true });
    expect(await remoteHead()).toBe(await localHead());
  });

  it("carries the history to the branch the owner chose", async () => {
    brain.write("first.md", "First\n");
    await brain.sync().commitAndPush();
    const kept = await localHead();
    await brain.connect(REPO, "content");
    await brain.sync().pull();

    expect(await remoteHead(REPO, "content")).toBe(kept);
    expect((await brain.sync().getStatus()).branch).toBe("content");
    await brain.restart();
    await expectSyncing();
  });

  it("brings in what a collaborator pushed", async () => {
    await connected();
    const clone = join(brain.root, "clone");
    await brain.github.git(REPO, "clone", ".", clone);
    writeFileSync(join(clone, "theirs.md"), "Theirs\n");
    const inClone = (...args: string[]): Promise<string> =>
      brain.git(
        "-C",
        clone,
        "-c",
        "user.name=C",
        "-c",
        "user.email=c@x.io",
        ...args,
      );
    await inClone("add", "-A");
    await inClone("commit", "-m", "theirs");
    await inClone("push", "origin", "main");
    brain.write("mine.md", "Mine\n");

    expect((await brain.sync().pull()).files).toContain("theirs.md");
    // What was only here goes along with the same sync.
    expect(await remoteHead()).toBe(await localHead());
  });

  it("keeps the token out of the checkout, the status and the answers", async () => {
    await connected();
    brain.github.reachable = false;
    const failure = await brain.sync().pull().catch(String);
    const seen = [
      failure,
      JSON.stringify(await brain.sync().getStatus()),
      ...["config", bindingName].map((name) =>
        readFileSync(join(brain.checkout, ".git", name), "utf8"),
      ),
    ].join("\n");
    expect(seen).toContain("GitHub could not be reached");
    expect(seen).not.toContain(TOKEN);
  });

  it("sends nothing to a repository that got content since it was checked", async () => {
    brain.write("first.md", "First\n");
    await brain.connect();
    const tree = await brain.github.git(REPO, "write-tree");
    const theirs = await brain.github.git(
      REPO,
      "-c",
      "user.name=C",
      "-c",
      "user.email=c@x.io",
      "commit-tree",
      tree,
      "-m",
      "theirs",
    );
    await brain.github.git(REPO, "update-ref", "refs/heads/main", theirs);

    expect(await brain.sync().pull().catch(String)).toContain(
      "content this brain did not put there",
    );
    expect(await remoteHead()).toBe(theirs);
    expect(readFileSync(join(brain.checkout, "first.md"), "utf8")).toBe(
      "First\n",
    );
    expect(await brain.sync().getStatus()).toMatchObject({
      connected: false,
      notSyncing: { state: "failed" },
    });
    // Another branch counts as content too.
    await brain.github.git(REPO, "update-ref", "-d", "refs/heads/main");
    await brain.github.git(REPO, "update-ref", "refs/heads/old", theirs);
    expect(await brain.sync().pull().catch(String)).toContain("not empty");
    expect(await remoteHead()).toBe("");

    // Nothing was reached, so another repository can still be chosen.
    await brain.connect(OTHER);
    await brain.sync().pull();
    expect(await remoteHead(OTHER)).toBe(await localHead());
    await expectSyncing();
  });

  it("finds its own history after a crash between the push and the note of it", async () => {
    brain.write("first.md", "First\n");
    await brain.connect();
    // As the push left things: landed, and the checkout still attaching.
    brain.github.reachable = false;
    await brain.sync().pull().catch(String);
    brain.github.reachable = true;
    const url = await brain.git("remote", "get-url", "origin");
    await brain.git("push", url, "main");
    await brain.restart();
    brain.write("second.md", "Second\n");
    await brain.sync().pull();

    expect(await remoteHead()).toBe(await localHead());
    await expectSyncing();
  });
});

describe("a transfer that fails", () => {
  it("leaves the commits here, says why, and the next sync finishes it", async () => {
    await connected();
    const hook = join(brain.root, "github", `${REPO}.git`, "hooks/pre-receive");
    writeFileSync(hook, "#!/bin/sh\nexit 1\n");
    chmodSync(hook, 0o755);
    const before = await remoteHead();
    brain.write("second.md", "Second\n");

    expect(await brain.sync().commitAndPush()).toMatchObject({
      pushed: false,
      checkpoint: { lastReconciledGitHead: await localHead() },
    });
    expect(await localHead()).not.toBe(before);
    expect(await brain.sync().getStatus()).toMatchObject({
      ahead: 1,
      notSyncing: {
        state: "failed",
        reason: expect.stringContaining("GitHub refused the push"),
      },
    });

    writeFileSync(hook, "#!/bin/sh\nexit 0\n");
    await brain.sync().pull();
    expect(await remoteHead()).toBe(await localHead());
    await expectSyncing();
  });

  it("refuses a branch that was replaced with another history, and forces nothing", async () => {
    await connected();
    const mine = await localHead();
    const other = await brain.git(
      "commit-tree",
      "HEAD^{tree}",
      "-m",
      "unrelated",
    );
    await brain.github.git(REPO, "fetch", brain.checkout, "main");
    await brain.git(
      "push",
      "--force",
      join(brain.root, "github", `${REPO}.git`),
      `${other}:refs/heads/main`,
    );

    expect(await brain.sync().pull().catch(String)).toContain(
      "replaced with another history",
    );
    brain.write("second.md", "Second\n");
    expect(await brain.sync().commitAndPush()).toMatchObject({ pushed: false });
    expect(await remoteHead()).toBe(other);
    expect(await brain.git("merge-base", "HEAD", mine)).toBe(mine);

    await brain.github.git(REPO, "update-ref", "refs/heads/main", mine);
    await brain.sync().pull();
    expect(await remoteHead()).toBe(await localHead());
    await expectSyncing();
  });

  it("refuses a repository that is no longer the private one that was approved", async () => {
    await connected();
    brain.write("second.md", "Second\n");
    const before = await remoteHead();
    const original = {
      id: brain.github.id(REPO),
      private: true,
      visibility: "private",
      archived: false,
      fork: false,
      full_name: REPO,
      permissions: { push: true },
    };
    for (const [change, reason] of [
      [{ private: false, visibility: "public" }, "not private"],
      [{ archived: true }, "archived"],
      [{ fork: true }, "fork"],
      [{ permissions: { push: false } }, "cannot write"],
      [{ full_name: "example/renamed" }, "another name"],
      [{ id: 4242 }, "Another repository now has this name"],
    ] as const) {
      brain.github.describe(REPO, { ...original, ...change });
      expect(await brain.sync().pull().catch(String)).toContain(reason);
      await brain.sync().commitAndPush();
      expect(await remoteHead()).toBe(before);
    }
    brain.github.describe(REPO, original);
    await brain.sync().pull();
    await expectSyncing();
  });

  it("refuses an address that was changed in the checkout", async () => {
    await connected();
    await brain.github.create(OTHER);
    await brain.git(
      "remote",
      "set-url",
      "--push",
      "origin",
      `${brain.github.host.git}/${OTHER}.git`,
    );
    brain.write("second.md", "Second\n");
    expect(await brain.sync().pull().catch(String)).toContain(
      "changed by hand",
    );
    expect(await remoteHead(OTHER)).toBe("");
  });
});

describe("stopping", () => {
  it("pauses and resumes from the next operation on, and commits meanwhile", async () => {
    await connected();
    const setting = brain.saved.setting;
    if (!setting) throw new Error("Nothing is connected");
    const before = await remoteHead();
    const asked = brain.github.requests.length;
    brain.saved.setting = { ...setting, paused: true };
    brain.write("second.md", "Second\n");
    expect(await brain.sync().commitAndPush()).toMatchObject({ pushed: false });
    await brain.sync().pull();

    expect(await remoteHead()).toBe(before);
    expect(brain.github.requests).toHaveLength(asked);
    expect(await brain.sync().getStatus()).toMatchObject({
      ahead: 1,
      notSyncing: { state: "paused" },
    });

    // With a new token, which holds from the next transfer on too.
    brain.saved.setting = {
      ...setting,
      config: { ...setting.config, token: "rotated" },
    };
    expect(await brain.sync().pull().catch(String)).toContain(
      "did not accept the token",
    );
    brain.saved.setting = setting;
    await brain.sync().pull();
    expect(await remoteHead()).toBe(await localHead());
    await expectSyncing();
  });

  it.each(["pause", "disconnect"])(
    "a %s wins over a transfer that is being prepared",
    async (how) => {
      await connected();
      const setting = brain.saved.setting;
      if (!setting) throw new Error("Nothing is connected");
      const before = await remoteHead();
      brain.write("second.md", "Second\n");
      brain.github.onRequest = (): void => {
        brain.saved.setting =
          how === "pause" ? { ...setting, paused: true } : null;
      };
      await brain.sync().commitAndPush();
      expect(await remoteHead()).toBe(before);
      brain.saved.setting = setting;
      // No failure: it was stopped, and what it held is committed here.
      await brain.sync().pull();
      expect(await remoteHead()).toBe(before);
      expect(await brain.git("status", "--porcelain")).toBe("");
    },
  );

  it("keeps both copies on disconnect, and goes on with the same repository later", async () => {
    await connected();
    const setting = brain.saved.setting;
    const before = await remoteHead();
    brain.saved.setting = null;
    brain.write("second.md", "Second\n");
    await brain.sync().commitAndPush();
    await brain.restart();
    await brain.sync().pull();

    expect(await remoteHead()).toBe(before);
    const status = await brain.sync().getStatus();
    expect(status.remote).toBeUndefined();
    expect(status.notSyncing).toBeUndefined();
    expect(readFileSync(join(brain.checkout, "first.md"), "utf8")).toBe(
      "First\n",
    );

    brain.saved.setting = setting;
    await brain.sync().pull();
    expect(await remoteHead()).toBe(await localHead());
    await expectSyncing();
  });

  it("lets go of a disconnected repository when deleted entries leave the history", async () => {
    brain.write("notes/gone.md", "Gone\n");
    await connected();
    brain.saved.setting = null;
    await brain.git("rm", "notes/gone.md");
    brain.write("kept.md", "Kept\n");
    await brain.sync().commitAndPush();
    const purge = {
      directories: ["notes/"],
      deletedBefore: Date.now() + 60_000,
    };
    expect((await brain.sync().purgeDeletedHistory(purge)).purged).toEqual([
      "notes/gone.md",
    ]);
    expect(await brain.git("log", "--format=%H", "--", "notes/gone.md")).toBe(
      "",
    );
    expect(existsSync(join(brain.checkout, ".git", bindingName))).toBe(false);

    await brain.connect(OTHER);
    await brain.sync().pull();
    expect(await remoteHead(OTHER)).toBe(await localHead());
  });

  it("keeps deleted entries while a repository that still holds them can't be reached", async () => {
    brain.write("notes/gone.md", "Gone\n");
    await connected();
    const setting = brain.saved.setting;
    if (!setting) throw new Error("Nothing is connected");
    brain.saved.setting = { ...setting, paused: true };
    await brain.git("rm", "notes/gone.md");
    await brain.sync().commitAndPush();
    const purge = {
      directories: ["notes/"],
      deletedBefore: Date.now() + 60_000,
    };
    expect(await brain.sync().purgeDeletedHistory(purge)).toMatchObject({
      purged: [],
    });

    brain.saved.setting = setting;
    await brain.sync().pull();
    expect((await brain.sync().purgeDeletedHistory(purge)).purged).toEqual([
      "notes/gone.md",
    ]);
    expect(
      await brain.github.git(
        REPO,
        "log",
        "main",
        "--format=%H",
        "--",
        "notes/gone.md",
      ),
    ).toBe("");
  });
});

describe("a saved connection that can't be used", () => {
  const cases: Array<[string, () => Promise<void>, string]> = [
    [
      "can't be read",
      async (): Promise<void> => {
        brain.saved.unreadable = true;
      },
      "could not be read",
    ],
    [
      "names a repository the operator no longer approves",
      async (): Promise<void> => {
        await brain.restart([OTHER]);
      },
      "no longer approves",
    ],
    [
      "names another repository than the checkout belongs to",
      async (): Promise<void> => {
        await brain.connect(OTHER);
      },
      "belongs to another Git repository",
    ],
  ];
  it.each(cases)(
    "%s: says so, commits here and transfers nothing",
    async (_, spoil, reason) => {
      await connected();
      const before = await remoteHead();
      await spoil();
      const asked = brain.github.requests.length;
      brain.write("second.md", "Second\n");
      expect(await brain.sync().commitAndPush()).toMatchObject({
        pushed: false,
      });
      // The checkout is still the brain's own at its next start.
      await brain.restart(
        reason === "no longer approves" ? [OTHER] : undefined,
      );
      brain.write("third.md", "Third\n");
      await brain.sync().pull();

      expect(await brain.git("log", "--format=%H", "--", "second.md")).not.toBe(
        "",
      );
      expect(await brain.git("log", "--format=%H", "--", "third.md")).not.toBe(
        "",
      );
      expect(existsSync(join(brain.checkout, ".git", bindingName))).toBe(true);
      expect(await remoteHead()).toBe(before);
      expect(brain.github.requests).toHaveLength(asked);
      const status = await brain.sync().getStatus();
      expect(status.notSyncing).toEqual({
        state: "attention",
        reason: expect.stringContaining(reason),
      });
      expect(JSON.stringify(status)).not.toContain(TOKEN);
    },
  );

  it("goes on by itself once it can be read again", async () => {
    await connected();
    brain.saved.unreadable = true;
    brain.write("second.md", "Second\n");
    await brain.sync().pull();
    brain.saved.unreadable = false;
    await brain.sync().pull();
    expect(await remoteHead()).toBe(await localHead());
    await expectSyncing();
  });

  it("logs the reason once, without the token", async () => {
    const lines: string[] = [];
    const record = (message: string, ...details: unknown[]): void => {
      lines.push(`${message} ${JSON.stringify(details)}`);
    };
    await brain.stop();
    brain = await ownerBrain({
      logger: Object.assign(createSilentLogger(), {
        child: () => Object.assign(createSilentLogger(), { warn: record }),
      }),
    });
    brain.saved.unreadable = true;
    await brain.sync().pull();
    await brain.sync().pull();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("could not be read");
    expect(lines[0]).not.toContain(TOKEN);
  });
});

describe("the operator's configuration", () => {
  it.each([
    ["an empty list", { repositories: [] }],
    ["no list", {}],
    ["a malformed name", { repositories: ["https://github.com/a/b"] }],
  ])("does not start the broker with %s", async (_, ownerGit) => {
    await brain.sync().cleanup();
    const started = await startGitBrokerHost({
      socketPath: join(brain.root, "other", "git-broker.sock"),
      cwd: brain.root,
      dataDir: "./brain-data",
      pluginConfig: { ownerGit },
      readOwnerGit: async () => null,
      logger: createSilentLogger(),
    }).catch(String);
    expect(started).toContain("repositories");
  });

  it("never asks what Studio saved for a repository from brain.yaml", async () => {
    await brain.stop();
    brain = await ownerBrain({ deployed: true });
    // Even with a connection an earlier configuration left behind.
    await brain.connect();
    brain.write("first.md", "First\n");
    expect(await brain.sync().commitAndPush()).toMatchObject({ pushed: true });
    await brain.sync().pull();

    expect(brain.reads()).toBe(0);
    expect(brain.github.requests).toEqual([]);
    expect(await remoteHead()).toBe("");
    expect(await remoteHead(DEPLOYED)).toBe(await localHead());
    const status = await brain.sync().getStatus();
    expect(status).toMatchObject({ connected: true, ahead: 0 });
    expect(status.notSyncing).toBeUndefined();
  });
});
