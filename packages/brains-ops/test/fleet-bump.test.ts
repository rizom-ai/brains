import { afterEach, describe, expect, it } from "bun:test";
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { createTempDir } from "@brains/test-utils";
import {
  runFleetBump,
  setCohortBrainVersion,
  setUserSiteVersion,
  type FleetBumpDependencies,
} from "../src/fleet-bump";
import type { StressCommandResult } from "../src/stress-command";
import { parseArgs, runCommand } from "../src/index";

const BRAIN = "0.2.0-alpha.990";
const SITE = "0.3.0-alpha.12";
const RELEASE = "a".repeat(40);
const cohort =
  "# Paperstage\nmembers: [alice]\nbrainVersionOverride: 0.2.0-alpha.976\n";
const user = `handle: alice
discord:
  enabled: false
siteOverride:
  package: "@rizom/site-paperstage"
  version: "0.3.0-alpha.11" # pinned by hand
`;
const roots: string[] = [];
afterEach(async () => {
  for (const path of roots.splice(0))
    await rm(path, { recursive: true, force: true });
});

// Real detached worktree, index, commit, remote refs and push. No network,
// npm authorization, GitHub session or operator checkout.
interface Fixture {
  root: string;
  repo: string;
  git: (cwd: string, ...args: string[]) => Promise<string>;
  deps: FleetBumpDependencies;
  calls: string[];
  base: string;
  proposal: (...args: string[]) => Promise<string>;
}
async function fixture(): Promise<Fixture> {
  const root = await createTempDir("fleet-bump-repo-");
  roots.push(root);
  const repo = join(root, "repo");
  const remote = join(root, "origin.git");
  const env = {
    HOME: root,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_ALLOW_PROTOCOL: "file",
  };
  const execute = async (
    cwd: string,
    args: readonly string[],
  ): Promise<StressCommandResult> => {
    const child = Bun.spawn(["git", ...args], {
      cwd,
      env: { ...env, PATH: process.env["PATH"] },
      stdout: "pipe",
      stderr: "pipe",
    });
    const [exitCode, stdout, stderr] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    return { exitCode, stdout, stderr };
  };
  const git = async (cwd: string, ...args: string[]): Promise<string> => {
    const result = await execute(cwd, args);
    if (result.exitCode !== 0) throw new Error(result.stderr);
    return result.stdout.trim();
  };
  await git(root, "init", "--bare", "-b", "main", remote);
  await git(root, "init", "-b", "main", repo);
  await git(repo, "config", "user.email", "test@example.invalid");
  await git(repo, "config", "user.name", "Test");
  await git(repo, "remote", "add", "origin", remote);
  await mkdir(join(repo, "users"));
  await mkdir(join(repo, "cohorts"));
  await writeFile(
    join(repo, "pilot.yaml"),
    `brainVersion: 0.2.0-alpha.900
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles: [core]
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: age1testpublickey
`,
  );
  await writeFile(join(repo, "users/alice.yaml"), user);
  await writeFile(join(repo, "cohorts/paper.yaml"), cohort);
  await git(repo, "add", ".");
  await git(repo, "commit", "-qm", "fixture");
  await git(repo, "push", "origin", "main");
  const base = await git(remote, "rev-parse", "main");
  const calls: string[] = [];
  const deps: FleetBumpDependencies = {
    exec: async (command, args, options) => {
      calls.push([command, ...args].join(" "));
      if (command === "git") return execute(options?.cwd ?? root, args);
      if (command === "npm" && args[0] === "view")
        return { stdout: `${RELEASE}\n`, exitCode: 0, stderr: "" };
      if (command === "gh" && args[0] === "pr" && args[1] === "create")
        return {
          stdout: "https://github.com/example/fixture/pull/77\n",
          exitCode: 0,
          stderr: "",
        };
      throw new Error(`Unexpected command: ${command}`);
    },
    makeTempDir: (prefix) => mkdtemp(join(root, prefix)),
    lockImages: async () => ["existing: brain-existing"],
    log: () => undefined,
  };
  const proposal = (...args: string[]): Promise<string> => git(remote, ...args);
  return { root, repo, git, deps, calls, base, proposal };
}

describe("editing pins", () => {
  it("keeps cohort comments and refuses an unchanged pin", () => {
    expect(setCohortBrainVersion(cohort, BRAIN)).toContain("# Paperstage");
    expect(() => setCohortBrainVersion(cohort, "0.2.0-alpha.976")).toThrow(
      /already/,
    );
  });
  it("sets only a published @rizom site version and keeps its comments", () => {
    const next = setUserSiteVersion(user, SITE);
    expect(next.text).toContain(SITE);
    expect(next.text).toContain("# pinned by hand");
    expect(next.sitePackage).toBe("@rizom/site-paperstage");
    expect(() => setUserSiteVersion("handle: bob\n", SITE)).toThrow(/site/);
    expect(() =>
      setUserSiteVersion(user.replace("site-paperstage", "../other"), SITE),
    ).toThrow(/site/);
  });
});

describe("operator bump proposals", () => {
  it("proposes only the pin and new locks without touching main, the caller's changes or the deployment", async () => {
    const { repo, git, deps, proposal, calls, base } = await fixture();
    await writeFile(join(repo, "users/alice.yaml"), "unrelated edits\n");
    await git(repo, "add", "users/alice.yaml");
    const original = await git(repo, "write-tree");
    deps.lockImages = async (cwd, env): Promise<string[]> => {
      expect(env["BUN_INSTALL_CACHE_DIR"]).toBeString();
      const path = join(cwd, "deploy/runtime/brain-test");
      await mkdir(path, { recursive: true });
      for (const file of ["package.json", "bun.lock"])
        await writeFile(join(path, file), "{}\n");
      await writeFile(join(cwd, "untracked"), "not for publication");
      return ["created: brain-test", "existing: brain-other"];
    };
    const result = await runCommand(
      parseArgs(["bump", repo, "paper", "--brain", BRAIN]),
      { fleetBump: deps },
    );
    expect(result.success).toBe(true);
    expect(result.message).toContain("Not merged or deployed");
    const branch = `work/bump-paper-brain-${BRAIN}`;
    expect(await proposal("rev-parse", "main")).toBe(base);
    expect(await proposal("rev-parse", `${branch}^`)).toBe(base);
    expect(
      (await proposal("diff", "--name-only", base, branch)).split("\n"),
    ).toEqual([
      "cohorts/paper.yaml",
      "deploy/runtime/brain-test/bun.lock",
      "deploy/runtime/brain-test/package.json",
    ]);
    expect(await proposal("show", `${branch}:cohorts/paper.yaml`)).toContain(
      BRAIN,
    );
    expect(await proposal("log", "-1", "--format=%B", branch)).toContain(
      "Signed-off-by:",
    );
    expect(await git(repo, "write-tree")).toBe(original);
    expect((await git(repo, "worktree", "list")).split("\n")).toHaveLength(1);
    expect(calls).toContain(`npm view @rizom/brain@${BRAIN} gitHead`);
    expect(calls.filter((c) => c.startsWith("gh "))).toHaveLength(1);
    expect(calls.find((c) => c.startsWith("gh "))).toContain(
      `pr create --base main --head ${branch}`,
    );
  });
  it("leaves even a site-only change for review and refuses to replace an earlier proposal", async () => {
    const { repo, deps, calls, proposal, base } = await fixture();
    const options = { repo, target: "alice", site: SITE };
    expect((await runFleetBump(options, deps)).success).toBe(true);
    expect(calls).toContain(`npm view @rizom/site-paperstage@${SITE} gitHead`);
    expect(
      await proposal("show", `work/bump-alice-site-${SITE}:users/alice.yaml`),
    ).toContain(SITE);
    expect((await runFleetBump(options, deps)).message).toContain(
      "already exists",
    );
    expect(calls.filter((c) => c.startsWith("git push"))).toHaveLength(1);
    expect(await proposal("rev-parse", "main")).toBe(base);
  });
  it("rejects bad targets, ambiguous versions and non-commit ancestry inputs before commands", async () => {
    const { repo, deps, calls } = await fixture();
    for (const args of [
      { target: "../paper" },
      { target: "-x" },
      { target: "paper", contains: "--all" },
      { target: "paper", brain: "latest" },
      { target: "paper", site: SITE },
    ]) {
      expect(
        (await runFleetBump({ repo, brain: BRAIN, ...args }, deps)).success,
      ).toBe(false);
    }
    expect(calls).toHaveLength(0);
    expect((await runCommand(parseArgs(["bump", repo]))).message).toContain(
      "Usage:",
    );
  });
  it("checks release ancestry and the target kind before publication", async () => {
    const { repo, deps, calls } = await fixture();
    expect(
      (
        await runFleetBump(
          {
            repo,
            target: "paper",
            brain: BRAIN,
            contains: "b".repeat(40),
            brains: repo,
          },
          deps,
        )
      ).message,
    ).toContain("does not contain");
    expect(
      (await runFleetBump({ repo, target: "alice", brain: BRAIN }, deps))
        .message,
    ).toContain("cohort paper");
    expect(
      (await runFleetBump({ repo, target: "paper", site: SITE }, deps)).success,
    ).toBe(false);
    expect(calls.some((c) => c.startsWith("git push"))).toBe(false);
  });
  it("never follows a pin symlink", async () => {
    const { repo, git, deps, root } = await fixture();
    const outside = join(root, "outside");
    await writeFile(outside, cohort);
    await symlink(outside, join(repo, "cohorts/link.yaml"));
    await git(repo, "add", "cohorts/link.yaml");
    await git(repo, "commit", "-qm", "link");
    await git(repo, "push", "origin", "main");
    expect(
      (await runFleetBump({ repo, target: "link", brain: BRAIN }, deps))
        .message,
    ).toContain("regular pin");
    expect(await readFile(outside, "utf8")).toBe(cohort);
  });
  for (const fault of ["staged", "pin", "commit", "main", "lock"]) {
    it(`refuses ${fault} drift before pushing`, async () => {
      const { repo, deps, git, calls } = await fixture();
      deps.lockImages = async (cwd): Promise<string[]> => {
        if (fault === "staged") {
          await writeFile(join(cwd, "unrelated"), "extra");
          await git(cwd, "add", "unrelated");
        }
        if (fault === "pin")
          await writeFile(join(cwd, "cohorts/paper.yaml"), "other\n");
        if (fault === "commit")
          await git(cwd, "commit", "--allow-empty", "-qm", "extra");
        if (fault === "main") {
          await git(repo, "commit", "--allow-empty", "-qm", "drift");
          await git(repo, "push", "origin", "main");
        }
        return fault === "lock" ? ["created: ../other"] : [];
      };
      expect(
        (await runFleetBump({ repo, target: "paper", brain: BRAIN }, deps))
          .success,
      ).toBe(false);
      expect(
        calls.some((c) => c.startsWith("git push") || c.startsWith("gh ")),
      ).toBe(false);
    });
  }
});
