import { describe, expect, it } from "bun:test";
import { createTempDataDirSync } from "@brains/plugins/test";
import { caughtError } from "@brains/test-utils";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { runProcess } from "@brains/utils/run-process";
import { createSilentLogger } from "@brains/test-utils";
import { bootstrapContentRemoteFromSeed } from "../../src/lib/content-remote-bootstrap";

async function git(cwd: string, args: string[]): Promise<string> {
  const result = await runProcess(["git", ...args], { cwd });
  if (result.exitCode !== 0) {
    throw new Error(
      result.stderr || result.stdout || `git ${args.join(" ")} failed`,
    );
  }
  return result.stdout;
}

function createSeed(
  root: string,
  filePath = "doc/getting-started.md",
  content = "# Getting Started\n",
): string {
  const seedPath = join(root, "seed");
  const fullPath = join(seedPath, filePath);
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, content);
  return seedPath;
}

async function listRemoteFiles(
  remotePath: string,
  branch = "main",
): Promise<string[]> {
  return (
    await git(process.cwd(), [
      "--git-dir",
      remotePath,
      "ls-tree",
      "-r",
      "--name-only",
      branch,
    ])
  )
    .trim()
    .split("\n")
    .filter(Boolean);
}

describe("bootstrapContentRemoteFromSeed", () => {
  it("leaves a repository empty for a brain that has content of its own", async () => {
    const root = createTempDataDirSync("directory-sync-bootstrap-");
    try {
      const remotePath = join(root, "content.git");
      const brainDataPath = join(root, "brain-data");
      mkdirSync(brainDataPath);
      writeFileSync(join(brainDataPath, "mine.md"), "# Mine\n");

      await bootstrapContentRemoteFromSeed({
        gitUrl: `file://${remotePath}`,
        seedContentPath: createSeed(root),
        bootstrapFromSeed: true,
        brainDataPath,
        logger: createSilentLogger(),
      });

      const branches = ["--git-dir", remotePath, "branch", "--list"];
      expect(await git(process.cwd(), branches)).toBe("");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("creates a missing local bare remote", async () => {
    const root = createTempDataDirSync("directory-sync-bootstrap-");
    try {
      const seedPath = createSeed(root);
      const remotePath = join(root, "content.git");

      await bootstrapContentRemoteFromSeed({
        gitUrl: `file://${remotePath}`,
        seedContentPath: seedPath,
        bootstrapFromSeed: true,
        logger: createSilentLogger(),
      });

      const isBare = (
        await git(process.cwd(), [
          "--git-dir",
          remotePath,
          "rev-parse",
          "--is-bare-repository",
        ])
      ).trim();
      expect(isBare).toBe("true");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("seeds an empty local bare remote from seedContentPath", async () => {
    const root = createTempDataDirSync("directory-sync-bootstrap-");
    try {
      const seedPath = createSeed(root, "doc/getting-started.md");
      const remotePath = join(root, "content.git");
      await git(process.cwd(), [
        "init",
        "--bare",
        "--initial-branch=main",
        remotePath,
      ]);

      await bootstrapContentRemoteFromSeed({
        gitUrl: `file://${remotePath}`,
        seedContentPath: seedPath,
        bootstrapFromSeed: true,
        logger: createSilentLogger(),
      });

      expect(await listRemoteFiles(remotePath)).toContain(
        "doc/getting-started.md",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("does nothing when the remote already has the branch", async () => {
    const root = createTempDataDirSync("directory-sync-bootstrap-");
    try {
      const firstSeed = createSeed(root, "doc/original.md");
      const secondSeed = join(root, "second-seed");
      mkdirSync(join(secondSeed, "doc"), { recursive: true });
      writeFileSync(join(secondSeed, "doc/new.md"), "# New\n");
      const remotePath = join(root, "content.git");

      await bootstrapContentRemoteFromSeed({
        gitUrl: `file://${remotePath}`,
        seedContentPath: firstSeed,
        bootstrapFromSeed: true,
        logger: createSilentLogger(),
      });

      await bootstrapContentRemoteFromSeed({
        gitUrl: `file://${remotePath}`,
        seedContentPath: secondSeed,
        bootstrapFromSeed: true,
        logger: createSilentLogger(),
      });

      expect(await listRemoteFiles(remotePath)).toEqual(["doc/original.md"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("fails when seedContentPath is missing", async () => {
    const root = createTempDataDirSync("directory-sync-bootstrap-");
    try {
      const remotePath = join(root, "content.git");

      let caught: unknown;
      try {
        await bootstrapContentRemoteFromSeed({
          gitUrl: `file://${remotePath}`,
          bootstrapFromSeed: true,
          logger: createSilentLogger(),
        });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(Error);
      expect(caughtError(caught).message).toMatch("requires seedContentPath");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("seeds from a directory that is itself a git repo (ignores .git)", async () => {
    const root = createTempDataDirSync("directory-sync-bootstrap-");
    try {
      const seedPath = createSeed(root, "doc/getting-started.md");
      // Make the seed dir a git clone with its own origin, like a local
      // checkout of a content repo — its .git must not leak into the seed.
      await git(seedPath, ["init", "--initial-branch=main"]);
      await git(seedPath, [
        "remote",
        "add",
        "origin",
        "https://example.com/x.git",
      ]);
      const remotePath = join(root, "content.git");

      await bootstrapContentRemoteFromSeed({
        gitUrl: `file://${remotePath}`,
        seedContentPath: seedPath,
        bootstrapFromSeed: true,
        logger: createSilentLogger(),
      });

      const files = await listRemoteFiles(remotePath);
      expect(files).toContain("doc/getting-started.md");
      expect(files.some((file) => file.startsWith(".git/"))).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("leaves non-file remotes alone", async () => {
    const root = createTempDataDirSync("directory-sync-bootstrap-");
    try {
      const seedPath = createSeed(root);

      const result = await bootstrapContentRemoteFromSeed({
        gitUrl: "https://github.com/rizom-ai/content.git",
        seedContentPath: seedPath,
        bootstrapFromSeed: true,
        logger: createSilentLogger(),
      });
      expect(result).toBeUndefined();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
