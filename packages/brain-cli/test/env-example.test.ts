import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { parseEnvSchema } from "@brains/deploy-support";
import { scaffold } from "../src/commands/init";
import { canonicalEnvSchema } from "../src/lib/generated/canonical-env-schema";

/**
 * What the Deploy and Provision workflows read that never belongs in a local
 * `.env`, and where the deployment guide says so.
 */
const CI_ONLY: Record<string, string> = {
  // Issued by GitHub Actions for each job.
  GITHUB_TOKEN: "",
  // A GitHub Actions repository variable, checked against the Hetzner token.
  HCLOUD_PROJECT: "repository variable `HCLOUD_PROJECT`",
  // Repository variables that set up the volume for live backups.
  BRAIN_VOLUME_DEVICE: "repository variable `BRAIN_VOLUME_DEVICE`",
  BRAIN_VOLUME_SIZE_GB: "repository variable `BRAIN_VOLUME_SIZE_GB`",
};

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "brain-env-example-"));
  scaffold(dir, { recipe: "personal", deploy: true });
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function workflowReads(name: string): string[] {
  const workflow = readFileSync(
    join(dir, ".github", "workflows", name),
    "utf8",
  );
  return [...workflow.matchAll(/\$\{\{\s*(?:secrets|vars)\.([A-Z0-9_]+)/g)]
    .map((match) => match[1] ?? "")
    .filter((key) => key.length > 0);
}

describe(".env.example of a deployable brain", () => {
  it("lists every variable the Deploy and Provision workflows read for themselves", () => {
    // The brain's own variables are forwarded to it, not read by the
    // workflows; .env.schema documents those.
    const runtime = new Set(
      parseEnvSchema(canonicalEnvSchema).map((entry) => entry.key),
    );
    const example = new Set(
      [
        ...readFileSync(join(dir, ".env.example"), "utf8").matchAll(
          /^(?:#\s*)?([A-Z][A-Z0-9_]*)=/gm,
        ),
      ].map((match) => match[1]),
    );
    const reads = [
      ...new Set([
        ...workflowReads("deploy.yml"),
        ...workflowReads("provision.yml"),
      ]),
    ].filter((key) => !runtime.has(key));

    expect(reads).toContain("HCLOUD_TOKEN");
    expect(
      reads.filter((key) => !example.has(key) && !(key in CI_ONLY)),
    ).toEqual([]);
  });

  it("leaves out what only CI has, and the deployment guide says where it lives", () => {
    const example = readFileSync(join(dir, ".env.example"), "utf8");
    const guide = readFileSync(
      join(import.meta.dir, "..", "docs", "deployment-guide.md"),
      "utf8",
    );
    for (const [key, documented] of Object.entries(CI_ONLY)) {
      expect(example).not.toContain(`${key}=`);
      if (documented) expect(guide).toContain(documented);
    }
  });
});
