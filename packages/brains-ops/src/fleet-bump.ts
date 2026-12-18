import { existsSync } from "node:fs";
import { lstat, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isMap, parseDocument } from "yaml";
import { loadPilotRegistry } from "./load-registry";
import {
  cohortSchema,
  exactVersionSchema,
  handleSchema,
  userSchema,
} from "./schema";
import { type StressCommandRunner } from "./stress-command";

export interface FleetBumpOptions {
  /** Trusted operator checkout. Work on a detached copy of origin/main. */
  repo: string;
  target: string;
  brain?: string;
  site?: string;
  contains?: string;
  brains?: string;
}

export interface FleetBumpDependencies {
  exec: StressCommandRunner;
  lockImages: (repo: string, env: Record<string, string>) => Promise<string[]>;
  makeTempDir: (prefix: string) => Promise<string>;
  log: (line: string) => void;
}

export interface FleetBumpResult {
  success: boolean;
  message: string;
}

class BumpRefusal extends Error {}

function parseMapping(text: string): ReturnType<typeof parseDocument> {
  const document = parseDocument(text, { keepSourceTokens: true });
  if (document.errors.length > 0 || !isMap(document.contents))
    throw new BumpRefusal("expected a YAML mapping");
  return document;
}

/** Sets a cohort's brain version, keeping the file's comments. */
export function setCohortBrainVersion(text: string, version: string): string {
  exactVersionSchema.parse(version);
  const document = parseMapping(text);
  if (document.get("brainVersionOverride") === version)
    throw new BumpRefusal(`already at brain ${version}`);
  document.set("brainVersionOverride", version);
  cohortSchema.parse(document.toJS());
  return document.toString({ lineWidth: 0 });
}

/** Sets a user's published site version, keeping the file's comments. */
export function setUserSiteVersion(
  text: string,
  version: string,
): { text: string; sitePackage: string } {
  exactVersionSchema.parse(version);
  const document = parseMapping(text);
  const sitePackage = document.getIn(["siteOverride", "package"]);
  if (
    typeof sitePackage !== "string" ||
    !/^@rizom\/[a-z0-9][a-z0-9._-]*$/.test(sitePackage)
  )
    throw new BumpRefusal("this user has no published @rizom site to pin");
  if (document.getIn(["siteOverride", "version"]) === version)
    throw new BumpRefusal(`already at site ${version}`);
  document.setIn(["siteOverride", "version"], version);
  userSchema.parse(document.toJS());
  return { text: document.toString({ lineWidth: 0 }), sitePackage };
}

const sha = /^[0-9a-f]{40}$/;

/** Only newly created lock pairs, never changed or deleted reviewed inputs. */
function newLockFiles(locks: string[]): string[] {
  return locks.flatMap((line) => {
    const match =
      /^(created|existing): ([a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127})$/.exec(line);
    if (!match) throw new BumpRefusal("Unrecognized runtime lock result");
    if (match[1] === "existing") return [];
    const root = `deploy/runtime/${match[2]}`;
    return [`${root}/package.json`, `${root}/bun.lock`];
  });
}

/** Propose changes. The identity preparing dependencies must not approve them. */
export async function runFleetBump(
  options: FleetBumpOptions,
  deps: FleetBumpDependencies,
): Promise<FleetBumpResult> {
  const { repo, target, brain, site, contains } = options;
  const version = brain ?? site;
  if (!version || !!brain === !!site)
    return { success: false, message: "Pass exactly one of --brain or --site" };
  if (
    !handleSchema.safeParse(target).success ||
    !exactVersionSchema.safeParse(version).success ||
    (contains !== undefined && !/^[0-9a-f]{7,40}$/.test(contains))
  )
    return {
      success: false,
      message: "Expected a target slug, exact version and optional commit SHA",
    };
  const must = async (
    command: string,
    args: string[],
    cwd?: string,
  ): Promise<string> => {
    const result = await deps.exec(command, args, cwd ? { cwd } : {});
    if (result.exitCode !== 0)
      throw new BumpRefusal(
        `${command} ${args[0]} failed; inspect local and remote state before retrying`,
      );
    return result.stdout;
  };
  const worktree = await deps.makeTempDir("fleet-bump-");
  const git = (...args: string[]): Promise<string> =>
    must("git", args, worktree).then((output) => output.trimEnd());
  let attached = false;
  try {
    await must("git", ["-C", repo, "fetch", "-q", "origin", "main"]);
    await must("git", [
      "-C",
      repo,
      "worktree",
      "add",
      "--detach",
      worktree,
      "origin/main",
    ]);
    attached = true;
    const base = await git("rev-parse", "HEAD");
    if (!sha.test(base))
      throw new BumpRefusal("Expected the full main revision");
    const file = `${brain ? "cohorts" : "users"}/${target}.yaml`;
    const path = join(worktree, file);
    if (!existsSync(path)) {
      const cohort =
        brain &&
        (await loadPilotRegistry(worktree)).users.find(
          (user) => user.handle === target,
        )?.cohort;
      throw new BumpRefusal(
        cohort
          ? `Brain versions are pinned per cohort: bump cohort ${cohort}`
          : `No ${brain ? "cohort" : "user"} named ${target}`,
      );
    }
    if (
      !(await lstat(dirname(path))).isDirectory() ||
      !(await lstat(path)).isFile()
    )
      throw new BumpRefusal("Expected a regular pin file");
    const prior = await readFile(path, "utf8");
    const { text, sitePackage: pkg } = brain
      ? {
          text: setCohortBrainVersion(prior, version),
          sitePackage: "@rizom/brain",
        }
      : setUserSiteVersion(prior, version);
    const release = (
      await must("npm", ["view", `${pkg}@${version}`, "gitHead"])
    ).trim();
    if (!sha.test(release))
      throw new BumpRefusal(`${pkg}@${version} has no release commit`);
    if (contains) {
      const brains = options.brains ?? join(repo, "..", "brains");
      await must("git", ["-C", brains, "fetch", "-q", "origin"]);
      const ancestor = await deps.exec("git", [
        "-C",
        brains,
        "merge-base",
        "--is-ancestor",
        contains,
        release,
      ]);
      if (ancestor.exitCode !== 0)
        throw new BumpRefusal(
          `${pkg}@${version} (release ${release}) does not contain ${contains}`,
        );
    }
    await writeFile(path, text);
    const cache = await deps.makeTempDir("fleet-bump-cache-");
    const locks = await deps
      .lockImages(worktree, {
        BUN_INSTALL_CACHE_DIR: cache,
      })
      .finally(() => rm(cache, { recursive: true, force: true }));
    const added = newLockFiles(locks);
    await git("add", "--", file, ...added);
    const diff = await git(
      "diff",
      "--cached",
      "--no-renames",
      "--raw",
      "-z",
      base,
    );
    const expected = [file, ...added].sort();
    const entries = diff.split("\0");
    if (
      entries.pop() !== "" ||
      entries.length !== expected.length * 2 ||
      !expected.every((name, index) => {
        const change =
          name === file
            ? /^:100644 100644 [a-f0-9]+ [a-f0-9]+ M$/
            : /^:000000 100644 0+ [a-f0-9]+ A$/;
        return (
          entries[2 * index + 1] === name &&
          change.test(entries[2 * index] ?? "")
        );
      }) ||
      (await must("git", ["show", `:${file}`], worktree)) !== text
    )
      throw new BumpRefusal("Unexpected staged release changes");
    const tree = await git("write-tree");
    const what = brain ? "brain" : "site";
    const subject = `chore(fleet): bump ${target} ${what} to ${version}`;
    const branch = `work/bump-${target}-${what}-${version}`;
    await git(
      "commit",
      "-s",
      "-q",
      "-m",
      `${subject}\n\nRelease commit ${release}.`,
    );
    const head = await git("rev-parse", "HEAD");
    if (
      !sha.test(tree) ||
      !sha.test(head) ||
      (await git("log", "-1", "--format=%P %T", head)) !== `${base} ${tree}`
    )
      throw new BumpRefusal("Proposal changed during commit");
    const ref = `refs/heads/${branch}`;
    const remote = await git(
      "ls-remote",
      "--refs",
      "origin",
      "refs/heads/main",
      ref,
    );
    if (remote !== `${base}\trefs/heads/main`)
      throw new BumpRefusal("Main moved or proposal branch already exists");
    await git("push", "-q", "origin", `${head}:${ref}`);
    const url = (
      await must(
        "gh",
        [
          "pr",
          "create",
          "--base",
          "main",
          "--head",
          branch,
          "--title",
          subject,
          "--body",
          `${pkg}@${version}, release commit ${release}.\n\nBase ${base}; proposed head ${head}. Review the pin and any new runtime inputs before merge.\n\n${locks.join("\n")}`,
        ],
        worktree,
      )
    ).trim();
    deps.log(`opened ${url}`);
    return {
      success: true,
      message: `Proposed ${url} at ${head}. Not merged or deployed.`,
    };
  } catch (error) {
    if (error instanceof BumpRefusal)
      return { success: false, message: error.message };
    throw error;
  } finally {
    if (attached)
      await deps.exec("git", [
        "-C",
        repo,
        "worktree",
        "remove",
        "--force",
        worktree,
      ]);
  }
}
