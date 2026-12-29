#!/usr/bin/env bun
/**
 * Core Release's site-first step of a stable graduation: has Site CI check,
 * and Site Release publish, the site lane at the given version commit; see
 * publishGraduationSiteLane.
 *
 * Usage: bun scripts/graduation-site-release.ts <version commit>
 *
 * Runs in the checkout of that commit, with GH_TOKEN allowed to dispatch
 * workflows and read their runs.
 */
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import {
  publishGraduationSiteLane,
  type WorkflowRuns,
} from "./lib/graduation-site-release";

const runListSchema = z.array(
  z.object({ databaseId: z.number(), displayTitle: z.string() }),
);

const [sha, ...rest] = process.argv.slice(2);
if (sha === undefined || !/^[0-9a-f]{40}$/u.test(sha) || rest.length > 0) {
  console.error(
    "Usage: bun scripts/graduation-site-release.ts <version commit>",
  );
  process.exit(2);
}

async function run(
  argv: string[],
  stdout: "pipe" | "inherit",
): Promise<{ exitCode: number; stdout: string }> {
  const child = Bun.spawn(argv, { stdout, stderr: "inherit" });
  const [exitCode, text] = await Promise.all([
    child.exited,
    child.stdout === undefined ? "" : new Response(child.stdout).text(),
  ]);
  return { exitCode, stdout: text };
}

async function gh(args: string[]): Promise<string> {
  const result = await run(["gh", ...args], "pipe");
  if (result.exitCode !== 0)
    throw new Error(`gh ${args.join(" ")} failed (${result.exitCode}).`);
  return result.stdout;
}

const runs: WorkflowRuns = {
  latest: async (workflowFile, title) => {
    const listed = runListSchema.parse(
      JSON.parse(
        await gh([
          "run",
          "list",
          "--workflow",
          workflowFile,
          "--branch",
          "main",
          "--limit",
          "50",
          "--json",
          "databaseId,displayTitle",
        ]),
      ),
    );
    const found = listed.find((listedRun) => listedRun.displayTitle === title);
    return found === undefined ? undefined : String(found.databaseId);
  },
  dispatch: async (workflowFile, inputs) => {
    await gh([
      "workflow",
      "run",
      workflowFile,
      "--ref",
      "main",
      ...Object.entries(inputs).flatMap(([name, value]) => [
        "-f",
        `${name}=${value}`,
      ]),
    ]);
  },
  succeeded: async (runId) =>
    (await run(["gh", "run", "watch", runId, "--exit-status"], "inherit"))
      .exitCode === 0,
};

try {
  await publishGraduationSiteLane({
    sha,
    runs,
    sitePublished: async (wait) =>
      (
        await run(
          [
            process.execPath,
            "scripts/site-lane-published.ts",
            ...(wait ? ["--wait"] : []),
          ],
          "inherit",
        )
      ).exitCode === 0,
  });
} catch (error) {
  console.error(
    `::error title=Stable site publication failed::${getErrorMessage(error)}`,
  );
  process.exit(1);
}
