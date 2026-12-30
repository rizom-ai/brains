import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ABANDONMENT_FILE,
  graduationOfRelease,
  readGraduation,
  releaseMode,
  unfinishedGraduation,
  withheldVersions,
  type Graduation,
} from "./graduation";
import { graduationSource } from "./release-source";
import { gitIn, type Git } from "./version-commit";

let repo: string;
let git: Git;

async function succeed(...args: string[]): Promise<string> {
  const result = await git(args);
  if (result.exitCode !== 0)
    throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout;
}

/** Commits exact file contents; null deletes the file. */
async function commit(
  subject: string,
  files: Record<string, unknown>,
): Promise<string> {
  await Promise.all(
    Object.entries(files).map(([file, content]) =>
      content === null
        ? rm(join(repo, file))
        : Bun.write(
            join(repo, file),
            typeof content === "string" ? content : JSON.stringify(content),
          ),
    ),
  );
  await succeed("add", "-A");
  await succeed("commit", "--quiet", "-m", subject);
  return succeed("rev-parse", "HEAD");
}

const PRE = ".changeset/pre.json";
const packages = {
  "packages/brain-cli/package.json": "@rizom/brain",
  "packages/brains-ops/package.json": "@rizom/ops",
  "packages/ui/package.json": "@rizom/brain-ui",
  "packages/site/package.json": "@rizom/site",
};
const versions = (version: string): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(packages).map(([file, name]) => [file, { name, version }]),
  );
const land = (): Promise<string> =>
  commit("feat: landed meanwhile", { "src/log.ts": `${Math.random()}` });

const site = "@rizom/site@0.2.0";
const core = ["@rizom/brain", "@rizom/ops", "@rizom/brain-ui"].map(
  (name) => `${name}@0.2.0`,
);

const startAlphas = (): Promise<string> =>
  commit("chore: start", {
    "package.json": { workspaces: ["packages/*"] },
    [PRE]: { mode: "pre", tag: "alpha" },
    ...versions("0.2.0-alpha.5"),
  });

/** The stable exit as it lands: an exit commit, then the version commit. */
async function graduate(): Promise<{ exit: string; version: string }> {
  await startAlphas();
  const exit = await commit("chore: exit prerelease", {
    [PRE]: { mode: "exit", tag: "alpha" },
  });
  const version = await commit("chore(release): version packages", {
    [PRE]: null,
    ...versions("0.2.0"),
  });
  return { exit, version };
}

const abandon = (commitId: string): Promise<string> =>
  commit("chore: give up the stable release", {
    [ABANDONMENT_FILE]: { commit: commitId, reason: "The packed test fails." },
  });

const read = (
  published: readonly string[],
  asked: string[] = [],
): Promise<Graduation | undefined> =>
  readGraduation({
    git,
    commit: "main",
    isPublished: async (name, version) => {
      asked.push(`${name}@${version}`);
      return published.includes(`${name}@${version}`);
    },
  });

beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "graduation-"));
  // Isolated from the machine's git configuration.
  git = gitIn(repo, {
    PATH: process.env["PATH"],
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Release Test",
    GIT_AUTHOR_EMAIL: "release@test.invalid",
    GIT_COMMITTER_NAME: "Release Test",
    GIT_COMMITTER_EMAIL: "release@test.invalid",
  });
  await succeed("init", "--quiet", "--initial-branch=main");
});

afterEach(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe("readGraduation", () => {
  test("is in prerelease while alphas run, without asking npm", async () => {
    await startAlphas();
    const asked: string[] = [];
    expect(await read([], asked)).toEqual({ stage: "prerelease" });
    expect(asked).toEqual([]);
  });

  test("finds none on a stable line no exit led to", async () => {
    await commit("chore: start", {
      "package.json": { workspaces: ["packages/*"] },
      ...versions("0.2.0"),
    });
    const asked: string[] = [];
    expect(await read([], asked)).toBeUndefined();
    expect(asked).toEqual([]);
  });

  test("follows the exit from main to npm, after main has moved too", async () => {
    await startAlphas();
    const exitState = await commit("chore: exit prerelease", {
      [PRE]: { mode: "exit", tag: "alpha" },
    });
    expect(await read([])).toEqual({ stage: "exit", exitState });
    const versionCommit = await commit("chore(release): version packages", {
      [PRE]: null,
      ...versions("0.2.0"),
    });
    await land();
    const at = { exitState, versionCommit };
    expect(await read([])).toEqual({ stage: "versioned", ...at });
    expect(await read([site])).toEqual({ stage: "site-published", ...at });
    expect(await read([site, ...core])).toEqual({ stage: "finished", ...at });
  });

  // Asking for @rizom/brain alone took this for a finished release, and the
  // next one published the other packages from newer source.
  test.each(core)("is not finished with only %s on npm", async (published) => {
    const { version } = await graduate();
    await land();
    const graduation = await read([site, published]);
    expect(graduation?.stage).toBe("core-partly-published");
    expect(unfinishedGraduation(graduation)).toBe(version);
  });

  test("asks for the version commit's versions, not main's", async () => {
    await graduate();
    await commit("chore(release): version packages", versions("0.2.1"));
    const asked: string[] = [];
    await read([site, ...core], asked);
    expect(asked.every((id) => id.endsWith("@0.2.0"))).toBe(true);
  });
});

describe("unfinishedGraduation", () => {
  test("is where core resumes until every core package is on npm", async () => {
    const { version } = await graduate();
    await land();
    expect(unfinishedGraduation(await read([]))).toBe(version);
    expect(unfinishedGraduation(await read([site]))).toBe(version);
    expect(unfinishedGraduation(await read([site, ...core]))).toBeUndefined();
  });

  test("is over once main says the version commit is given up", async () => {
    const { version } = await graduate();
    await abandon(version);
    await land();
    const graduation = await read([site]);
    expect(graduation?.stage).toBe("abandoned");
    expect(unfinishedGraduation(graduation)).toBeUndefined();
  });

  test("giving up another commit changes nothing", async () => {
    const { exit, version } = await graduate();
    await abandon(exit);
    expect(unfinishedGraduation(await read([site]))).toBe(version);
  });

  test.each([
    ["no reason", { commit: "a".repeat(40), reason: " " }],
    ["a shortened commit", { commit: "abcdef0", reason: "It fails." }],
  ])("refuses to guess at %s", async (_label, content) => {
    await graduate();
    await commit("chore: give up", { [ABANDONMENT_FILE]: content });
    await expect(read([site])).rejects.toThrow(ABANDONMENT_FILE);
  });
});

describe("graduationSource, for the commit Site CI was pinned to", () => {
  const refusal = "is not an unfinished stable graduation";
  const pinned = async (
    sha: string,
    published: readonly string[] = [],
  ): Promise<ReturnType<typeof graduationSource>> =>
    graduationSource({
      graduation: await read(published),
      pinned: sha,
      main: "main",
    });

  test("is that commit once main has moved", async () => {
    const { version } = await graduate();
    await land();
    expect(await pinned(version)).toEqual({
      release: true,
      sha: version,
      verified: version,
    });
  });

  test("refuses any other commit on main", async () => {
    await graduate();
    const later = await land();
    await expect(pinned(later)).rejects.toThrow(refusal);
  });

  test("refuses a graduation that is finished", async () => {
    const { version } = await graduate();
    await expect(pinned(version, [site, ...core])).rejects.toThrow(refusal);
  });

  test("refuses a graduation that is given up", async () => {
    const { version } = await graduate();
    await abandon(version);
    await expect(pinned(version)).rejects.toThrow(refusal);
  });

  test("refuses every pin while alphas run", async () => {
    const start = await startAlphas();
    await expect(pinned(start)).rejects.toThrow(refusal);
  });
});

describe("graduationOfRelease", () => {
  test("knows the exit and the version commit, and no commit after them", async () => {
    const alpha = await startAlphas();
    expect(await graduationOfRelease(git, alpha)).toEqual({
      stage: "prerelease",
    });
    const exitState = await commit("chore: exit prerelease", {
      [PRE]: { mode: "exit", tag: "alpha" },
    });
    const versionCommit = await commit("chore(release): version packages", {
      [PRE]: null,
      ...versions("0.2.0"),
    });
    const later = await land();
    expect(await graduationOfRelease(git, exitState)).toEqual({
      stage: "exit",
      exitState,
    });
    expect(await graduationOfRelease(git, versionCommit)).toEqual({
      stage: "versioned",
      exitState,
      versionCommit,
    });
    expect(await graduationOfRelease(git, later)).toBeUndefined();
  });
});

describe("releaseMode", () => {
  test("is stable for the exit and the version commit, with the alpha they release", async () => {
    const { exit, version } = await graduate();
    const later = await land();
    const brainAlpha = "0.2.0-alpha.5";
    expect(await releaseMode(git, exit)).toEqual({
      mode: "stable-exit",
      brainAlpha,
    });
    expect(await releaseMode(git, version)).toEqual({
      mode: "stable-version",
      brainAlpha,
    });
    expect(await releaseMode(git, later)).toEqual({ mode: "standard" });
  });

  test("is standard while alphas run", async () => {
    const alpha = await startAlphas();
    expect(await releaseMode(git, alpha)).toEqual({ mode: "standard" });
  });
});

describe("withheldVersions", () => {
  const withheld = (
    version: string,
    published: readonly string[],
  ): ReturnType<typeof withheldVersions> =>
    withheldVersions({
      git,
      release: "main",
      lane: "core",
      packages: core.map((id) => ({
        name: id.slice(0, id.lastIndexOf("@")),
        version,
      })),
      isPublished: async (name, asked) =>
        published.includes(`${name}@${asked}`),
    });
  const [brain, ...rest] = core;

  test("are those the version commit gave and npm does not have", async () => {
    const { version } = await graduate();
    await abandon(version);
    expect(await withheld("0.2.0", [brain ?? ""])).toEqual({
      versionCommit: version,
      packages: rest.map((id) => ({
        name: id.slice(0, id.lastIndexOf("@")),
        version: "0.2.0",
      })),
    });
  });

  test("are none once the packages have a new version", async () => {
    const { version } = await graduate();
    await abandon(version);
    expect(await withheld("0.2.1", [])).toBeUndefined();
  });

  test("are none for the version commit itself", async () => {
    await graduate();
    expect(await withheld("0.2.0", [])).toBeUndefined();
  });

  test("are still withheld when alphas run again", async () => {
    const { version } = await graduate();
    await commit("chore: back to alphas", {
      [PRE]: { mode: "pre", tag: "alpha" },
    });
    expect(await withheld("0.2.0", core.slice(1))).toEqual({
      versionCommit: version,
      packages: [{ name: "@rizom/brain", version: "0.2.0" }],
    });
  });

  test("are none before any graduation", async () => {
    await startAlphas();
    expect(await withheld("0.2.0-alpha.6", [])).toBeUndefined();
  });
});
