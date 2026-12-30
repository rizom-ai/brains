#!/usr/bin/env bun
/**
 * Chooses the commit a release run publishes; see releaseSource.
 *
 * Usage: bun scripts/release-source.ts <CI workflow file> [--resume-graduation]
 *
 * With --resume-graduation (core), a stable graduation of which npm does not
 * have every core package is resumed at its version commit; see
 * unfinishedGraduation. VERIFIED_SHA is the commit whose CI run triggered the
 * release; empty for a manual run. GRADUATION_SHA (site) is the commit that CI
 * run was pinned to instead, which must be the unfinished graduation; see
 * graduationSource. The CI workflow's `on.push.paths` says which commits that
 * CI runs for, and GitHub whether it did (GH_TOKEN, GITHUB_REPOSITORY). Writes
 * release, sha and verified to GITHUB_OUTPUT.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getErrorMessage } from "@brains/utils/error";
import { parseYamlDocument } from "@brains/utils/yaml";
import { z } from "@brains/utils/zod";
import { ciRunsSchema, startedFor } from "./lib/ci-runs";
import {
  readGraduation,
  unfinishedGraduation,
  type Graduation,
} from "./lib/graduation";
import { npmServes } from "./lib/npm-serves";
import {
  graduationSource,
  pushPathFilter,
  releaseSource,
  type ReleaseSource,
} from "./lib/release-source";
import { gitIn } from "./lib/version-commit";

const ciWorkflowSchema = z.looseObject({
  on: z.looseObject({
    push: z.looseObject({ paths: z.array(z.string()).min(1) }),
  }),
});

const [workflowFile, ...flags] = process.argv.slice(2);
if (!workflowFile || flags.some((flag) => flag !== "--resume-graduation")) {
  console.error(
    "Usage: bun scripts/release-source.ts <CI workflow file> [--resume-graduation]",
  );
  process.exit(2);
}
const resumeGraduation = flags.includes("--resume-graduation");

/** Whether GitHub lists a run of the CI workflow on main for these commits. */
async function startedCi(commits: readonly string[]): Promise<boolean> {
  const child = Bun.spawn(
    [
      "gh",
      "api",
      `repos/${process.env["GITHUB_REPOSITORY"]}/actions/workflows/${workflowFile}/runs?branch=main&per_page=100`,
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  if (exitCode !== 0)
    throw new Error(`Listing ${workflowFile} runs failed: ${stderr.trim()}`);
  return startedFor(ciRunsSchema.parse(JSON.parse(stdout)), commits);
}

try {
  const root = join(import.meta.dir, "..");
  const workflow = parseYamlDocument(
    readFileSync(join(root, ".github/workflows", workflowFile), "utf8"),
    ciWorkflowSchema,
  );
  if (!workflow.ok)
    throw new Error(
      `${workflowFile} has no push path filter: ${workflow.error}`,
    );

  const git = gitIn(process.cwd());
  const main = process.env["MAIN_REF"] ?? "origin/main";
  const verified = process.env["VERIFIED_SHA"]?.trim();
  const pinned = process.env["GRADUATION_SHA"]?.trim();
  const graduationOnMain = (): Promise<Graduation | undefined> =>
    readGraduation({ git, commit: main, isPublished: npmServes });
  const chosen =
    pinned === undefined || pinned === ""
      ? await releaseSource({
          git,
          // A manual run has no triggering CI run, and GitHub passes it as "".
          verified: verified === "" ? undefined : verified,
          main,
          inScope: pushPathFilter(workflow.data.on.push.paths),
          startedCi,
        })
      : graduationSource({
          graduation: await graduationOnMain(),
          main,
          pinned,
        });
  const graduation =
    resumeGraduation && chosen.release ? await graduationOnMain() : undefined;
  const resumed = unfinishedGraduation(graduation);
  const source: ReleaseSource =
    chosen.release && resumed !== undefined
      ? { ...chosen, sha: resumed }
      : chosen;
  if (resumed !== undefined)
    console.log(
      `::notice title=Resuming stable graduation::npm does not have every core package of ${resumed} (${graduation?.stage}); this run finishes that release before anything newer.`,
    );
  if (graduation?.stage === "abandoned")
    console.log(
      `::notice title=Stable graduation given up::Main gives up ${graduation.versionCommit}; this run releases main instead.`,
    );

  const outputs = source.release
    ? { release: "true", sha: source.sha, verified: source.verified }
    : { release: "false", sha: "", verified: "" };
  const outputFile = process.env["GITHUB_OUTPUT"];
  if (outputFile)
    appendFileSync(
      outputFile,
      Object.entries(outputs)
        .map(([key, value]) => `${key}=${value}\n`)
        .join(""),
    );

  console.log(
    source.release
      ? `Releasing ${source.sha}, verified by CI at ${source.verified}.`
      : `::notice title=Release skipped::${source.reason}`,
  );
} catch (error) {
  console.error(
    `::error title=Release source failed::${getErrorMessage(error)}`,
  );
  process.exit(1);
}
