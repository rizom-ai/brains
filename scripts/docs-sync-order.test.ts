import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseYamlDocument } from "@brains/utils/yaml";
import { z } from "@brains/utils/zod";
import { gitIn } from "./lib/version-commit";

/**
 * The workflow's own step, run on repositories in a temporary directory. `gh`
 * is a stand-in that clones a local one, and git may use local paths only.
 */
const workflowSchema = z.looseObject({
  jobs: z.looseObject({
    docs: z.looseObject({
      steps: z.array(
        z.looseObject({
          name: z.string().optional(),
          run: z.string().optional(),
        }),
      ),
    }),
  }),
});

function syncStep(): string {
  const parsed = parseYamlDocument(
    readFileSync(
      join(import.meta.dir, "../.github/workflows/release.yml"),
      "utf8",
    ),
    workflowSchema,
  );
  if (!parsed.ok) throw new Error(`Invalid release.yml: ${parsed.error}`);
  const run = parsed.data.jobs.docs.steps.find(
    ({ name }) => name === "Sync docs content repo",
  )?.run;
  if (run === undefined) throw new Error("release.yml has no docs sync step");
  return run;
}

let root: string;
let env: Record<string, string>;
const at = (...path: string[]): string => join(root, ...path);

async function git(cwd: string, ...args: string[]): Promise<string> {
  const result = await gitIn(cwd, env)(args);
  if (result.exitCode !== 0)
    throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout;
}

/** Lands docs on the source repository's main; returns their commit. */
async function land(text: string): Promise<string> {
  await git(at("source"), "checkout", "--quiet", "main");
  await Bun.write(at("source", "docs", "guide.md"), text);
  await git(at("source"), "add", "-A");
  await git(at("source"), "commit", "--quiet", "-m", `docs: ${text}`);
  return git(at("source"), "rev-parse", "HEAD");
}

/** The docs job of the release that published `commit`. */
async function sync(
  commit: string,
): Promise<{ exitCode: number; output: string }> {
  await git(at("source"), "checkout", "--quiet", "--detach", commit);
  const text = await readFile(at("source", "docs", "guide.md"), "utf8");
  await Bun.write(at("runner", "published-docs", "doc", "page.md"), text);
  await Bun.write(at("runner", "published-docs", "guide", "page.md"), text);
  const child = Bun.spawn(["bash", "-e", "-c", syncStep()], {
    cwd: at("source"),
    env,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { exitCode, output: stdout + stderr };
}

const synced = (): Promise<string> =>
  git(at("content.git"), "show", "main:doc/page.md");

/** A sync as an earlier release recorded it. */
async function recordSync(source: string, text: string): Promise<void> {
  await git(root, "clone", "--quiet", at("content.git"), at("earlier"));
  await Bun.write(at("earlier", "doc", "page.md"), text);
  await git(at("earlier"), "add", "-A");
  await git(
    at("earlier"),
    "commit",
    "--quiet",
    "-m",
    `docs: sync from rizom-ai/brains@${source}`,
  );
  await git(at("earlier"), "push", "--quiet", "origin", "HEAD:main");
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "docs-sync-order-"));
  env = {
    PATH: `${at("bin")}:${process.env["PATH"] ?? ""}`,
    HOME: root,
    TMPDIR: root,
    RUNNER_TEMP: at("runner"),
    GH_TOKEN: "stand-in",
    CONTENT_REMOTE: at("content.git"),
    GIT_ALLOW_PROTOCOL: "file",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Docs Test",
    GIT_AUTHOR_EMAIL: "docs@test.invalid",
    GIT_COMMITTER_NAME: "Docs Test",
    GIT_COMMITTER_EMAIL: "docs@test.invalid",
  };
  await mkdir(at("bin"));
  await Bun.write(
    at("bin", "gh"),
    `#!/bin/sh
case "$1 $2" in
  "auth setup-git") exit 0 ;;
  "repo clone") exec git clone --quiet "$CONTENT_REMOTE" "$4" ;;
esac
exit 1
`,
  );
  await chmod(at("bin", "gh"), 0o755);
  await git(root, "init", "--quiet", "--initial-branch=main", "source");
  await git(at("source"), "commit", "--quiet", "--allow-empty", "-m", "start");
  await git(root, "init", "--quiet", "--initial-branch=main", "start");
  await Bun.write(at("start", "README.md"), "Docs content\n");
  await git(at("start"), "add", "-A");
  await git(at("start"), "commit", "--quiet", "-m", "start");
  await git(root, "clone", "--quiet", "--bare", "start", "content.git");
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("the docs sync of a release", () => {
  test("puts each newer release's docs in place", async () => {
    const first = await land("first");
    const second = await land("second");
    expect(await sync(first)).toMatchObject({ exitCode: 0 });
    expect(await synced()).toBe("first");
    expect(await sync(second)).toMatchObject({ exitCode: 0 });
    expect(await synced()).toBe("second");
  });

  // Someone presses "Re-run failed jobs" on a release whose docs job failed,
  // after a later release synced its own docs.
  test("does not put older docs back when an older release is run again", async () => {
    const older = await land("older");
    const newer = await land("newer");
    expect(await sync(newer)).toMatchObject({ exitCode: 0 });
    const again = await sync(older);
    expect(again.exitCode).toBe(0);
    expect(again.output).toContain(`The docs of ${newer} are in place`);
    expect(await synced()).toBe("newer");
  });

  test("reads the shortened commit an earlier sync recorded", async () => {
    const older = await land("older");
    const newer = await land("newer");
    await recordSync(newer.slice(0, 7), "newer");
    expect((await sync(older)).output).toContain("are in place");
    expect(await synced()).toBe("newer");
  });

  test("changes nothing when it cannot tell which docs are newer", async () => {
    const commit = await land("mine");
    await recordSync("0123456", "unknown");
    const refused = await sync(commit);
    expect(refused.exitCode).toBe(1);
    expect(refused.output).toContain("last synced from 0123456");
    expect(await synced()).toBe("unknown");
  });
});
