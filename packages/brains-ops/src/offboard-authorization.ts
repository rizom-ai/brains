import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { boundServerId } from "@brains/deploy-support";
import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";

const execute = promisify(execFile);
const runs = z.object({
  workflow_runs: z.array(
    z.object({ id: z.number().int().positive(), path: z.string() }),
  ),
});

export async function retirementId(
  root: string,
  instance: string,
  project: string,
  revision: string | undefined,
): Promise<number> {
  const path = `deploy/hosts/${instance}.json`;
  const source = revision
    ? await git(root, "show", `${revision}:${path}`)
    : await readFile(join(root, path), "utf8");
  const raw: unknown = JSON.parse(source);
  const id =
    boundServerId(raw, instance, project, "revoked") ??
    (revision ? undefined : boundServerId(raw, instance, project, "active"));
  if (!id) {
    throw new Error(
      `Expected a matching ${revision ? "revoked" : "active or revoked"} binding for ${instance}`,
    );
  }
  return id;
}

async function git(root: string, ...args: string[]): Promise<string> {
  const result = await execute("git", args, {
    cwd: root,
    timeout: 20_000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  }).catch(() => {
    throw new Error("Cannot verify retirement against origin/main");
  });
  return result.stdout.trim();
}

export function retirementRevision(root: string): Promise<string> {
  return git(root, "rev-parse", "--verify", "HEAD");
}

// The revocation must already be reviewed on main. A local edit or a stale
// checkout must not authorize deletion. Never push or rewrite trust here.
export async function assertCurrentRetirement(
  root: string,
  revision: string,
): Promise<string> {
  const origin = await git(root, "config", "--get", "remote.origin.url");
  const repo =
    /^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(
      origin,
    )?.[1];
  if (!repo) throw new Error("Expected a GitHub pilot origin for retirement");
  await git(
    root,
    "fetch",
    "--quiet",
    "--no-tags",
    "origin",
    "+refs/heads/main:refs/remotes/origin/main",
  );
  if (
    revision !== (await retirementRevision(root)) ||
    revision !== (await git(root, "rev-parse", "refs/remotes/origin/main")) ||
    (await git(
      root,
      "status",
      "--porcelain",
      "--untracked-files=all",
      "--",
      "pilot.yaml",
      "cohorts",
      "deploy/hosts",
      ":(glob)users/*.yaml",
    ))
  ) {
    throw new Error(
      "Retirement requires a clean checkout of current origin/main",
    );
  }
  return repo;
}

// A connection established before revocation may still be running. Fail closed
// for any other live workflow, including maintenance and queued reruns. The
// filtered API's total_count can include completed runs, so inspect the rows.
export async function assertWorkflowsDrained(
  repo: string,
  env: NodeJS.ProcessEnv,
  request: FetchLike,
): Promise<void> {
  const token = env["GH_TOKEN"];
  if (!token)
    throw new Error(
      "GH_TOKEN with Actions read access required for retirement",
    );
  for (const status of [
    "requested",
    "pending",
    "waiting",
    "queued",
    "in_progress",
  ]) {
    const response = await request(
      `https://api.github.com/repos/${repo}/actions/runs?status=${status}&per_page=100`,
      {
        headers: { Authorization: `Bearer ${token}` },
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok)
      throw new Error(`Cannot check running workflows (${response.status})`);
    const result = runs.safeParse(await response.json());
    if (
      !result.success ||
      result.data.workflow_runs.some(
        (run) =>
          run.path !== ".github/workflows/offboard.yml" ||
          String(run.id) !== env["GITHUB_RUN_ID"] ||
          env["GITHUB_REPOSITORY"] !== repo,
      )
    ) {
      throw new Error(
        "Wait for prior workflows to drain before applying retirement",
      );
    }
  }
}
