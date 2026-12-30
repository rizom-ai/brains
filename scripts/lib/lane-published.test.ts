import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  failedPublishReport,
  laneOnNpm,
  lanePackages,
  lanePackagesAt,
  missingPackages,
  type PublishedLookup,
  type WorkspacePackage,
} from "./lane-published";
import { NEVER_SERVED_ADVICE } from "./registry-propagation";
import { gitIn, type Git } from "./version-commit";

function workspace(
  name: string,
  version = "1.0.0",
  extra: { private?: boolean } = {},
): WorkspacePackage {
  return { packageJson: { name, version, ...extra } };
}

/** A registry that holds exactly the given name@version pairs. */
function registry(published: string[]): PublishedLookup {
  const held = new Set(published);
  return async (name, version) => held.has(`${name}@${version}`);
}

const repository = [
  workspace("@rizom/site", "0.2.0"),
  workspace("@rizom/site-docs", "0.2.0"),
  workspace("@rizom/theme-default", "0.3.0"),
  workspace("@rizom/theme-private", "0.1.0", { private: true }),
  workspace("@rizom/brain", "0.2.0"),
  workspace("@rizom/ops", "0.2.0"),
  workspace("@brains/site-engine", "0.1.0", { private: true }),
];

describe("a lane's published packages", () => {
  test("are its public packages at their workspace versions", () => {
    expect(lanePackages(repository, "site")).toEqual([
      { name: "@rizom/site", version: "0.2.0" },
      { name: "@rizom/site-docs", version: "0.2.0" },
      { name: "@rizom/theme-default", version: "0.3.0" },
    ]);
    expect(lanePackages(repository, "core")).toEqual([
      { name: "@rizom/brain", version: "0.2.0" },
      { name: "@rizom/ops", version: "0.2.0" },
    ]);
  });

  test("are missing until the registry has each at its version", async () => {
    const lane = [
      { name: "@rizom/site", version: "0.2.0" },
      { name: "@rizom/theme-default", version: "0.3.0" },
    ];
    const [site, theme] = ["@rizom/site@0.2.0", "@rizom/theme-default@0.3.0"];
    // A published site package with an unpublished theme is incomplete.
    expect(await missingPackages(lane, registry([site]))).toEqual([
      { name: "@rizom/theme-default", version: "0.3.0" },
    ]);
    expect(await missingPackages(lane, registry([site, theme]))).toEqual([]);
    // An older version of a package does not count as published.
    expect(
      await missingPackages(
        lane,
        registry([site, "@rizom/theme-default@0.2.0"]),
      ),
    ).toEqual([{ name: "@rizom/theme-default", version: "0.3.0" }]);
  });

  test.each([
    [[], "none"],
    [["@rizom/brain@0.2.0"], "part"],
    [["@rizom/brain@0.2.0", "@rizom/ops@0.2.0"], "all"],
  ])("with %p on npm the lane is there: %s", async (published, expected) => {
    expect<string>(
      await laneOnNpm(lanePackages(repository, "core"), registry(published)),
    ).toBe(expected);
  });
});

describe("a publish that failed", () => {
  const lane = lanePackages(repository, "core");

  test("names each package npm does not serve, and what to do", async () => {
    const report = await failedPublishReport(
      lane,
      registry(["@rizom/ops@0.2.0"]),
    );
    expect(report).toStartWith("Not on npm: @rizom/brain@0.2.0. ");
    expect(report).toEndWith(NEVER_SERVED_ADVICE);
  });

  test("says so when npm serves the whole lane all the same", async () => {
    const report = await failedPublishReport(
      lane,
      registry(["@rizom/brain@0.2.0", "@rizom/ops@0.2.0"]),
    );
    expect(report).toContain("npm serves every package");
  });
});

describe("a lane's packages at a commit", () => {
  let repo: string;
  let git: Git;
  const write = (file: string, content: unknown): Promise<number> =>
    Bun.write(join(repo, file), JSON.stringify(content));

  beforeEach(async () => {
    repo = await mkdtemp(join(tmpdir(), "lane-published-"));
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

  test("are read from the commit, whatever the working tree holds", async () => {
    await write("package.json", { workspaces: ["packages/*"] });
    await write("packages/brain/package.json", {
      name: "@rizom/brain",
      version: "0.2.0",
    });
    await write("packages/engine/package.json", {
      name: "@brains/engine",
      version: "0.2.0",
      private: true,
    });
    await write("packages/site/package.json", {
      name: "@rizom/site",
      version: "0.2.0",
    });
    // Not a workspace package: a fixture inside one.
    await write("packages/brain/test/app/package.json", {
      name: "@rizom/fixture",
      version: "9.0.0",
    });
    await git(["add", "-A"]);
    await git(["commit", "--quiet", "-m", "start"]);
    // A publish that was killed leaves the other lane private.
    await write("packages/site/package.json", {
      name: "@rizom/site",
      version: "0.2.0",
      private: true,
    });

    expect(await lanePackagesAt(git, "HEAD", "core")).toEqual([
      { name: "@rizom/brain", version: "0.2.0" },
    ]);
    expect(await lanePackagesAt(git, "HEAD", "site")).toEqual([
      { name: "@rizom/site", version: "0.2.0" },
    ]);
  });
});
