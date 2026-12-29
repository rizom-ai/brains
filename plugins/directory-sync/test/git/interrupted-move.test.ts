import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSilentLogger } from "@brains/test-utils";
import { CheckoutOperationExecutor } from "../../src/lib/broker/checkout-executor";
import { repositoryInUse } from "../../src/lib/broker/owner-remote";
import type {
  OwnerGitAccount,
  OwnerGitTarget,
} from "../../src/lib/owner-git-policy";
import { fakeGitHub, TOKEN, type FakeGitHub } from "./fake-github";
import { ownerPerson } from "./owner-brain";
import { runGit } from "./real-git";

/**
 * A move, and the way back, with the brain stopped after each of its Git
 * calls: the next start finishes it, and nothing is lost or sent elsewhere.
 */

const FROM = "operator/content";
const TO = "example/notes";
/** The rounds mostly wait for Git, so several run side by side. */
const SIDE_BY_SIDE = 8;

let root: string;
const path = process.env["PATH"] ?? "";

/**
 * A Git that dies once a round has made the calls it may make, as the brain
 * does when its process stops there. The round is the one it is called in.
 */
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "interrupted-move-"));
  const git = Bun.which("git");
  if (!git) throw new Error("No git");
  const bin = join(root, "bin");
  mkdirSync(bin);
  writeFileSync(
    join(bin, "git"),
    `#!/bin/sh
if [ -f ../limit ]; then
  printf x >> ../calls
  if [ "$(wc -c < ../calls)" -gt "$(cat ../limit)" ]; then
    echo "stopped here" >&2
    exit 1
  fi
fi
exec "${git}" "$@"
`,
  );
  chmodSync(join(bin, "git"), 0o755);
  process.env["PATH"] = `${bin}:${path}`;
});
afterEach(() => {
  process.env["PATH"] = path;
  rmSync(root, { recursive: true, force: true });
});

/** One brain with its repositories, and what Studio saved. */
interface Round {
  github: FakeGitHub;
  dir: string;
  saved: OwnerGitAccount | null;
  write(name: string): void;
  target(repo: string, branch?: string): OwnerGitTarget;
  head(repo: string, branch?: string): Promise<string>;
  /** Start the brain, and sync it. */
  sync(): Promise<CheckoutOperationExecutor>;
}

async function round(name: string, deployed: boolean): Promise<Round> {
  const home = join(root, name);
  const dir = join(home, "content");
  mkdirSync(dir, { recursive: true });
  const github = fakeGitHub(home);
  await github.create(FROM);
  await github.create(TO);
  const remoteUrl = deployed ? `${github.host.git}/${FROM}.git` : "";
  const brain: Round = {
    github,
    dir,
    saved: null,
    write: (file) => writeFileSync(join(dir, file), file),
    target: (repo, branch = "main") => ({
      repo,
      branch,
      repositoryId: github.id(repo),
    }),
    head: (repo, branch = "main") =>
      github.git(
        repo,
        "for-each-ref",
        "--format=%(objectname)",
        `refs/heads/${branch}`,
      ),
    sync: async (): Promise<CheckoutOperationExecutor> => {
      const checkout = new CheckoutOperationExecutor({
        dataDir: dir,
        timeoutMs: 5000,
        logger: createSilentLogger(),
        branch: "main",
        remoteUrl,
        remoteFingerprint: "a".repeat(64),
        authorName: "Brain",
        authorEmail: "brain@localhost",
        repositoryInUse: repositoryInUse({
          dataDir: dir,
          branch: "main",
          deployed: deployed ? remoteUrl : undefined,
          policy: { repositories: [FROM, TO] },
          state: {
            read: async () =>
              brain.saved && {
                config: brain.saved,
                paused: false,
                revision: 1,
              },
            lapse: async (): Promise<void> => {},
            settled: async ({ config }): Promise<void> => {
              const { from: _from, ...rest } = config;
              brain.saved = { ...rest, moved: true };
            },
            person: async () => ownerPerson,
          },
          github: github.host,
          logger: createSilentLogger(),
        }),
      });
      await checkout.execute({ name: "initialize" });
      await checkout.execute({ name: "pull" });
      return checkout;
    },
  };
  brain.write("note.md");
  return brain;
}

const account = (target: OwnerGitTarget): OwnerGitAccount => ({
  ...target,
  interval: 5,
  token: TOKEN,
  approval: { by: "owner" },
});

/** The brain syncs with this repository only, and lost nothing. */
async function expectWith(
  brain: Round,
  repo: string,
  branch: string,
): Promise<void> {
  const checkout = await brain.sync();
  const other = (): Promise<string> =>
    repo === TO ? brain.head(FROM) : brain.head(TO, "content");
  const left = await other();
  expect(left).not.toBe("");
  brain.write("after.md");
  await checkout.execute({ name: "commit-and-push" });
  expect(await checkout.execute({ name: "get-status" })).toMatchObject({
    branch,
    connected: true,
    ahead: 0,
  });
  const now = (await runGit(["rev-parse", "HEAD"], brain.dir)).trim();
  expect(await brain.head(repo, branch)).toBe(now);
  expect(await other()).toBe(left);
  const files = await runGit(["ls-tree", "--name-only", "HEAD"], brain.dir);
  expect(files.trim().split("\n")).toEqual([
    "after.md",
    "note.md",
    "second.md",
  ]);
}

/** Run the work once in full, and then stopped after each of its calls. */
async function atEveryCall(
  deployed: boolean,
  prepare: (brain: Round) => Promise<void>,
  check: (brain: Round) => Promise<void>,
): Promise<number> {
  /** How many calls it made, when it was allowed this many. */
  const run = async (name: string, limit: number): Promise<number> => {
    const brain = await round(name, deployed);
    try {
      await prepare(brain);
      const home = join(root, name);
      writeFileSync(join(home, "calls"), "");
      writeFileSync(join(home, "limit"), String(limit));
      const stopped = await brain.sync().then(
        () => false,
        () => true,
      );
      rmSync(join(home, "limit"));
      const calls = readFileSync(join(home, "calls"), "utf8").length;
      if (calls <= limit) expect(stopped).toBe(false);
      await check(brain).catch((cause: unknown) => {
        throw new Error(`Stopped after ${limit} calls`, { cause });
      });
      return calls;
    } finally {
      await brain.github.stop();
    }
  };
  const calls = await run("whole", 10_000);
  const limits = Array.from({ length: calls }, (_, limit) => limit);
  await Promise.all(
    Array.from({ length: SIDE_BY_SIDE }, async (_, lane) => {
      for (const limit of limits.filter((n) => n % SIDE_BY_SIDE === lane))
        await run(`stopped-${limit}`, limit);
    }),
  );
  return calls;
}

describe("moving to another repository, stopped on the way", () => {
  it.each([
    ["brain.yaml", true],
    ["Studio", false],
  ])(
    "leaves the one from %s only once the new one has everything",
    async (_name, deployed) => {
      const calls = await atEveryCall(
        deployed,
        async (brain) => {
          if (!deployed) brain.saved = account(brain.target(FROM));
          await brain.sync();
          brain.write("second.md");
          brain.saved = {
            ...account(brain.target(TO, "content")),
            ...(!deployed && {
              from: { ...brain.target(FROM), token: TOKEN },
            }),
          };
        },
        (brain) => expectWith(brain, TO, "content"),
      );
      expect(calls).toBeGreaterThan(20);
    },
    120_000,
  );

  it("goes back to the one from brain.yaml", async () => {
    await atEveryCall(
      true,
      async (brain) => {
        await brain.sync();
        brain.saved = account(brain.target(TO, "content"));
        await brain.sync();
        brain.write("second.md");
        brain.saved = null;
      },
      (brain) => expectWith(brain, FROM, "main"),
    );
  }, 120_000);
});
