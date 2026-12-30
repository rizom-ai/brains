import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gitIn, type Git } from "./version-commit";
import { startWaitingSiteRelease } from "./waiting-site-release";

let repo: string;
let git: Git;

async function commit(site: string, theme: string): Promise<void> {
  const files = {
    "package.json": { workspaces: ["packages/*"] },
    "packages/brain/package.json": { name: "@rizom/brain", version: "0.2.1" },
    "packages/site/package.json": { name: "@rizom/site", version: site },
    "packages/theme/package.json": { name: "@rizom/theme-x", version: theme },
  };
  await Promise.all(
    Object.entries(files).map(([file, content]) =>
      Bun.write(join(repo, file), JSON.stringify(content)),
    ),
  );
  await git(["add", "-A"]);
  await git(["commit", "--quiet", "-m", "chore(release): version packages"]);
}

async function start(
  published: readonly string[],
): Promise<{ started: string[]; log: string[] }> {
  const started: string[] = [];
  const log: string[] = [];
  await startWaitingSiteRelease({
    git,
    main: "main",
    isPublished: async (name, version) =>
      published.includes(`${name}@${version}`),
    dispatch: async (workflowFile) => {
      started.push(workflowFile);
    },
    log: (line) => log.push(line),
  });
  return { started, log };
}

beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "waiting-site-release-"));
  git = gitIn(repo, {
    PATH: process.env["PATH"],
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Release Test",
    GIT_AUTHOR_EMAIL: "release@test.invalid",
    GIT_COMMITTER_NAME: "Release Test",
    GIT_COMMITTER_EMAIL: "release@test.invalid",
  });
  await git(["init", "--quiet", "--initial-branch=main"]);
});

afterEach(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe("a site version that waited for core", () => {
  // Site Release versions its lane on main, finds core missing on npm and
  // fails. Nothing else starts it again once core is published.
  test("is released once core is", async () => {
    await commit("0.2.0", "0.3.1");
    const { started, log } = await start(["@rizom/site@0.2.0"]);
    expect(started).toEqual(["site-release.yml"]);
    expect(log.join("\n")).toContain("@rizom/theme-x@0.3.1");
    expect(log.join("\n")).not.toContain("@rizom/site@0.2.0");
  });

  test("starts nothing when npm has the whole site lane", async () => {
    await commit("0.2.0", "0.3.1");
    const { started } = await start([
      "@rizom/site@0.2.0",
      "@rizom/theme-x@0.3.1",
    ]);
    expect(started).toEqual([]);
  });

  test("is found on main, where the other lane pushed it", async () => {
    await commit("0.2.0", "0.3.1");
    await commit("0.2.0", "0.3.2");
    await git(["checkout", "--quiet", "HEAD^"]);
    const { started } = await start([
      "@rizom/site@0.2.0",
      "@rizom/theme-x@0.3.1",
    ]);
    expect(started).toEqual(["site-release.yml"]);
  });
});
