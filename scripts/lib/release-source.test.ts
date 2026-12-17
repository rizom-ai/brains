import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gitIn } from "./version-commit";
import {
  RELEASE_BOT_EMAIL,
  pushPathFilter,
  releaseSource,
} from "./release-source";

// Real repositories, isolated from the machine's git configuration.
const developerEnv = {
  PATH: process.env["PATH"],
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Developer",
  GIT_AUTHOR_EMAIL: "developer@test.invalid",
  GIT_COMMITTER_NAME: "Developer",
  GIT_COMMITTER_EMAIL: "developer@test.invalid",
};
const botEnv = {
  ...developerEnv,
  GIT_AUTHOR_NAME: "github-actions[bot]",
  GIT_AUTHOR_EMAIL: RELEASE_BOT_EMAIL,
  GIT_COMMITTER_NAME: "github-actions[bot]",
  GIT_COMMITTER_EMAIL: RELEASE_BOT_EMAIL,
};

let repo: string;

async function git(
  env: Record<string, string | undefined>,
  ...args: string[]
): Promise<string> {
  const result = await gitIn(repo, env)(args);
  if (result.exitCode !== 0)
    throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout;
}

async function commit(
  env: Record<string, string | undefined>,
  subject: string,
  file = "src/log.ts",
): Promise<string> {
  await Bun.write(join(repo, file), `${subject}\n${Math.random()}`);
  await git(env, "add", "-A");
  await git(env, "commit", "--quiet", "-m", subject);
  return git(env, "rev-parse", "HEAD");
}

const land = (subject: string, file?: string): Promise<string> =>
  commit(developerEnv, subject, file);
const version = (
  subject = "chore(release): version packages",
): Promise<string> => commit(botEnv, subject, "package.json");

// Core CI's own shape: everything except docs and markdown.
const coreCi = pushPathFilter(["**", "!docs/**", "!**/*.md"]);

function decide(
  verified: string | undefined,
): ReturnType<typeof releaseSource> {
  return releaseSource({
    git: gitIn(repo, developerEnv),
    verified,
    main: "main",
    inScope: coreCi,
  });
}

beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "release-source-"));
  await git(developerEnv, "init", "--quiet", "--initial-branch=main");
});

afterEach(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe("releaseSource after Core CI passed a commit", () => {
  test("releases that commit while it is main", async () => {
    const verified = await land("feat: a");
    expect(await decide(verified)).toEqual({
      release: true,
      sha: verified,
      verified,
    });
  });

  test("releases main when only release version commits followed it", async () => {
    const verified = await land("feat: a");
    await version("chore(release): version site and theme packages");
    const tip = await version();
    expect(await decide(verified)).toEqual({
      release: true,
      sha: tip,
      verified,
    });
  });

  test("skips when a newer commit landed: its own CI run releases both", async () => {
    // The alpha.1066 case: CI passed one merge, but main's tip was another
    // merge whose own CI then failed. Nothing it had not verified may go out.
    const verified = await land("feat: a");
    await land("feat: b");
    expect(await decide(verified)).toEqual({
      release: false,
      reason: expect.stringContaining("newer commit"),
    });
  });

  test("a newer commit Core CI never runs for does not hold the release back", async () => {
    // Core CI skips docs-only pushes, so no run of its own would ever follow.
    const verified = await land("feat: a");
    const tip = await land("docs: guide", "docs/guide.md");
    expect(await decide(verified)).toEqual({
      release: true,
      sha: tip,
      verified,
    });
  });

  test("judges a merged pull request by what it changes on main", async () => {
    const verified = await land("feat: a");
    await git(developerEnv, "checkout", "--quiet", "-b", "pr");
    await land("feat: b");
    await git(developerEnv, "checkout", "--quiet", "main");
    await land("docs: notes", "docs/notes.md");
    await git(
      developerEnv,
      "merge",
      "--quiet",
      "--no-ff",
      "-m",
      "Merge pull request",
      "pr",
    );
    expect(await decide(verified)).toMatchObject({ release: false });
  });

  test("a version commit's subject alone does not make it a release commit", async () => {
    const verified = await land("feat: a");
    await land("chore(release): version packages");
    expect(await decide(verified)).toMatchObject({ release: false });
  });

  test("skips a commit that is not on main", async () => {
    await land("feat: a");
    await git(developerEnv, "checkout", "--quiet", "-b", "side");
    const offMain = await land("feat: side");
    await git(developerEnv, "checkout", "--quiet", "main");
    expect(await decide(offMain)).toEqual({
      release: false,
      reason: expect.stringContaining("not on main"),
    });
  });
});

describe("pushPathFilter", () => {
  test("follows GitHub: the last matching pattern decides", () => {
    const filter = pushPathFilter([
      "**",
      "!**/*.md",
      ".changeset/core--*.md",
      "!.changeset/site--*.md",
    ]);
    expect(filter("shell/core/src/a.ts")).toBe(true);
    expect(filter("README.md")).toBe(false);
    expect(filter(".changeset/core--fix.md")).toBe(true);
    expect(filter(".changeset/site--fix.md")).toBe(false);
  });
});

describe("releaseSource for a manual run", () => {
  test("releases main and names the newest commit CI must have passed", async () => {
    const verified = await land("feat: a");
    await version();
    const tip = await version(
      "Merge chore(release): version packages into main",
    );
    expect(await decide(undefined)).toEqual({
      release: true,
      sha: tip,
      verified,
    });
  });

  test("names the newest commit Core CI ran for, past docs-only ones", async () => {
    const verified = await land("feat: a");
    const tip = await land("docs: guide", "docs/guide.md");
    expect(await decide(undefined)).toEqual({
      release: true,
      sha: tip,
      verified,
    });
  });

  test("names main itself when nothing was released on top", async () => {
    const tip = await land("feat: a");
    expect(await decide(undefined)).toEqual({
      release: true,
      sha: tip,
      verified: tip,
    });
  });
});
