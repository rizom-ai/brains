import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gitIn } from "./version-commit";
import {
  RELEASE_BOT_EMAIL,
  pushPathFilter,
  releaseSource,
  type CiStarted,
  type PathScope,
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
/** Site CI's own shape: the site lane's directories only. */
const siteCi = pushPathFilter(["sites/docs/**"]);

function decide(
  verified: string | undefined,
  options: { inScope?: PathScope; startedCi?: CiStarted } = {},
): ReturnType<typeof releaseSource> {
  return releaseSource({
    git: gitIn(repo, developerEnv),
    verified,
    main: "main",
    inScope: options.inScope ?? coreCi,
    startedCi: options.startedCi ?? (async (): Promise<boolean> => true),
  });
}

const checkout = (...args: string[]): Promise<string> =>
  git(developerEnv, "checkout", "--quiet", ...args);

async function merge(branch: string, subject: string): Promise<string> {
  await git(developerEnv, "merge", "--quiet", "--no-ff", "-m", subject, branch);
  return git(developerEnv, "rev-parse", "HEAD");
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

  // 85adf99671: a pull request changed only README.md, but its branch had
  // main merged into it (de2ba9a966), which reads as every core change since
  // the branch began. Merging it started no Core CI run.
  test.each([
    ["core", coreCi, "src/log.ts"],
    ["site", siteCi, "sites/docs/page.ts"],
  ])(
    "a docs branch that took main in is no newer %s commit",
    async (_lane, inScope, file) => {
      await land("feat: a", file);
      await checkout("-b", "statement");
      await land("docs: statement", "README.md");
      await checkout("main");
      const verified = await land("feat: b", file);
      await checkout("statement");
      await merge("main", "chore: update statement with main");
      await checkout("main");
      const tip = await merge("statement", "docs(readme): add statement");
      const asked: string[] = [];
      expect(
        await decide(verified, {
          inScope,
          startedCi: async (commits) => {
            asked.push(...commits);
            return true;
          },
        }),
      ).toEqual({ release: true, sha: tip, verified });
      expect(asked).toEqual([]);
    },
  );

  test("waits only for a commit that CI really started for", async () => {
    // A push that starts no run releases nothing, so waiting for one strands
    // what this run verified.
    const verified = await land("feat: a");
    const docs = await land("docs: guide", "docs/guide.md");
    const later = await land("feat: b");
    const tip = await land("docs: more", "docs/more.md");
    const asked: string[][] = [];
    const answer =
      (started: boolean): CiStarted =>
      async (commits) => {
        asked.push([...commits]);
        return started;
      };
    expect(await decide(verified, { startedCi: answer(true) })).toEqual({
      release: false,
      reason: expect.stringContaining(later),
    });
    expect(await decide(verified, { startedCi: answer(false) })).toEqual({
      release: true,
      sha: docs,
      verified,
    });
    expect(asked).toEqual([
      [tip, later],
      [tip, later],
    ]);
  });

  test("releases nothing from below a version commit it would repeat", async () => {
    // The version commit took the next number already. Versioning what lies
    // below it again would reuse that number for other content.
    const verified = await land("feat: a");
    const later = await land("feat: b");
    await version();
    const started = decide(verified, { startedCi: async () => false });
    await expect(started).rejects.toThrow(later);
    await expect(started).rejects.toThrow("Dispatch that CI on main");
  });

  test("releases the verified commit when a fast-forward hides main behind a branch", async () => {
    // The branch took main in and was pushed as main itself, so main's
    // first parents run through the branch and past the verified commit.
    await land("feat: a");
    await checkout("-b", "statement");
    await land("docs: statement", "README.md");
    await checkout("main");
    const verified = await land("feat: b");
    await checkout("statement");
    await merge("main", "chore: update statement with main");
    await checkout("main");
    await git(developerEnv, "merge", "--quiet", "--ff-only", "statement");
    expect(await decide(verified, { startedCi: async () => false })).toEqual({
      release: true,
      sha: verified,
      verified,
    });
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
