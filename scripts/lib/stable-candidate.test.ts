import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getErrorMessage } from "@brains/utils/error";
import {
  BRAIN_MANIFEST,
  verifyStableCandidate,
  type RegistryGitHead,
} from "./stable-candidate";
import { gitIn } from "./version-commit";

// Real repositories, isolated from the machine's git configuration.
const env = {
  PATH: process.env["PATH"],
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Release Test",
  GIT_AUTHOR_EMAIL: "release@test.invalid",
  GIT_COMMITTER_NAME: "Release Test",
  GIT_COMMITTER_EMAIL: "release@test.invalid",
};

const alpha = "0.2.0-alpha.7";
const siteAlpha = "0.2.0-alpha.3";

let repo: string;
/** The nominated alpha's version commit. */
let candidate: string;

async function git(...args: string[]): Promise<string> {
  const result = await gitIn(repo, env)(args);
  if (result.exitCode !== 0)
    throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout;
}

async function write(file: string, text: string): Promise<void> {
  await Bun.write(join(repo, file), text);
}

async function commit(message: string): Promise<string> {
  await git("add", "-A");
  await git("commit", "--quiet", "--allow-empty", "-m", message);
  return git("rev-parse", "HEAD");
}

function manifest(fields: Record<string, unknown>): string {
  return `${JSON.stringify(fields, null, 2)}\n`;
}

async function writeVersions(brain: string, site: string): Promise<void> {
  await write(
    BRAIN_MANIFEST,
    manifest({
      name: "@rizom/brain",
      version: brain,
      dependencies: { zod: "^4.0.0" },
      peerDependencies: { "@rizom/site": site },
    }),
  );
  await write(
    "packages/site/package.json",
    manifest({ name: "@rizom/site", version: site }),
  );
}

/** The prerelease exit: the reviewed exit state, then the version commit. */
async function exitPrerelease(): Promise<string> {
  await write(".changeset/pre.json", '{ "mode": "exit" }\n');
  await write(
    "docs/public-release/evidence/AUTHORING_0.2.md",
    `Nominated ${alpha}.\n`,
  );
  await commit("chore: exit prerelease");
  await writeVersions("0.2.0", "0.2.0");
  await write(
    "packages/brain-cli/CHANGELOG.md",
    "# @rizom/brain\n\n## 0.2.0\n",
  );
  await rm(join(repo, ".changeset/pre.json"));
  await rm(join(repo, ".changeset/pre"), { recursive: true });
  await rm(join(repo, ".changeset/core--late.md"));
  return commit("chore(release): version packages");
}

const registry =
  (versions: Record<string, string>): RegistryGitHead =>
  async (version) =>
    versions[version];

function verify(
  release: string,
  nominated: string = candidate,
  registryGitHead: RegistryGitHead = registry({ [alpha]: candidate }),
): Promise<string> {
  return verifyStableCandidate({
    git: gitIn(repo, env),
    nominated,
    release,
    registryGitHead,
  }).then(
    ({ candidate: verified }) => `verified ${verified}`,
    (error: unknown) => getErrorMessage(error),
  );
}

beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "stable-candidate-"));
  await git("init", "--quiet", "--initial-branch=main");
  await writeVersions(alpha, siteAlpha);
  await write("packages/brain-cli/src/index.ts", "export const a = 1;\n");
  await write("packages/brain-cli/CHANGELOG.md", "# @rizom/brain\n");
  await write(".changeset/pre.json", '{ "mode": "pre" }\n');
  await write(".changeset/pre/early.md", "---\n---\n\nEarly.\n");
  await write(".changeset/README.md", "# Changesets\n");
  await write("README.md", "# Repository\n");
  candidate = await commit("chore(release): version packages");
  // A changeset that lands with no code after the nomination; the exit
  // consumes it.
  await write(".changeset/core--late.md", "---\n---\n\nLate.\n");
  await commit("docs: a late changeset");
});

afterEach(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe("verifyStableCandidate", () => {
  test("accepts the candidate's source plus what the exit writes", async () => {
    const release = await exitPrerelease();

    expect(await verify(release)).toBe(`verified ${candidate}`);
  });

  test("resolves the nominated alpha version to the commit npm records", async () => {
    const release = await exitPrerelease();

    expect(await verify(release, alpha)).toBe(`verified ${candidate}`);
  });

  test("lists every path that changed after the candidate", async () => {
    await write("packages/brain-cli/src/index.ts", "export const a = 2;\n");
    await write("packages/brain-cli/src/added.ts", "export const b = 1;\n");
    await rm(join(repo, "README.md"));
    await write(".changeset/core--pending.md", "---\n---\n\nPending.\n");
    await commit("feat: after the nomination");
    const release = await exitPrerelease();

    expect(await verify(release)).toBe(
      `${release} differs from the nominated candidate ${candidate} beyond what the prerelease exit writes:\n` +
        [
          "- A .changeset/core--pending.md",
          "- D README.md",
          "- A packages/brain-cli/src/added.ts",
          "- M packages/brain-cli/src/index.ts",
        ].join("\n"),
    );
  });

  test("refuses a manifest change beyond versions and internal pins", async () => {
    const release = await exitPrerelease();
    await write(
      BRAIN_MANIFEST,
      manifest({
        name: "@rizom/brain",
        version: "0.2.0",
        dependencies: { zod: "^4.1.0" },
        peerDependencies: { "@rizom/site": "0.2.0" },
      }),
    );
    const edited = await commit("fix: a dependency after the exit");

    expect(await verify(edited)).toContain(`\n- M ${BRAIN_MANIFEST}`);
    expect(await verify(release)).toBe(`verified ${candidate}`);
  });

  test("refuses a nominated version npm records no source for", async () => {
    const release = await exitPrerelease();

    expect(await verify(release, alpha, registry({}))).toBe(
      `npm records no source commit for @rizom/brain@${alpha}.`,
    );
  });

  test("refuses a gitHead that declares another version", async () => {
    const release = await exitPrerelease();
    const other = "0.2.0-alpha.6";

    expect(await verify(release, other, registry({ [other]: candidate }))).toBe(
      `@rizom/brain@${other} names ${candidate} as its source, but that commit declares ${alpha} version.`,
    );
  });

  test("refuses a release that does not descend from the candidate", async () => {
    await git("checkout", "--quiet", "--orphan", "unrelated");
    const unrelated = await commit("unrelated history");

    expect(await verify(unrelated)).toBe(
      `${unrelated} does not descend from the nominated candidate ${candidate}.`,
    );
  });

  test("refuses a nomination that is neither an alpha nor a commit", async () => {
    const release = await exitPrerelease();

    expect(await verify(release, "latest")).toContain(
      "must be an @rizom/brain alpha version",
    );
  });
});
