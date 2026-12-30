import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import {
  graduationStage,
  packageMatchesReleaseLane,
  resolveReleaseWorkflowMode,
} from "@brains/build-tools";
import { getPackages } from "@manypkg/get-packages";
import { escapeRegExp } from "@brains/utils/string-utils";
import { parseYamlDocument } from "@brains/utils/yaml";
import { z } from "@brains/utils/zod";

const repositoryRoot = join(import.meta.dir, "..");

function readWorkflow(fileName: string): string {
  return readFileSync(
    join(repositoryRoot, ".github/workflows", fileName),
    "utf8",
  );
}

function workflowStep(fileName: string, name: string): string {
  const escapedName = escapeRegExp(name);
  const step = readWorkflow(fileName).match(
    new RegExp(
      ` {6}- name: ${escapedName}\\n[\\s\\S]*?(?=\\n {6}- |\\n {2}[\\w-]+:|$)`,
      "u",
    ),
  );

  if (!step) {
    throw new Error(`${fileName} is missing its ${name} step`);
  }

  return step[0];
}

const workflowSchema = z.looseObject({
  on: z.looseObject({ workflow_run: z.unknown().optional() }),
  permissions: z.record(z.string(), z.string()).optional(),
  concurrency: z
    .looseObject({ group: z.string(), queue: z.string().optional() })
    .optional(),
  jobs: z.record(
    z.string(),
    z.looseObject({
      concurrency: z.unknown().optional(),
      if: z.string().optional(),
      needs: z.union([z.string(), z.array(z.string())]).optional(),
      steps: z.array(
        z.looseObject({
          name: z.string().optional(),
          id: z.string().optional(),
          uses: z.string().optional(),
          run: z.string().optional(),
          if: z.string().optional(),
          with: z.record(z.string(), z.unknown()).optional(),
          env: z.record(z.string(), z.unknown()).optional(),
        }),
      ),
    }),
  ),
});

type Workflow = z.output<typeof workflowSchema>;

function parseWorkflow(fileName: string): Workflow {
  const result = parseYamlDocument(readWorkflow(fileName), workflowSchema);
  if (!result.ok) {
    throw new Error(`Invalid ${fileName}: ${result.error}`);
  }
  return result.data;
}

/** An expression on one line, without the braces around it. */
function expression(text: string): string {
  return text
    .replace(/^\$\{\{|\}\}$/gu, "")
    .replace(/\s+/gu, " ")
    .replace(/\( /gu, "(")
    .trim();
}

function jobCondition(workflow: Workflow, jobName: string): string {
  return expression(workflow.jobs[jobName]?.if ?? "");
}

// A run chained off CI may release only when that CI run was started by main
// itself: a push to main, or a dispatch on main, in this repository. A pull
// request from a fork whose branch is named main raises the same event.
const trustedTriggerGuard = [
  "github.repository == 'rizom-ai/brains' &&",
  "(github.event_name == 'workflow_dispatch' ||",
  "(github.event.workflow_run.conclusion == 'success' &&",
  "(github.event.workflow_run.event == 'push' ||",
  "github.event.workflow_run.event == 'workflow_dispatch') &&",
  "github.event.workflow_run.head_repository.full_name == github.repository &&",
  "github.event.workflow_run.head_branch == 'main'))",
].join(" ");

const chainedReleases = ["release.yml", "site-release.yml"];

const workflowFiles = readdirSync(
  join(repositoryRoot, ".github/workflows"),
).filter((fileName) => fileName.endsWith(".yml"));

const pathFilteredTriggerSchema = z.looseObject({
  on: z.looseObject({
    push: z.looseObject({ paths: z.array(z.string()) }),
    pull_request: z.looseObject({ paths: z.array(z.string()) }),
  }),
});

function pathFilteredTriggers(
  fileName: string,
): z.output<typeof pathFilteredTriggerSchema>["on"] {
  const result = parseYamlDocument(
    readWorkflow(fileName),
    pathFilteredTriggerSchema,
  );
  if (!result.ok) {
    throw new Error(`Invalid ${fileName}: ${result.error}`);
  }
  return result.data.on;
}

const packageDirectoryPattern = /^(?:packages|sites|shared)\/[^/]+\/\*\*$/u;

async function siteLanePackageDirectories(): Promise<string[]> {
  const { packages } = await getPackages(repositoryRoot);
  return packages
    .filter(({ packageJson }) =>
      packageMatchesReleaseLane(packageJson.name, "site"),
    )
    .map(
      ({ dir }) => `${relative(repositoryRoot, dir).split(sep).join("/")}/**`,
    )
    .sort();
}

describe("Site CI path filters", () => {
  test("pushes and pull requests watch the same paths", () => {
    const on = pathFilteredTriggers("site-ci.yml");
    expect(on.pull_request.paths).toEqual(on.push.paths);
  });

  // Site CI builds, tests and releases the workspace packages its turbo
  // filters (@rizom/site*, @rizom/theme*) select. A change to any of them
  // has to start it, and a directory that holds none of them is stale.
  test("the package directories it watches are the site lane's packages", async () => {
    const siteLane = await siteLanePackageDirectories();
    // Release tooling is watched too, but is not a site lane package.
    const watchedPackageDirectories = pathFilteredTriggers("site-ci.yml")
      .push.paths.filter((path) => packageDirectoryPattern.test(path))
      .filter((path) => path !== "packages/build-tools/**")
      .sort();

    expect(siteLane.length).toBeGreaterThan(0);
    expect(watchedPackageDirectories).toEqual(siteLane);
  });
});

describe("Core CI path filters", () => {
  test("pushes and pull requests watch the same paths", () => {
    const on = pathFilteredTriggers("ci.yml");
    expect(on.pull_request.paths).toEqual(on.push.paths);
  });

  // Site CI owns the site lane, so a change only to its packages must not
  // start Core CI, and an ignored directory that holds none of them is stale.
  test("the package directories it ignores are the site lane's packages", async () => {
    const siteLane = await siteLanePackageDirectories();
    const ignoredPackageDirectories = pathFilteredTriggers("ci.yml")
      .push.paths.filter((path) => path.startsWith("!"))
      .map((path) => path.slice(1))
      .filter((path) => packageDirectoryPattern.test(path))
      .sort();

    expect(siteLane.length).toBeGreaterThan(0);
    expect(ignoredPackageDirectories).toEqual(siteLane);
  });
});

describe("CI on slow runners", () => {
  test.each(["ci.yml", "site-ci.yml"])(
    "%s saves partial Turbo results on reruns",
    (file) => {
      const jobs = Object.values(parseWorkflow(file).jobs);
      const cached = jobs.filter(({ steps }) =>
        steps.some((step) => step.with?.["path"] === ".turbo"),
      );
      expect(cached.length).toBe(file === "ci.yml" ? 3 : 1);
      for (const { steps } of cached) {
        const restore = steps.find(
          ({ uses }) => uses === "actions/cache/restore@v5",
        );
        expect(restore?.with?.["key"]).toContain("github.run_attempt");
        const save = steps.at(-1);
        expect(save?.uses).toBe("actions/cache/save@v5");
        expect(save?.if).toContain("always()");
        expect(save?.with?.["key"]).toBe(
          "${{ steps.turbo.outputs.cache-primary-key }}",
        );
        expect(save?.with?.["path"]).toBe(restore?.with?.["path"]);
      }
    },
  );

  test("the core type check limits concurrent compilers and stops before the job does", () => {
    const job = parseWorkflow("ci.yml").jobs["typecheck"];
    const check = job?.steps.find(({ run }) =>
      run?.includes("turbo run typecheck"),
    );
    expect(check?.run).toContain("--concurrency=4");
    expect(Number(check?.["timeout-minutes"])).toBeLessThan(
      Number(job?.["timeout-minutes"]),
    );
  });
});

describe("workflows chained off another workflow's completion", () => {
  const chained = workflowFiles.filter(
    (fileName) => parseWorkflow(fileName).on.workflow_run !== undefined,
  );

  test("are exactly the two release workflows", () => {
    expect(chained.sort()).toEqual(chainedReleases);
  });

  test.each(chained)(
    "%s runs every job only for a trusted run of main",
    (fileName) => {
      const workflow = parseWorkflow(fileName);
      const unguarded = Object.keys(workflow.jobs).filter((jobName) => {
        const condition = jobCondition(workflow, jobName);
        return !(
          condition === trustedTriggerGuard ||
          condition.startsWith(`${trustedTriggerGuard} && `)
        );
      });
      expect(unguarded).toEqual([]);
    },
  );

  test("site-release.yml proves the revision is on main before running its code", () => {
    const workflow = parseWorkflow("site-release.yml");
    const unverified = Object.entries(workflow.jobs)
      .filter(([, job]) =>
        job.steps.some((step) => step.uses?.startsWith("actions/checkout@")),
      )
      .filter(([, job]) => {
        const next =
          job.steps[
            job.steps.findIndex((step) =>
              step.uses?.startsWith("actions/checkout@"),
            ) + 1
          ];
        return !(
          next?.name === "Verify release revision is on main" &&
          next.run?.includes("git merge-base --is-ancestor HEAD origin/main")
        );
      })
      .map(([jobName]) => jobName);
    expect(unverified).toEqual([]);
  });
});

// Both lanes push version commits to main and publish, one run at a time.
// GitHub keeps one waiting run per group unless the group's queue is `max`
// (https://docs.github.com/actions/reference/workflows-and-actions/workflow-syntax#concurrency),
// so a second run would cancel the one that waits, whichever lane it is of.
describe("a waiting release is never dropped by another", () => {
  const nothingToRelease = "format('npm-release-none-{0}', github.run_id)";

  test.each([
    [
      "release.yml",
      `(${trustedTriggerGuard}) && 'npm-release-main' || ${nothingToRelease}`,
    ],
    [
      "site-release.yml",
      `(${trustedTriggerGuard}) && (github.event.workflow_run.event == 'workflow_dispatch' && startsWith(github.event.workflow_run.display_title, 'Site CI at ') && 'npm-stable-site-release' || 'npm-release-main') || ${nothingToRelease}`,
    ],
  ])(
    "%s queues every run that may release, and no other",
    (fileName, group) => {
      const { concurrency } = parseWorkflow(fileName);
      expect(concurrency?.queue).toBe("max");
      expect(expression(concurrency?.group ?? "")).toBe(group);
    },
  );

  // A lock on a later job alone lets a waiting run keep a commit it chose
  // before the release it waited for pushed its version commit.
  test.each(chainedReleases)(
    "%s holds the lock from choosing its commit to its last step",
    (fileName) => {
      const { jobs } = parseWorkflow(fileName);
      expect(
        Object.values(jobs).filter(({ concurrency }) => concurrency),
      ).toEqual([]);
    },
  );
});

/** The ref a job's first checkout step checks out. */
function checkoutRef(workflow: Workflow, jobName: string): unknown {
  return workflow.jobs[jobName]?.steps.find((step) =>
    step.uses?.startsWith("actions/checkout@"),
  )?.with?.["ref"];
}

// A release publishes the commit its CI run passed, or main when all that
// follows that commit is version commits or changes CI never runs for. When a
// newer commit CI does run for landed, the run skips: that commit's own run
// releases both, once it passes. Never main's tip on trust.
describe("releases publish the commit CI verified", () => {
  test("core release chooses its commit before checking it out", () => {
    const workflow = parseWorkflow("release.yml");
    const choose = workflow.jobs["source"]?.steps.find(
      (step) =>
        step.run === "bun scripts/release-source.ts ci.yml --resume-graduation",
    );
    expect(choose?.env?.["VERIFIED_SHA"]).toBe(
      "${{ github.event.workflow_run.head_sha }}",
    );
    expect(workflow.jobs["release"]?.needs).toBe("source");
    expect(
      jobCondition(workflow, "release").endsWith(
        "&& needs.source.outputs.release == 'true'",
      ),
    ).toBe(true);
    expect(checkoutRef(workflow, "release")).toBe(
      "${{ needs.source.outputs.sha }}",
    );
  });

  test("a manual core release needs a passing Core CI run on what it names", () => {
    const step = workflowStep(
      "release.yml",
      "Require a passing Core CI run for a manual release",
    );
    expect(step).toContain("github.event_name == 'workflow_dispatch'");
    expect(step).toContain("actions/workflows/ci.yml/runs?head_sha=");
    expect(step).toContain("status=success");
  });

  test("site release chooses its commit in classify and publishes it", () => {
    const workflow = parseWorkflow("site-release.yml");
    const choose = workflow.jobs["classify"]?.steps.find(
      (step) => step.run === "bun scripts/release-source.ts site-ci.yml",
    );
    expect(choose?.env?.["VERIFIED_SHA"]).toBe(
      "${{ github.event.workflow_run.head_sha }}",
    );
    expect(jobCondition(workflow, "release")).toContain(
      "needs.classify.outputs.release == 'true'",
    );
    // Stable publication stays pinned to the generated version commit: the
    // one Core Release pinned Site CI to, or the one the run started on.
    expect(checkoutRef(workflow, "release")).toBe(
      "${{ needs.classify.outputs.mode == 'stable-version' && (needs.classify.outputs.graduation || github.event.workflow_run.head_sha) || needs.classify.outputs.sha }}",
    );
  });

  test("a manual site release needs a passing Site CI run on what it names", () => {
    const step = workflowStep(
      "site-release.yml",
      "Require a passing Site CI run for a manual release",
    );
    expect(step).toContain("github.event_name == 'workflow_dispatch'");
    expect(step).toContain("actions/workflows/site-ci.yml/runs?head_sha=");
    expect(step).toContain("status=success");
  });
});

describe("check workflows that also run for pull requests", () => {
  test.each(["ci.yml", "site-ci.yml", "architecture-ci.yml", "docs-ci.yml"])(
    "%s grants its jobs read-only repository access",
    (fileName) => {
      const workflow = parseWorkflow(fileName);
      expect(workflow.permissions).toEqual({ contents: "read" });
    },
  );
});

describe("packed and publication gates", () => {
  test.each(["ci.yml", "site-ci.yml"])(
    "%s runs packed compatibility as a blocking CI step",
    (fileName) => {
      const step = workflowStep(fileName, "Run packed compatibility matrix");
      expect(step).toContain("bun run test:packed:compat");
      expect(step).not.toContain("continue-on-error");
      expect(step).not.toContain("if:");
    },
  );

  test.each([
    ["ci.yml", "Build core packages", "core"],
    ["site-ci.yml", "Build site and theme packages", "site"],
  ])(
    "%s checks the declarations it builds declare their imports",
    (fileName, buildStep, lane) => {
      const workflow = readWorkflow(fileName);
      const name = "Check published declarations declare their imports";
      expect(workflow.indexOf(`- name: ${name}`)).toBeGreaterThan(
        workflow.indexOf(`- name: ${buildStep}`),
      );
      const step = workflowStep(fileName, name);
      expect(step).toContain(
        `bun scripts/check-published-declarations.ts ${lane}`,
      );
      expect(step).not.toContain("continue-on-error");
      expect(step).not.toContain("if:");
    },
  );

  test("core publication is followed by exact registry/archive/smoke verification", () => {
    const workflow = readWorkflow("release.yml");
    const step = workflowStep("release.yml", "Verify published core artifacts");
    expect(
      workflow.indexOf("- name: Verify published core artifacts"),
    ).toBeGreaterThan(workflow.indexOf("- name: Publish to npm"));
    expect(step).toContain("bun scripts/verify-published-core.ts");
    expect(step).not.toContain("continue-on-error");
    expect(step).not.toContain("if:");
  });
});

describe("a prerelease exit releases only the nominated candidate", () => {
  const verification = "Verify the stable payload is the nominated candidate";

  test.each([
    [
      "release.yml",
      "steps.release_mode.outputs.mode != 'standard'",
      "Detect release mode",
      ["Version core packages or coordinated stable plan", "Publish to npm"],
    ],
    [
      "site-release.yml",
      "needs.classify.outputs.mode == 'stable-version'",
      "Verify release revision is on main",
      ["Publish site and theme packages to npm"],
    ],
  ])(
    "%s verifies it on exit runs only, before it versions or publishes",
    (fileName, condition, after, before) => {
      const workflow = readWorkflow(fileName);
      const step = parseWorkflow(fileName).jobs["release"]?.steps.find(
        ({ name }) => name === verification,
      );
      expect(step).toMatchObject({
        if: condition,
        run: "bun scripts/verify-stable-candidate.ts",
      });
      expect(step).not.toHaveProperty("continue-on-error");
      const at = workflow.indexOf(`- name: ${verification}`);
      expect(at).toBeGreaterThan(workflow.indexOf(`- name: ${after}`));
      before.forEach((later) =>
        expect(at).toBeLessThan(workflow.indexOf(`- name: ${later}`)),
      );
    },
  );

  // The condition skips the step for every mode but an exit: an alpha
  // release in prerelease mode, and a stable patch once pre.json is gone.
  test.each([
    ["an alpha release", "pre", "pre", "standard"],
    ["the first alpha release", "pre", undefined, "standard"],
    ["a stable patch release", undefined, undefined, "standard"],
    ["the exit state", "exit", "pre", "stable-exit"],
    ["the stable version commit", undefined, "exit", "stable-version"],
  ])("%s runs in %s mode", (_label, preMode, removedMode, mode) => {
    expect<string>(
      resolveReleaseWorkflowMode(graduationStage({ preMode, removedMode })),
    ).toBe(mode);
  });
});

// The stage of a graduation is read in one place, scripts/lib/graduation.ts.
describe("both workflows read the release mode from one function", () => {
  test.each([
    ["release.yml", "release"],
    ["site-release.yml", "classify"],
  ])("%s asks release-lane.ts, which writes the outputs", (fileName, job) => {
    const steps = parseWorkflow(fileName).jobs[job]?.steps ?? [];
    expect(steps.find(({ id }) => id === "release_mode")?.run).toBe(
      "bun scripts/release-lane.ts mode",
    );
    expect(readWorkflow(fileName)).not.toContain("HEAD^");
    expect(readWorkflow(fileName)).not.toContain("pre.json");
  });

  test.each([
    ["release.yml", "core", "Version core packages or coordinated stable plan"],
    ["site-release.yml", "site", "Version site and theme packages"],
  ])(
    "%s withholds a graduation's unpublished versions before it pushes",
    (fileName, lane, versioning) => {
      const steps = parseWorkflow(fileName).jobs["release"]?.steps ?? [];
      const at = steps.findIndex(
        ({ run }) => run === `bun scripts/verify-withheld-versions.ts ${lane}`,
      );
      expect(steps[at]?.if).toBeUndefined();
      expect(steps[at - 1]?.name).toBe(versioning);
      expect(steps[at + 1]?.name).toBe("Commit and push version bump");
    },
  );
});

describe("a site version that waited for core", () => {
  test("is released by Core Release as its last step", () => {
    const release = parseWorkflow("release.yml").jobs["release"];
    const last = release?.steps.at(-1);
    expect(last?.run).toContain("bun scripts/start-waiting-site-release.ts");
    expect(last?.if).toBeUndefined();
    // Dispatching needs `actions: write`, which this job has for graduations.
    expect(release?.["permissions"]).toEqual({
      actions: "write",
      contents: "write",
      "id-token": "write",
    });
  });
});

describe("published versions are tagged", () => {
  test.each([
    ["release.yml", "Verify published core artifacts", "core"],
    ["site-release.yml", "Verify registry and tarball metadata", "site"],
  ])("%s tags its lane once %s has passed", (fileName, verification, lane) => {
    const workflow = readWorkflow(fileName);
    const step = workflowStep(fileName, "Tag published versions");
    expect(workflow.indexOf("- name: Tag published versions")).toBeGreaterThan(
      workflow.indexOf(`- name: ${verification}`),
    );
    expect(step).toContain(`bun scripts/push-release-tags.ts ${lane}`);
    expect(step).not.toContain("continue-on-error");
    expect(step).not.toContain("if:");
  });

  test.each(["release.yml", "site-release.yml"])(
    "%s can push tags: write access and the full history",
    (fileName) => {
      const job = z
        .looseObject({
          permissions: z.record(z.string(), z.string()),
          steps: z.array(
            z.looseObject({
              uses: z.string().optional(),
              with: z.record(z.string(), z.unknown()).optional(),
            }),
          ),
        })
        .parse(parseWorkflow(fileName).jobs["release"]);
      expect(job.permissions["contents"]).toBe("write");
      expect(
        job.steps.find(({ uses }) => uses?.startsWith("actions/checkout@"))
          ?.with?.["fetch-depth"],
      ).toBe(0);
    },
  );

  // A pushed tag starts no workflow: every push trigger names branches only.
  test.each(workflowFiles)("%s does not run for a pushed tag", (fileName) => {
    const parsed = parseYamlDocument(
      readWorkflow(fileName),
      z.looseObject({
        on: z.looseObject({
          push: z.looseObject({ tags: z.unknown().optional() }).optional(),
          create: z.unknown().optional(),
          release: z.unknown().optional(),
        }),
      }),
    );
    if (!parsed.ok) throw new Error(`Invalid ${fileName}: ${parsed.error}`);
    const { on } = parsed.data;
    expect(on.create).toBeUndefined();
    expect(on.release).toBeUndefined();
    expect(on.push?.tags).toBeUndefined();
    if (on.push !== undefined) expect(on.push).toHaveProperty("branches");
  });
});

describe("release verification waits out registry propagation", () => {
  test.each([
    ["release.yml", "Verify published core artifacts"],
    ["site-release.yml", "Verify registry and tarball metadata"],
  ])("%s gives %s room for a 30-minute registry wait", (file, name) => {
    const step = workflowStep(file, name);
    const minutes = Number(/timeout-minutes: (\d+)/.exec(step)?.[1]);
    expect(minutes).toBeGreaterThanOrEqual(40);
  });
});

describe("a merge landing mid-release never fails the version push", () => {
  test.each([
    [
      "release.yml",
      "chore(release): version packages",
      "steps.release_mode.outputs.mode",
    ],
    [
      "site-release.yml",
      "chore(release): version site and theme packages",
      "needs.classify.outputs.mode",
    ],
  ])(
    "%s pushes through the merge-aware version push",
    (file, message, mode) => {
      const step = workflowStep(file, "Commit and push version bump");
      expect(step).toContain(`RELEASE_MODE: \${{ ${mode} }}`);
      expect(step).toContain(
        `bun scripts/push-version-commit.ts "${message}" "$RELEASE_MODE"`,
      );
      expect(step).not.toContain("git push");
    },
  );
});

describe("core release workflow", () => {
  test("publishes through GitHub OIDC without a registry token", () => {
    const workflow = readWorkflow("release.yml");
    const publishStep = workflowStep("release.yml", "Publish to npm");

    expect(workflow).toContain("id-token: write");
    expect(publishStep).toContain("bun run changeset:publish:core");
    expect(publishStep).not.toContain("NPM_TOKEN");
    expect(publishStep).not.toContain("_authToken");
  });

  test("publishes the stable site and proves its exact registry pairing before core", () => {
    const workflow = readWorkflow("release.yml");
    const versionIndex = workflow.indexOf(
      "- name: Version core packages or coordinated stable plan",
    );
    const siteIndex = workflow.indexOf(
      "- name: Coordinate stable site publication",
    );
    const evidenceIndex = workflow.indexOf(
      "- name: Run exact stable-site registry matrix",
    );
    const publishIndex = workflow.indexOf("- name: Publish to npm");

    expect(versionIndex).toBeGreaterThanOrEqual(0);
    expect(siteIndex).toBeGreaterThan(versionIndex);
    expect(evidenceIndex).toBeGreaterThan(siteIndex);
    expect(publishIndex).toBeGreaterThan(evidenceIndex);

    const siteStep = workflowStep(
      "release.yml",
      "Coordinate stable site publication",
    );
    expect(siteStep).toContain(
      "if: steps.release_mode.outputs.mode != 'standard'",
    );
    // Dispatching Site CI pinned to this commit, waiting for it and for Site
    // Release, and confirming the whole site lane on npm are tested in
    // scripts/lib/graduation-site-release.test.ts.
    expect(siteStep).toContain(
      'bun scripts/graduation-site-release.ts "$(git rev-parse HEAD)"',
    );
    // A dispatch on main alone checks main's tip, not this commit.
    expect(siteStep).not.toContain("gh workflow run");

    const evidenceStep = workflowStep(
      "release.yml",
      "Run exact stable-site registry matrix",
    );
    expect(evidenceStep).toContain('RIZOM_PUBLIC_API_REGISTRY_EVIDENCE: "1"');
    expect(evidenceStep).toContain(
      "RIZOM_PUBLIC_API_BRAIN_VERSION: ${{ steps.release_mode.outputs.brain_candidate_version }}",
    );
    expect(evidenceStep).toContain("public-authoring-registry-packed.test.ts");
    expect(workflow).not.toContain("Start stable site release checks");
  });
});

describe("site release workflow", () => {
  test("publishes through GitHub OIDC without a registry token", () => {
    const workflow = readWorkflow("site-release.yml");
    const publishStep = workflowStep(
      "site-release.yml",
      "Publish site and theme packages to npm",
    );

    expect(workflow).toContain("id-token: write");
    expect(publishStep).toContain("bun run changeset:publish:site");
    expect(publishStep).not.toContain("NPM_TOKEN");
    expect(publishStep).not.toContain("_authToken");
  });

  test("deprecates both retired site packages outside the OIDC publish step", () => {
    const deprecationStep = workflowStep(
      "site-release.yml",
      "Deprecate retired alpha-only site packages",
    );

    expect(deprecationStep).toContain("@rizom/site-sections@*");
    expect(deprecationStep).toContain("@rizom/site-rizom@*");
    expect(deprecationStep).toContain("NPM_TOKEN");
    expect(deprecationStep.match(/npm deprecate .* \|\| true/gu)).toHaveLength(
      2,
    );
    expect(deprecationStep).toContain(
      "bun scripts/verify-retired-package-deprecations.ts",
    );
  });

  test("versions in standard mode only and publishes after the core it needs", () => {
    const workflow = readWorkflow("site-release.yml");

    expect(workflow).toContain("name: Classify Site Release");
    expect(
      jobCondition(parseWorkflow("site-release.yml"), "release"),
    ).toContain(" && needs.classify.outputs.mode != 'stable-exit' && ");

    const versionStep = workflowStep(
      "site-release.yml",
      "Version site and theme packages",
    );
    expect(versionStep).toContain(
      "if: needs.classify.outputs.mode == 'standard'",
    );

    const prerequisiteStep = workflowStep(
      "site-release.yml",
      "Verify compatible core runtime is published",
    );
    expect(prerequisiteStep).toContain(
      "BRAIN_CANDIDATE_VERSION: ${{ needs.classify.outputs.brain_candidate_version }}",
    );
    expect(prerequisiteStep).toContain(
      "^[0-9]+\\.[0-9]+\\.[0-9]+-alpha\\.[0-9]+$",
    );
    expect(prerequisiteStep).toContain('npm view "@rizom/brain@${expected}"');

    expect(
      workflow.indexOf("- name: Publish site and theme packages to npm"),
    ).toBeGreaterThan(
      workflow.indexOf("- name: Verify compatible core runtime is published"),
    );
  });
});

describe("docs content sync", () => {
  test("keeps the docs credential out of the release runner and renderer", () => {
    const workflow = parseWorkflow("release.yml");
    const docs = workflow.jobs["docs"];
    expect(docs?.needs).toEqual(["source", "release"]);
    expect(docs?.["permissions"]).toEqual({ contents: "read" });
    expect(jobCondition(workflow, "docs")).toContain(
      "github.ref == 'refs/heads/main'",
    );
    expect(checkoutRef(workflow, "docs")).toBe(
      "${{ needs.source.outputs.sha }}",
    );
    expect(docs?.steps[0]?.with?.["persist-credentials"]).toBe(false);
    // Which of two synced commits is newer takes the whole history to say.
    expect(docs?.steps[0]?.with?.["fetch-depth"]).toBe(0);
    expect(
      docs?.steps.some(
        (s) => s.run === "bun install --frozen-lockfile --ignore-scripts",
      ),
    ).toBe(true);
    expect(docs?.steps.at(-2)?.run).toContain(
      "bun --no-env-file scripts/sync-docs-content.ts",
    );
    const publish = docs?.steps.at(-1);
    expect(publish?.name).toBe("Sync docs content repo");
    expect(publish?.env).toEqual({
      GH_TOKEN: "${{ secrets.DOCS_CONTENT_SYNC_TOKEN }}",
    });
    expect(
      readWorkflow("release.yml").match(/DOCS_CONTENT_SYNC_TOKEN/g),
    ).toHaveLength(1);
    expect(publish?.run).not.toContain("bun ");
    expect(publish?.run).toContain('if [[ -z "${GH_TOKEN:-}" ]]');
    expect(publish?.run).toContain(
      'git -C "$workdir/content" add -A doc guide',
    );
  });
});
