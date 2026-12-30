import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getErrorMessage } from "@brains/utils/error";
import { BRAIN_MANIFEST } from "./graduation";
import {
  NOMINATION_FILE,
  SITE_MANIFEST,
  preflightAlphas,
  siteLaneScope,
  verifyStableCandidate,
  type Nomination,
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

const brainAlpha = "0.2.0-alpha.7";
const siteAlpha = "0.2.0-alpha.3";

/** The site lane bundles shared/engine; packages/core-only is not its input. */
const siteScope = siteLaneScope(
  [
    { name: "@rizom/site", dir: "packages/site", dependencies: ["@x/engine"] },
    { name: "@x/engine", dir: "shared/engine", dependencies: [] },
    { name: "@x/core-only", dir: "packages/core-only", dependencies: [] },
  ],
  ["@rizom/site"],
);

let repo: string;
/** The nominated Site alpha's version commit. */
let siteCommit: string;
/** The nominated Brain alpha's version commit, after the Site alpha. */
let brainCommit: string;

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

function json(fields: unknown): string {
  return `${JSON.stringify(fields, null, 2)}\n`;
}

function lockfile(brain: string, site: string, pin = site): string {
  return json({
    lockfileVersion: 3,
    workspaces: {
      "packages/brain-cli": {
        name: "@rizom/brain",
        version: brain,
        dependencies: { zod: "^4.0.0" },
        peerDependencies: { "@rizom/site": pin },
      },
      "packages/site": { name: "@rizom/site", version: site },
    },
    packages: { zod: ["zod@4.0.0", "", {}, "sha512-original"] },
  });
}

async function writeVersions(brain: string, site: string): Promise<void> {
  await write("bun.lock", lockfile(brain, site));
  await write(
    BRAIN_MANIFEST,
    json({
      name: "@rizom/brain",
      version: brain,
      dependencies: { zod: "^4.0.0" },
      peerDependencies: { "@rizom/site": site },
    }),
  );
  await write(SITE_MANIFEST, json({ name: "@rizom/site", version: site }));
}

function nomination(): Nomination {
  return {
    "@rizom/brain": { version: brainAlpha, commit: brainCommit },
    "@rizom/site": { version: siteAlpha, commit: siteCommit },
  };
}

/** The reviewed exit state: pre.json in exit mode and the nomination. */
async function exitState(nominated: unknown = nomination()): Promise<string> {
  await write(".changeset/pre.json", '{ "mode": "exit" }\n');
  if (nominated !== null) await write(NOMINATION_FILE, json(nominated));
  await write(
    "docs/public-release/evidence/AUTHORING_0.2.md",
    `Nominated ${brainAlpha}.\n`,
  );
  return commit("chore: exit prerelease");
}

/** The stable version commit Core Release writes on the exit state. */
async function versionCommit(): Promise<string> {
  await writeVersions("0.2.0", "0.2.0");
  await write(
    "packages/brain-cli/CHANGELOG.md",
    "# @rizom/brain\n\n## 0.2.0\n",
  );
  await rm(join(repo, ".changeset/pre.json"));
  await rm(join(repo, ".changeset/pre"), { recursive: true });
  await rm(join(repo, ".changeset/core--late.md"));
  await rm(join(repo, ".changeset/core--pending.md"), { force: true });
  await rm(join(repo, NOMINATION_FILE), { force: true });
  return commit("chore(release): version packages");
}

function registry(
  sources: Record<string, string> = {
    [`@rizom/brain@${brainAlpha}`]: brainCommit,
    [`@rizom/site@${siteAlpha}`]: siteCommit,
  },
): RegistryGitHead {
  return async (name, version) => sources[`${name}@${version}`];
}

function verify(
  release: string,
  registryGitHead: RegistryGitHead = registry(),
): Promise<string> {
  return verifyStableCandidate({
    git: gitIn(repo, env),
    release,
    registryGitHead,
    siteScope,
  }).then(
    ({ exitState: carried }) => `verified from ${carried}`,
    (error: unknown) => getErrorMessage(error),
  );
}

beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "stable-candidate-"));
  await git("init", "--quiet", "--initial-branch=main");
  await writeVersions("0.2.0-alpha.6", siteAlpha);
  await write("shared/engine/src.ts", "export const engine = 1;\n");
  await write("packages/core-only/src.ts", "export const core = 1;\n");
  await write("packages/brain-cli/CHANGELOG.md", "# @rizom/brain\n");
  await write(".changeset/pre.json", '{ "mode": "pre" }\n');
  await write(".changeset/pre/early.md", "---\n---\n\nEarly.\n");
  await write(".changeset/README.md", "# Changesets\n");
  await write("README.md", "# Repository\n");
  siteCommit = await commit("chore(release): version site and theme packages");
  // A core change after the Site alpha, released as the Brain alpha.
  await write("packages/core-only/src.ts", "export const core = 2;\n");
  await writeVersions(brainAlpha, siteAlpha);
  brainCommit = await commit("chore(release): version packages");
  // A changeset that lands with no code after the nomination; the exit
  // consumes it.
  await write(".changeset/core--late.md", "---\n---\n\nLate.\n");
  await commit("docs: a late changeset");
});

afterEach(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe("preflightAlphas", () => {
  const check = (registryGitHead = registry()): Promise<string> =>
    preflightAlphas({ git: gitIn(repo, env), registryGitHead, siteScope });

  test("compares committed alphas without writing an exit or a nomination", async () => {
    const head = await git("rev-parse", "HEAD");
    expect(await check()).toBe(head);
    expect(await git("status", "--porcelain")).toBe("");
    expect(await verify(head)).toContain("not a prerelease exit");
  });

  test("requires new Site evidence when its build inputs changed before the Brain alpha", async () => {
    await write(
      "bun.lock",
      lockfile(brainAlpha, siteAlpha).replace(
        "sha512-original",
        "sha512-changed",
      ),
    );
    brainCommit = await commit("chore(release): version packages");
    await expect(check()).rejects.toThrow(
      `differs from the published @rizom/site@${siteAlpha}`,
    );
    await expect(check()).rejects.toThrow("- M bun.lock");
  });

  test("rejects an unpublished alpha and source changes after a published alpha", async () => {
    await expect(check(registry({}))).rejects.toThrow(
      `no source commit for @rizom/brain@${brainAlpha}`,
    );
    await write("packages/core-only/src.ts", "changed\n");
    await commit("fix: not published yet");
    await expect(check()).rejects.toThrow("- M packages/core-only/src.ts");
  });

  test("cannot replace the exit check, even when the nomination is missing", async () => {
    await exitState(null);
    await expect(check()).rejects.toThrow("requires prerelease mode");
  });
});

describe("verifyStableCandidate", () => {
  test("accepts the exit state and its stable version commit", async () => {
    const carried = await exitState();
    const release = await versionCommit();

    expect(await verify(carried)).toBe(`verified from ${carried}`);
    expect(await verify(release)).toBe(`verified from ${carried}`);
  });

  test.each([
    ["wrong workspace version", lockfile("0.2.1", "0.2.0")],
    ["wrong internal pin", lockfile("0.2.0", "0.2.0", "0.2.1")],
    ["external range", lockfile("0.2.0", "0.2.0").replace("^4.0.0", "^4.1.0")],
    [
      "resolution",
      lockfile("0.2.0", "0.2.0").replace("zod@4.0.0", "zod@4.0.1"),
    ],
    ["invalid lockfile", "not a lockfile"],
  ])("refuses a %s alongside real version rewrites", async (_, lock) => {
    await exitState();
    await versionCommit();
    await write("bun.lock", lock);
    await git("add", "bun.lock");
    await git("commit", "--quiet", "--amend", "--no-edit");
    expect(await verify("HEAD")).toContain("- M bun.lock");
  });

  test("is no check for an ordinary alpha or a later stable release", async () => {
    const alpha = await git("rev-parse", "HEAD");
    expect(await verify(alpha)).toBe(
      `${alpha} is not a prerelease exit: neither it nor its parent carries .changeset/pre.json in exit mode.`,
    );

    await exitState();
    await versionCommit();
    await write("packages/core-only/src.ts", "export const core = 3;\n");
    const patch = await commit("fix: after 0.2.0");
    expect(await verify(patch)).toContain(`${patch} is not a prerelease exit`);
  });

  test("refuses an exit state without a nomination", async () => {
    const carried = await exitState(null);

    expect(await verify(carried)).toBe(
      `The exit state ${carried} carries no ${NOMINATION_FILE}; commit the nominated alphas with it.`,
    );
  });

  test("refuses a nomination its schema rejects", async () => {
    const carried = await exitState({
      "@rizom/brain": { version: brainAlpha, commit: "HEAD" },
    });

    const refusal = await verify(carried);
    expect(refusal).toContain(`${NOMINATION_FILE} at ${carried} is invalid`);
    expect(refusal).toContain("must be a full 40-character commit id");
    expect(refusal).toContain("@rizom/site");
  });

  test("refuses a nominated version npm records no source for", async () => {
    const carried = await exitState();

    expect(
      await verify(
        carried,
        registry({ [`@rizom/brain@${brainAlpha}`]: brainCommit }),
      ),
    ).toBe(`npm records no source commit for @rizom/site@${siteAlpha}.`);
  });

  test("refuses a nominated commit npm does not record for that version", async () => {
    const carried = await exitState();

    expect(
      await verify(
        carried,
        registry({ [`@rizom/brain@${brainAlpha}`]: siteCommit }),
      ),
    ).toBe(
      `npm records @rizom/brain@${brainAlpha} as published from ${siteCommit}, not the nominated ${brainCommit}.`,
    );
  });

  test("refuses an exit state that declares a later alpha", async () => {
    await writeVersions("0.2.0-alpha.8", siteAlpha);
    await commit("chore(release): version packages");
    const carried = await exitState();

    expect(await verify(carried)).toBe(
      `The exit state ${carried} declares @rizom/brain@0.2.0-alpha.8, not the nominated ${brainAlpha}. Nominate the alpha it declares.`,
    );
  });

  test("lists every path that changed after the Brain alpha", async () => {
    await write("packages/core-only/src.ts", "export const core = 4;\n");
    await write("packages/core-only/added.ts", "export const b = 1;\n");
    await rm(join(repo, "README.md"));
    await write(".changeset/core--pending.md", "---\n---\n\nPending.\n");
    await commit("feat: after the nomination");
    await exitState();
    const release = await versionCommit();

    expect(await verify(release)).toBe(
      `${release} differs from the nominated @rizom/brain@${brainAlpha} (${brainCommit}) beyond what the prerelease exit writes:\n` +
        [
          "- D README.md",
          "- A packages/core-only/added.ts",
          "- M packages/core-only/src.ts",
        ].join("\n"),
    );
  });

  test("refuses a manifest change beyond versions and internal pins", async () => {
    await exitState();
    await versionCommit();
    await write(
      BRAIN_MANIFEST,
      json({
        name: "@rizom/brain",
        version: "0.2.0",
        dependencies: { zod: "^4.1.0" },
        peerDependencies: { "@rizom/site": "0.2.0" },
      }),
    );
    await git("add", "-A");
    await git("commit", "--quiet", "--amend", "--no-edit");
    const release = await git("rev-parse", "HEAD");

    expect(await verify(release)).toContain(`\n- M ${BRAIN_MANIFEST}`);
  });

  test("refuses a change to what the site lane bundles after the Site alpha", async () => {
    // Rewrite history so the Brain alpha carries an engine change that no
    // Site alpha released.
    await git("reset", "--quiet", "--hard", siteCommit);
    await write("shared/engine/src.ts", "export const engine = 2;\n");
    await writeVersions(brainAlpha, siteAlpha);
    brainCommit = await commit("chore(release): version packages");
    await write(".changeset/core--late.md", "---\n---\n\nLate.\n");
    await commit("docs: a late changeset");
    await exitState();
    const release = await versionCommit();

    expect(await verify(release)).toBe(
      `${release} differs from the nominated @rizom/site@${siteAlpha} (${siteCommit}) beyond what the prerelease exit writes:\n- M shared/engine/src.ts`,
    );
  });

  test("refuses a release that does not descend from the nominated alphas", async () => {
    const nominated = nomination();
    await git("checkout", "--quiet", "--orphan", "unrelated");
    await writeVersions(brainAlpha, siteAlpha);
    const carried = await exitState(nominated);

    expect(await verify(carried)).toBe(
      `${carried} does not descend from the nominated @rizom/brain@${brainAlpha} (${brainCommit}).`,
    );
  });
});

describe("siteLaneScope", () => {
  test("covers the lane, what it bundles transitively, and root files, but not peers", () => {
    const scope = siteLaneScope(
      [
        {
          name: "@rizom/site",
          dir: "packages/site",
          dependencies: ["@x/engine"],
        },
        { name: "@x/engine", dir: "shared/engine", dependencies: ["@x/util"] },
        { name: "@x/util", dir: "shared/util", dependencies: ["zod"] },
        { name: "@rizom/brain", dir: "packages/brain-cli", dependencies: [] },
      ],
      ["@rizom/site"],
    );

    expect(
      [
        "packages/site/src/index.ts",
        "shared/engine/src.ts",
        "shared/util/src.ts",
        "bun.lock",
        "packages/brain-cli/src/index.ts",
        "packages/site-extra/src.ts",
        "docs/guide.md",
      ].filter(scope),
    ).toEqual([
      "packages/site/src/index.ts",
      "shared/engine/src.ts",
      "shared/util/src.ts",
      "bun.lock",
    ]);
  });
});
