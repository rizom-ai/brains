import { describe, expect, it } from "bun:test";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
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

async function pilotRepo(): Promise<string> {
  const root = await createTempDir("fleet-bump-repo-");
  await mkdir(join(root, "users"));
  await mkdir(join(root, "cohorts"));
  await writeFile(
    join(root, "pilot.yaml"),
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
  await writeFile(
    join(root, "users", "alice.yaml"),
    `handle: alice
discord:
  enabled: false
siteOverride:
  package: "@rizom/site-paperstage"
  version: "0.3.0-alpha.11" # pinned by hand
`,
  );
  await writeFile(
    join(root, "cohorts", "paper.yaml"),
    `# Paperstage
members: [alice]
brainVersionOverride: 0.2.0-alpha.976
`,
  );
  return root;
}

const ok = (stdout = ""): StressCommandResult => ({
  exitCode: 0,
  stdout,
  stderr: "",
});

interface Fake {
  deps: FleetBumpDependencies;
  calls: string[];
  worktree: () => string;
  probes: string[];
  locked: Array<Record<string, string>>;
}

function fake(
  fixture: string,
  options: {
    ancestor?: boolean;
    runs?: Array<{ name: string; conclusion: string }>;
  } = {},
): Fake {
  const calls: string[] = [];
  const probes: string[] = [];
  const locked: Array<Record<string, string>> = [];
  let worktree = "";
  const runs = options.runs ?? [
    { name: "Build", conclusion: "success" },
    { name: "Reconcile", conclusion: "success" },
    { name: "Deploy", conclusion: "success" },
  ];
  let temp = 0;
  return {
    calls,
    probes,
    locked,
    worktree: (): string => worktree,
    deps: {
      exec: async (command, args): Promise<StressCommandResult> => {
        const line = `${command} ${args.join(" ")}`;
        calls.push(line);
        if (line.includes("worktree add")) {
          worktree = String(args[args.indexOf("--detach") + 1]);
          await cp(fixture, worktree, { recursive: true });
        }
        if (line.startsWith("npm view")) return ok(`${RELEASE}\n`);
        if (line.includes("merge-base --is-ancestor"))
          return options.ancestor === false
            ? { exitCode: 1, stdout: "", stderr: "" }
            : ok();
        if (line.startsWith("gh pr create"))
          return ok("https://github.com/rizom-ai/rover-pilot/pull/77\n");
        if (line.startsWith("gh pr view")) return ok("CLEAN\n");
        if (line.startsWith("gh api"))
          return ok(
            runs
              .map(
                (run, index) =>
                  `${index + 1}\t${run.name}\tcompleted\t${run.conclusion}\t2026-12-13T10:00:00Z\thttps://runs/${index + 1}`,
              )
              .join("\n"),
          );
        return ok();
      },
      lockImages: async (_repo, env): Promise<string[]> => {
        locked.push(env);
        return [`created: brain-${BRAIN}`];
      },
      fetchImpl: async (url): Promise<Response> => {
        probes.push(String(url));
        return new Response("ok");
      },
      sleep: async () => undefined,
      now: () => new Date("2026-12-13T09:59:00Z"),
      makeTempDir: async (): Promise<string> => {
        temp += 1;
        return join(fixture, "..", `${temp}-${Date.now()}`);
      },
      log: () => undefined,
    },
  };
}

describe("editing pins", () => {
  it("sets a cohort's brain version and keeps its comments", () => {
    const next = setCohortBrainVersion(
      "# Paperstage\nmembers: [alice]\nbrainVersionOverride: 0.2.0-alpha.976\n",
      BRAIN,
    );
    expect(next).toContain("# Paperstage");
    expect(next).toContain(`brainVersionOverride: ${BRAIN}`);
  });

  it("refuses a version the cohort already has", () => {
    expect(() =>
      setCohortBrainVersion(
        `members: [alice]\nbrainVersionOverride: ${BRAIN}\n`,
        BRAIN,
      ),
    ).toThrow(/already/);
  });

  it("sets a user's site version only for a published @rizom site", () => {
    const next = setUserSiteVersion(
      'handle: alice\ndiscord:\n  enabled: false\nsiteOverride:\n  package: "@rizom/site-paperstage"\n  version: "0.3.0-alpha.11" # pinned by hand\n',
      SITE,
    );
    expect(next.text).toContain(SITE);
    expect(next.text).toContain("# pinned by hand");
    expect(next.sitePackage).toBe("@rizom/site-paperstage");
    expect(() => setUserSiteVersion("handle: bob\n", SITE)).toThrow(/site/);
  });
});

describe("runFleetBump", () => {
  it("pins, locks, merges, watches the deploy and reads health", async () => {
    const fixture = await pilotRepo();
    const run = fake(fixture);
    const result = await runFleetBump(
      {
        repo: fixture,
        target: "paper",
        brain: BRAIN,
        contains: "b".repeat(40),
        brains: "/src/brains",
      },
      run.deps,
    );

    expect(result.success).toBe(true);
    // The operator's checkout is never edited: the fixture keeps its pin.
    expect(
      await readFile(join(fixture, "cohorts", "paper.yaml"), "utf8"),
    ).toContain("0.2.0-alpha.976");
    expect(
      await readFile(join(run.worktree(), "cohorts", "paper.yaml"), "utf8"),
    ).toContain(`brainVersionOverride: ${BRAIN}`);
    expect(run.locked[0]?.["BUN_INSTALL_CACHE_DIR"]).toBeString();
    expect(run.calls).toContain(`npm view @rizom/brain@${BRAIN} gitHead`);
    expect(run.calls).toContain(
      `git -C /src/brains merge-base --is-ancestor ${"b".repeat(40)} ${RELEASE}`,
    );
    expect(
      run.calls.some((call) => call.startsWith("gh pr merge 77 --merge")),
    ).toBe(true);
    expect(run.calls.at(-1)).toContain("worktree remove --force");
    expect(run.probes).toEqual(["https://alice.rizom.ai/health/ready"]);
    expect(result.message).toContain("Deploy");
  });

  it("refuses a release that does not contain the commit, before any edit", async () => {
    const fixture = await pilotRepo();
    const run = fake(fixture, { ancestor: false });
    const result = await runFleetBump(
      {
        repo: fixture,
        target: "paper",
        brain: BRAIN,
        contains: "b".repeat(40),
        brains: "/src/brains",
      },
      run.deps,
    );
    expect(result.success).toBe(false);
    expect(result.message).toContain("does not contain");
    expect(run.locked).toHaveLength(0);
    expect(run.calls.some((call) => call.startsWith("gh pr create"))).toBe(
      false,
    );
    expect(run.calls.at(-1)).toContain("worktree remove --force");
  });

  it("pins a user's site", async () => {
    const fixture = await pilotRepo();
    const run = fake(fixture);
    const result = await runFleetBump(
      { repo: fixture, target: "alice", site: SITE },
      run.deps,
    );
    expect(result.success).toBe(true);
    expect(run.calls).toContain(
      `npm view @rizom/site-paperstage@${SITE} gitHead`,
    );
    expect(
      await readFile(join(run.worktree(), "users", "alice.yaml"), "utf8"),
    ).toContain(SITE);
  });

  it("refuses a brain version for a user and a site for a cohort", async () => {
    const fixture = await pilotRepo();
    const brainForUser = await runFleetBump(
      { repo: fixture, target: "alice", brain: BRAIN },
      fake(fixture).deps,
    );
    expect(brainForUser.message).toContain("cohort paper");
    const siteForCohort = await runFleetBump(
      { repo: fixture, target: "paper", site: SITE },
      fake(fixture).deps,
    );
    expect(siteForCohort.success).toBe(false);
  });

  it("reports the first failing run", async () => {
    const fixture = await pilotRepo();
    const run = fake(fixture, {
      runs: [
        { name: "Build", conclusion: "failure" },
        { name: "Reconcile", conclusion: "success" },
      ],
    });
    const result = await runFleetBump(
      { repo: fixture, target: "paper", brain: BRAIN },
      run.deps,
    );
    expect(result.success).toBe(false);
    expect(result.message).toContain("Build failure: https://runs/1");
    expect(run.probes).toHaveLength(0);
  });
});

describe("brains-ops bump", () => {
  it("runs from the CLI and needs a repo, a target and one version", async () => {
    const fixture = await pilotRepo();
    const result = await runCommand(
      parseArgs(["bump", fixture, "paper", "--brain", BRAIN]),
      { fleetBump: fake(fixture).deps },
    );
    expect(result.success).toBe(true);
    expect((await runCommand(parseArgs(["bump", fixture]))).message).toContain(
      "Usage:",
    );
    expect(
      (
        await runCommand(
          parseArgs([
            "bump",
            fixture,
            "paper",
            "--brain",
            BRAIN,
            "--site",
            SITE,
          ]),
          { fleetBump: fake(fixture).deps },
        )
      ).success,
    ).toBe(false);
  });
});
