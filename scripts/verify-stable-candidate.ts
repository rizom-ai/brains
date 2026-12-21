#!/usr/bin/env bun
/**
 * Fails unless the release commit is the nominated alpha's source plus only
 * what the prerelease exit writes; see verifyStableCandidate.
 *
 * Usage: bun scripts/verify-stable-candidate.ts <nominated alpha version | commit> [<release commit>]
 *
 * The release commit defaults to HEAD. Needs the full history (the candidate
 * commit must be in this clone) and, for a version, read access to npm.
 */
import { getErrorMessage } from "@brains/utils/error";
import {
  verifyStableCandidate,
  type RegistryGitHead,
} from "./lib/stable-candidate";
import { gitIn } from "./lib/version-commit";

const [nominated, release = "HEAD", ...rest] = process.argv.slice(2);
if (nominated === undefined || rest.length > 0) {
  console.error(
    "Usage: bun scripts/verify-stable-candidate.ts <nominated alpha version | commit> [<release commit>]",
  );
  process.exit(2);
}

/** npm answers E404 for a version it never published. */
const registryGitHead: RegistryGitHead = async (version) => {
  const child = Bun.spawn(
    ["npm", "view", `@rizom/brain@${version}`, "gitHead"],
    { stdout: "pipe", stderr: "pipe" },
  );
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  if (exitCode !== 0) {
    if (`${stdout}${stderr}`.includes("E404")) return undefined;
    throw new Error(
      `npm view @rizom/brain@${version} failed: ${stderr.trim()}`,
    );
  }
  const gitHead = stdout.trim();
  return gitHead === "" ? undefined : gitHead;
};

try {
  const verified = await verifyStableCandidate({
    git: gitIn(process.cwd()),
    nominated,
    release,
    registryGitHead,
  });
  console.log(
    `${verified.release} is the nominated candidate ${verified.candidate} plus the prerelease exit.`,
  );
} catch (error) {
  console.error(
    `::error title=Stable payload is not the nominated candidate::${getErrorMessage(error).replaceAll("\n", "%0A")}`,
  );
  process.exit(1);
}
