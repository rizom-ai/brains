#!/usr/bin/env bun
/**
 * Chooses the commit a release run publishes; see releaseSource.
 *
 * Usage: bun scripts/release-source.ts <CI workflow file>
 *
 * VERIFIED_SHA is the commit whose CI run triggered the release; empty for a
 * manual run. The CI workflow's `on.push.paths` says which commits that CI
 * runs for. Writes release, sha and verified to GITHUB_OUTPUT.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getErrorMessage } from "@brains/utils/error";
import { parseYamlDocument } from "@brains/utils/yaml";
import { z } from "@brains/utils/zod";
import { pushPathFilter, releaseSource } from "./lib/release-source";
import { gitIn } from "./lib/version-commit";

const ciWorkflowSchema = z.looseObject({
  on: z.looseObject({
    push: z.looseObject({ paths: z.array(z.string()).min(1) }),
  }),
});

const [workflowFile] = process.argv.slice(2);
if (!workflowFile) {
  console.error("Usage: bun scripts/release-source.ts <CI workflow file>");
  process.exit(2);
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

  const verified = process.env["VERIFIED_SHA"]?.trim();
  const source = await releaseSource({
    git: gitIn(process.cwd()),
    // A manual run has no triggering CI run, and GitHub passes it as "".
    verified: verified === "" ? undefined : verified,
    main: process.env["MAIN_REF"] ?? "origin/main",
    inScope: pushPathFilter(workflow.data.on.push.paths),
  });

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
