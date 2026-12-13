import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { FetchLike } from "@brains/utils/fetch-like";
import { isMap, parseDocument } from "yaml";
import { loadPilotRegistry } from "./load-registry";
import { cohortSchema, exactVersionSchema, userSchema } from "./schema";
import {
  commandError,
  type StressCommandResult,
  type StressCommandRunner,
} from "./stress-command";

export interface FleetBumpOptions {
  /** A rover-pilot checkout; only its remote is used, never its files. */
  repo: string;
  /** A cohort id (brain version) or a user handle (site version). */
  target: string;
  brain?: string;
  site?: string;
  /** A brains commit the release must contain. */
  contains?: string;
  /** The brains checkout `contains` is checked in. */
  brains?: string;
}

export interface FleetBumpDependencies {
  exec: StressCommandRunner;
  /** Locks every runtime image the fleet declares; returns one line each. */
  lockImages: (repo: string, env: Record<string, string>) => Promise<string[]>;
  fetchImpl: FetchLike;
  sleep: (ms: number) => Promise<void>;
  now: () => Date;
  makeTempDir: (prefix: string) => Promise<string>;
  log: (line: string) => void;
}

export interface FleetBumpResult {
  success: boolean;
  message: string;
}

/** Workflows a pin change starts, in the order they must succeed. */
const WORKFLOWS = ["Build", "Reconcile", "Deploy"] as const;
const POLL_MS = 15_000;
/** Polls before a run must have started, and before it must have finished. */
const START_POLLS = 40;
const FINISH_POLLS = 240;
const MERGE_POLLS = 60;
const HEALTH_POLLS = 40;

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
  if (typeof sitePackage !== "string" || !sitePackage.startsWith("@rizom/"))
    throw new BumpRefusal("this user has no published @rizom site to pin");
  if (document.getIn(["siteOverride", "version"]) === version)
    throw new BumpRefusal(`already at site ${version}`);
  document.setIn(["siteOverride", "version"], version);
  userSchema.parse(document.toJS());
  return { text: document.toString({ lineWidth: 0 }), sitePackage };
}

/**
 * Moves a cohort to a brain release, or a user to a site release, end to end:
 * a fresh worktree of origin/main, the release check, the pin, the runtime
 * lock, a merged PR, the Build → Reconcile → Deploy runs, and each instance's
 * readiness. The operator's checkout is never touched.
 */
export async function runFleetBump(
  options: FleetBumpOptions,
  deps: FleetBumpDependencies,
): Promise<FleetBumpResult> {
  if (!options.brain === !options.site)
    return { success: false, message: "Pass exactly one of --brain or --site" };
  const must = async (
    command: string,
    args: readonly string[],
    cwd?: string,
  ): Promise<StressCommandResult> => {
    const result = await deps.exec(command, args, cwd ? { cwd } : {});
    if (result.exitCode !== 0) throw commandError(command, args, result);
    return result;
  };

  await must("git", ["-C", options.repo, "fetch", "-q", "origin", "main"]);
  const worktree = await deps.makeTempDir("fleet-bump-");
  await must("git", [
    "-C",
    options.repo,
    "worktree",
    "add",
    "--detach",
    worktree,
    "origin/main",
  ]);
  try {
    return await bumpIn(worktree, options, deps, must);
  } catch (error) {
    if (error instanceof BumpRefusal)
      return { success: false, message: error.message };
    throw error;
  } finally {
    await deps.exec("git", [
      "-C",
      options.repo,
      "worktree",
      "remove",
      "--force",
      worktree,
    ]);
  }
}

type Must = (
  command: string,
  args: readonly string[],
  cwd?: string,
) => Promise<StressCommandResult>;

async function bumpIn(
  worktree: string,
  options: FleetBumpOptions,
  deps: FleetBumpDependencies,
  must: Must,
): Promise<FleetBumpResult> {
  const { target } = options;
  const cohortFile = join(worktree, "cohorts", `${target}.yaml`);
  const userFile = join(worktree, "users", `${target}.yaml`);
  const registry = await loadPilotRegistry(worktree);

  const edit = await (async (): Promise<{
    file: string;
    text: string;
    pkg: string;
    version: string;
    what: string;
  }> => {
    if (options.brain) {
      if (!existsSync(cohortFile)) {
        const cohort = registry.users.find((u) => u.handle === target)?.cohort;
        throw new BumpRefusal(
          cohort
            ? `Brain versions are pinned per cohort: bump cohort ${cohort}`
            : `No cohort named ${target}`,
        );
      }
      return {
        file: cohortFile,
        text: setCohortBrainVersion(
          await readFile(cohortFile, "utf8"),
          options.brain,
        ),
        pkg: "@rizom/brain",
        version: options.brain,
        what: "brain",
      };
    }
    const version = options.site ?? "";
    if (!existsSync(userFile))
      throw new BumpRefusal(
        `Site versions are pinned per user: no user ${target}`,
      );
    const pinned = setUserSiteVersion(
      await readFile(userFile, "utf8"),
      version,
    );
    return {
      file: userFile,
      text: pinned.text,
      pkg: pinned.sitePackage,
      version,
      what: "site",
    };
  })();

  const head = (
    await must("npm", ["view", `${edit.pkg}@${edit.version}`, "gitHead"])
  ).stdout.trim();
  if (!/^[0-9a-f]{40}$/.test(head))
    throw new BumpRefusal(`${edit.pkg}@${edit.version} has no release commit`);
  if (options.contains) {
    const brains = options.brains ?? join(options.repo, "..", "brains");
    await must("git", ["-C", brains, "fetch", "-q", "origin"]);
    const ancestor = await deps.exec("git", [
      "-C",
      brains,
      "merge-base",
      "--is-ancestor",
      options.contains,
      head,
    ]);
    if (ancestor.exitCode !== 0)
      throw new BumpRefusal(
        `${edit.pkg}@${edit.version} (release ${head}) does not contain ${options.contains}`,
      );
  }

  await writeFile(edit.file, edit.text);
  // A fresh cache: a release published minutes ago is not in a warm one.
  const cache = await deps.makeTempDir("fleet-bump-cache-");
  const locks = await deps.lockImages(worktree, {
    BUN_INSTALL_CACHE_DIR: cache,
  });
  deps.log(locks.join("\n"));

  const subject = `chore(fleet): bump ${target} ${edit.what} to ${edit.version}`;
  const branch = `work/bump-${target}-${edit.what}-${edit.version}`;
  await must("git", ["checkout", "-q", "-b", branch], worktree);
  await must("git", ["add", "-A"], worktree);
  await must(
    "git",
    ["commit", "-q", "-m", `${subject}\n\nRelease commit ${head}.`],
    worktree,
  );
  await must("git", ["push", "-q", "-u", "origin", branch], worktree);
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
        `${edit.pkg}@${edit.version}, release commit ${head}.\n\n${locks.join("\n")}`,
      ],
      worktree,
    )
  ).stdout.trim();
  const pr = url.split("/").at(-1) ?? "";
  deps.log(`opened ${url}`);

  const mergeable = await poll(deps, MERGE_POLLS, async () => {
    const state = (
      await must(
        "gh",
        [
          "pr",
          "view",
          pr,
          "--json",
          "mergeStateStatus",
          "--jq",
          ".mergeStateStatus",
        ],
        worktree,
      )
    ).stdout.trim();
    if (state === "DIRTY")
      throw new BumpRefusal(`PR ${url} conflicts with main`);
    return state === "CLEAN" ? state : undefined;
  });
  if (!mergeable)
    throw new BumpRefusal(`PR ${url} never became mergeable; left open`);
  const since = deps.now().toISOString();
  await must(
    "gh",
    [
      "pr",
      "merge",
      pr,
      "--merge",
      "--delete-branch",
      "--subject",
      `${subject} (#${pr})`,
    ],
    worktree,
  );
  deps.log(`merged ${url}`);

  const watched = await WORKFLOWS.reduce<Promise<string[] | FleetBumpResult>>(
    async (done, name) => {
      const lines = await done;
      if (!Array.isArray(lines)) return lines;
      const run = await watchRun(name, since, worktree, deps, must);
      if (run.conclusion !== "success")
        return {
          success: false,
          message: [...lines, `${name} ${run.conclusion}: ${run.url}`].join(
            "\n",
          ),
        };
      return [...lines, `${name} success: ${run.url}`];
    },
    Promise.resolve([`merged ${url}`]),
  );
  if (!Array.isArray(watched)) return watched;

  const members = registry.users.filter((user) =>
    edit.what === "brain" ? user.cohort === target : user.handle === target,
  );
  const health = await Promise.all(
    members.map(async (user) => {
      const ready = await poll(deps, HEALTH_POLLS, async () => {
        const response = await deps
          .fetchImpl(`https://${user.domain}/health/ready`)
          .catch(() => undefined);
        return response?.ok ? true : undefined;
      });
      return { domain: user.domain, ready: ready === true };
    }),
  );
  const lines = [
    ...watched,
    ...locks,
    ...health.map(
      ({ domain, ready }) => `${domain}: ${ready ? "ready" : "not ready"}`,
    ),
  ];
  return {
    success: health.every(({ ready }) => ready),
    message: lines.join("\n"),
  };
}

interface WorkflowRun {
  name: string;
  status: string;
  conclusion: string;
  createdAt: string;
  url: string;
}

async function watchRun(
  name: string,
  since: string,
  cwd: string,
  deps: FleetBumpDependencies,
  must: Must,
): Promise<WorkflowRun> {
  const latest = async (): Promise<WorkflowRun | undefined> => {
    const output = (
      await must(
        "gh",
        [
          "api",
          "repos/{owner}/{repo}/actions/runs?per_page=30",
          "--jq",
          '.workflow_runs[] | [.id, .name, .status, (.conclusion // ""), .created_at, .html_url] | @tsv',
        ],
        cwd,
      )
    ).stdout;
    return output
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split("\t"))
      .map(([, runName, status, conclusion, createdAt, url]) => ({
        name: runName ?? "",
        status: status ?? "",
        conclusion: conclusion ?? "",
        createdAt: createdAt ?? "",
        url: url ?? "",
      }))
      .filter((run) => run.name === name && run.createdAt >= since)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  };
  const started = await poll(deps, START_POLLS, latest);
  if (!started) throw new BumpRefusal(`${name} never started`);
  const finished = await poll(deps, FINISH_POLLS, async () => {
    const run = await latest();
    return run?.status === "completed" ? run : undefined;
  });
  if (!finished)
    throw new BumpRefusal(`${name} did not finish: ${started.url}`);
  deps.log(`${name} ${finished.conclusion}`);
  return finished;
}

/** Asks until `attempt` answers, sleeping between; undefined if it never does. */
async function poll<T>(
  deps: FleetBumpDependencies,
  remaining: number,
  attempt: () => Promise<T | undefined>,
): Promise<T | undefined> {
  const answer = await attempt();
  if (answer !== undefined || remaining <= 1) return answer;
  await deps.sleep(POLL_MS);
  return poll(deps, remaining - 1, attempt);
}
