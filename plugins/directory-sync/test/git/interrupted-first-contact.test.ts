import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSilentLogger } from "@brains/test-utils";
import { CheckoutOperationExecutor } from "../../src/lib/broker/checkout-executor";
import { repositoryInUse } from "../../src/lib/broker/owner-remote";
import {
  bindingName,
  checkoutTarget,
  type OwnerGitAccount,
} from "../../src/lib/owner-git-policy";
import { ownerPerson } from "./owner-brain";
import { fakeGitHub, TOKEN, type FakeGitHub } from "./fake-github";
import { runGit } from "./real-git";

/** Which Git call the process dies at: from its first to past its last. */
const upTo = (length: number): number[] =>
  Array.from({ length }, (_, calls) => calls);
const crashes = upTo(14);

let root: string;
let dataDir: string;
const path = process.env["PATH"] ?? "";

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "interrupted-first-contact-"));
  dataDir = join(root, "content");
  await mkdir(dataDir);
  await writeFile(join(dataDir, "note.md"), "keep this");
});

afterEach(async () => {
  process.env["PATH"] = path;
  await rm(root, { recursive: true, force: true });
});

/**
 * Run `work` with a Git that dies after `calls` calls, as the brain does
 * when its process stops there: nothing after that call happens.
 */
async function dyingAfter(
  calls: number,
  work: () => Promise<unknown>,
): Promise<void> {
  const bin = join(root, "bin");
  const git = Bun.which("git", { PATH: path });
  if (!git) throw new Error("No git");
  await mkdir(bin, { recursive: true });
  await writeFile(join(root, "calls"), "");
  await writeFile(
    join(bin, "git"),
    `#!/bin/sh
printf x >> "${root}/calls"
if [ "$(wc -c < "${root}/calls")" -gt ${calls} ]; then
  echo "stopped here" >&2
  exit 1
fi
exec "${git}" "$@"
`,
  );
  await chmod(join(bin, "git"), 0o755);
  process.env["PATH"] = `${bin}:${path}`;
  await work().catch(() => undefined);
  process.env["PATH"] = path;
}

const base = (): {
  dataDir: string;
  timeoutMs: number;
  logger: ReturnType<typeof createSilentLogger>;
} => ({ dataDir, timeoutMs: 5000, logger: createSilentLogger() });

/** Start a brain connected to the repository in Studio, and sync it. */
async function syncOwner(
  github: FakeGitHub,
  repo = "example/notes",
  branch = "content",
): Promise<CheckoutOperationExecutor> {
  const config: OwnerGitAccount = {
    repo,
    branch,
    repositoryId: github.id(repo),
    interval: 5,
    token: TOKEN,
    approval: { by: "owner" },
  };
  const checkout = new CheckoutOperationExecutor({
    ...base(),
    branch: "main",
    remoteUrl: "",
    remoteFingerprint: "local",
    authorName: "Brain",
    authorEmail: "brain@localhost",
    repositoryInUse: repositoryInUse({
      dataDir,
      branch: "main",
      deployed: undefined,
      policy: { repositories: [repo] },
      state: {
        read: async () => ({ config, paused: false, revision: 1 }),
        lapse: async (): Promise<void> => {},
        settled: async (): Promise<void> => {},
        person: async () => ownerPerson,
      },
      github: github.host,
      logger: createSilentLogger(),
    }),
  });
  await checkout.execute({ name: "initialize" });
  await checkout.execute({ name: "pull" });
  return checkout;
}

async function connect(
  remoteUrl: string,
  whenBothHaveContent?: "keep-brain",
): Promise<CheckoutOperationExecutor> {
  const checkout = new CheckoutOperationExecutor({
    ...base(),
    branch: "main",
    remoteUrl,
    remoteFingerprint: "remote",
    authorName: "Brain",
    authorEmail: "brain@localhost",
    ...(whenBothHaveContent ? { whenBothHaveContent } : {}),
  });
  await checkout.execute({ name: "initialize" });
  return checkout;
}

describe("attaching a repository from Studio, stopped on the way", () => {
  let github: FakeGitHub;
  beforeEach(async () => {
    github = fakeGitHub(root);
    await github.create("example/notes");
  });
  afterEach(() => github.stop());

  it.each(upTo(48))(
    "is finished by the next start when it stopped after %i Git calls",
    async (calls) => {
      await connect("");
      const kept = (await runGit(["rev-parse", "HEAD"], dataDir)).trim();
      await dyingAfter(calls, () => syncOwner(github));

      const checkout = await syncOwner(github);

      expect(await checkoutTarget(dataDir)).toEqual({
        repo: "example/notes",
        branch: "content",
        repositoryId: github.id("example/notes"),
      });
      expect(await readFile(join(dataDir, "note.md"), "utf8")).toBe(
        "keep this",
      );
      expect(existsSync(join(dataDir, ".git", bindingName))).toBe(true);
      expect(
        (await github.git("example/notes", "rev-parse", "content")).trim(),
      ).toBe(kept);
      expect(await checkout.execute({ name: "get-status" })).toMatchObject({
        branch: "content",
        connected: true,
        ahead: 0,
      });
    },
    60_000,
  );

  it("can be attached to another repository instead", async () => {
    await github.create("example/other");
    github.reachable = false;
    await syncOwner(github).catch(() => undefined);
    github.reachable = true;

    await syncOwner(github, "example/other", "main");

    expect(await checkoutTarget(dataDir)).toMatchObject({
      repo: "example/other",
      branch: "main",
    });
    expect((await runGit(["symbolic-ref", "HEAD"], dataDir)).trim()).toBe(
      "refs/heads/main",
    );
    expect(await github.git("example/notes", "for-each-ref")).toBe("");
  });

  it("still leaves a repository it did not make alone", async () => {
    await runGit(["init", "--initial-branch=content"], dataDir);
    await runGit(
      ["-c", "user.name=M", "-c", "user.email=m@x.io", "commit"].concat([
        "--allow-empty",
        "-m",
        "mine",
      ]),
      dataDir,
    );

    await expect(syncOwner(github)).rejects.toThrow("did not make");
    expect(await runGit(["remote"], dataDir)).toBe("");
  });
});

describe("connecting a configured repository, stopped on the way", () => {
  async function remoteWithReadme(): Promise<string> {
    const remote = join(root, "remote.git");
    const other = join(root, "other");
    await runGit(["init", "--bare", "--initial-branch=main", remote], root);
    await runGit(["clone", remote, other], root);
    await writeFile(join(other, "README.md"), "# Content\n");
    await runGit(["add", "-A"], other);
    await runGit(
      [
        "-c",
        "user.name=Other",
        "-c",
        "user.email=other@localhost",
        "commit",
        "-m",
        "Start",
      ],
      other,
    );
    await runGit(["push", "origin", "HEAD:main"], other);
    return remote;
  }

  it.each(crashes)(
    "keeps the brain's content as decided when it stopped after %i Git calls",
    async (calls) => {
      const remote = await remoteWithReadme();
      await dyingAfter(calls, () => connect(remote, "keep-brain"));

      const checkout = await connect(remote, "keep-brain");
      await checkout.execute({ name: "pull" });

      expect(await readFile(join(dataDir, "note.md"), "utf8")).toBe(
        "keep this",
      );
      expect(await runGit(["ls-tree", "--name-only", "HEAD"], dataDir)).toBe(
        "note.md\n",
      );
      // The repository's own content stays in the history it goes on.
      expect(await runGit(["log", "--format=%s"], dataDir)).toContain("Start");
      expect(await checkout.execute({ name: "get-status" })).toMatchObject({
        connected: true,
      });
    },
    60_000,
  );
});
