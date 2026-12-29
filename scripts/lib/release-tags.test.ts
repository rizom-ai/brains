import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getErrorMessage } from "@brains/utils/error";
import {
  pushReleaseTags,
  type PublishedFrom,
  type TaggedPackage,
} from "./release-tags";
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

let root: string;
let origin: string;
let runner: string;
/** Published c@3.0.0 before tagging began. */
let seed: string;
/** The commit that introduced tagging. */
let epoch: string;
/** The version commit that published a@1.1.0 and b@1.1.0. */
let release: string;

async function git(cwd: string, ...args: string[]): Promise<string> {
  const result = await gitIn(cwd, env)(args);
  if (result.exitCode !== 0)
    throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout;
}

async function writeVersions(versions: Record<string, string>): Promise<void> {
  await Promise.all(
    Object.entries(versions).map(([dir, version]) =>
      Bun.write(
        join(runner, dir, "package.json"),
        `${JSON.stringify({ name: `@x/${dir}`, version }, null, 2)}\n`,
      ),
    ),
  );
}

async function commit(message: string): Promise<string> {
  await git(runner, "add", "-A");
  await git(runner, "commit", "--quiet", "--allow-empty", "-m", message);
  await git(runner, "push", "--quiet", "origin", "HEAD:main");
  return git(runner, "rev-parse", "HEAD");
}

const released = { a: "1.1.0", b: "1.1.0", c: "3.0.0" };

/** The lane's packages as the checkout declares them. */
const lane: TaggedPackage[] = Object.entries(released).map(
  ([dir, version]) => ({ name: `@x/${dir}`, version }),
);

/** What npm records: c from before tagging, a and b from the release. */
function registry(
  overrides: Record<string, string | undefined> = {},
): PublishedFrom {
  const sources: Record<string, string | undefined> = {
    "@x/a@1.1.0": release,
    "@x/b@1.1.0": release,
    "@x/c@3.0.0": seed,
    ...overrides,
  };
  return async (name, version) => sources[`${name}@${version}`];
}

function tag(
  publishedFrom: PublishedFrom = registry(),
): ReturnType<typeof pushReleaseTags> {
  return pushReleaseTags({
    git: gitIn(runner, env),
    packages: lane,
    publishedFrom,
    epoch,
    log: (): void => {},
  });
}

function refusal(pending: Promise<unknown>): Promise<string> {
  return pending.then(
    () => "tagged",
    (error: unknown) => getErrorMessage(error),
  );
}

/** Each tag on origin with its object type and commit. */
async function originTags(): Promise<string[]> {
  const listing = await git(
    origin,
    "for-each-ref",
    "--format=%(refname:short) %(objecttype) %(*objectname)%(objectname)",
    "refs/tags",
  );
  return listing === ""
    ? []
    : listing.split("\n").map((line) => {
        const [name, type, ids = ""] = line.split(" ");
        // An annotated tag prints its commit, then its own id.
        return `${name} ${type} ${type === "tag" ? ids.slice(0, 40) : ids}`;
      });
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "release-tags-"));
  origin = join(root, "origin.git");
  runner = join(root, "runner");
  await git(root, "init", "--quiet", "--bare", "--initial-branch=main", origin);
  await git(root, "clone", "--quiet", origin, runner);
  await git(runner, "checkout", "--quiet", "-b", "main");
  await writeVersions({ a: "1.0.0", b: "1.0.0", c: "3.0.0" });
  seed = await commit("seed");
  await Bun.write(join(runner, "tagging.ts"), "// tags releases\n");
  epoch = await commit("feat: tag releases");
  await writeVersions(released);
  release = await commit("chore(release): version packages");
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("pushReleaseTags", () => {
  test("tags each version published since tagging began, annotated, on origin", async () => {
    expect(await tag()).toEqual({
      pushed: ["@x/a@1.1.0", "@x/b@1.1.0"],
      existing: [],
    });
    expect(await originTags()).toEqual([
      `@x/a@1.1.0 tag ${release}`,
      `@x/b@1.1.0 tag ${release}`,
    ]);
  });

  test("a rerun finds its tags on origin and pushes nothing", async () => {
    await tag();
    const before = await originTags();

    expect(await tag()).toEqual({
      pushed: [],
      existing: ["@x/a@1.1.0", "@x/b@1.1.0"],
    });
    expect(await originTags()).toEqual(before);
  });

  test("a rerun on a new version commit still tags the commit npm records", async () => {
    // Re-running the failed job versions its source again: a second version
    // commit with the same versions, which joins main through a merge.
    await git(runner, "checkout", "--quiet", "--detach", epoch);
    await writeVersions(released);
    await git(runner, "add", "-A");
    await git(runner, "commit", "--quiet", "-m", "chore(release): again");

    await tag();

    expect(await originTags()).toEqual([
      `@x/a@1.1.0 tag ${release}`,
      `@x/b@1.1.0 tag ${release}`,
    ]);
  });

  test("a later run on a moved main finishes what a failed run left", async () => {
    await Bun.write(join(runner, "notes.md"), "later\n");
    await commit("docs: notes");

    expect(await tag()).toMatchObject({
      pushed: ["@x/a@1.1.0", "@x/b@1.1.0"],
    });
    expect(await originTags()).toContain(`@x/a@1.1.0 tag ${release}`);
  });

  test("pushes the tags changeset publish left on the commit as they are", async () => {
    await git(runner, "tag", "-a", "@x/a@1.1.0", "-m", "@x/a@1.1.0");
    const local = await git(runner, "rev-parse", "refs/tags/@x/a@1.1.0");

    await tag();

    expect(await git(origin, "rev-parse", "refs/tags/@x/a@1.1.0")).toBe(local);
  });

  test("turns a lightweight tag on the commit into an annotated one", async () => {
    await git(runner, "tag", "@x/a@1.1.0");

    await tag();

    expect(await originTags()).toContain(`@x/a@1.1.0 tag ${release}`);
  });

  test("refuses a version origin tagged on another commit, and pushes none", async () => {
    await git(runner, "tag", "-a", "@x/b@1.1.0", "-m", "elsewhere", seed);
    await git(runner, "push", "--quiet", "origin", "refs/tags/@x/b@1.1.0");
    await git(runner, "tag", "--delete", "@x/b@1.1.0");

    expect(await refusal(tag())).toBe(
      `Release tags already name other commits than the versions were published from:\n- @x/b@1.1.0 is on ${seed} on origin, not ${release}`,
    );
    expect(await originTags()).toEqual([`@x/b@1.1.0 tag ${seed}`]);
  });

  test("refuses a local tag on another commit that origin lacks", async () => {
    await git(runner, "tag", "-a", "@x/a@1.1.0", "-m", "elsewhere", seed);

    expect(await refusal(tag())).toBe(
      `Release tags already name other commits than the versions were published from:\n- @x/a@1.1.0 is on ${seed} locally, not ${release}`,
    );
    expect(await originTags()).toEqual([]);
  });

  test("leaves a version npm does not have untagged", async () => {
    expect(await tag(registry({ "@x/b@1.1.0": undefined }))).toEqual({
      pushed: ["@x/a@1.1.0"],
      existing: [],
    });
  });

  test("refuses a source commit this clone does not have", async () => {
    const missing = "0".repeat(40);

    expect(await refusal(tag(registry({ "@x/a@1.1.0": missing })))).toBe(
      `npm records @x/a@1.1.0 as published from ${missing}, which this clone does not have.`,
    );
    expect(await originTags()).toEqual([]);
  });
});
