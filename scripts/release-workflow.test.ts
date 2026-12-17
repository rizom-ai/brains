import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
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
      ` {6}- name: ${escapedName}\\n[\\s\\S]*?(?=\\n {6}- name:|$)`,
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
  jobs: z.record(
    z.string(),
    z.looseObject({
      if: z.string().optional(),
      uses: z.string().optional(),
      needs: z.union([z.string(), z.array(z.string())]).optional(),
      with: z.record(z.string(), z.unknown()).optional(),
      steps: z
        .array(
          z.looseObject({
            name: z.string().optional(),
            uses: z.string().optional(),
            with: z.looseObject({ ref: z.string().optional() }).optional(),
            run: z.string().optional(),
          }),
        )
        .default([]),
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

function jobCondition(workflow: Workflow, jobName: string): string {
  return (workflow.jobs[jobName]?.if ?? "")
    .replace(/^\$\{\{|\}\}$/gu, "")
    .replace(/\s+/gu, " ")
    .replace(/\( /gu, "(")
    .trim();
}

// A run chained off CI may release only when that CI run was started by main
// itself: a push to main, or a dispatch on main, in this repository. A pull
// request from a fork whose branch is named main raises the same event.
const trustedTriggerGuard = [
  "github.repository == 'rizom-ai/brains' &&",
  "((github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main') ||",
  "(github.event.workflow_run.conclusion == 'success' &&",
  "github.event.workflow_run.head_sha != '' &&",
  "(github.event.workflow_run.event == 'push' ||",
  "github.event.workflow_run.event == 'workflow_dispatch') &&",
  "github.event.workflow_run.head_repository.full_name == github.repository &&",
  "github.event.workflow_run.head_branch == 'main'))",
].join(" ");

const workflowFiles = readdirSync(
  join(repositoryRoot, ".github/workflows"),
).filter((fileName) => fileName.endsWith(".yml"));

describe("workflows chained off another workflow's completion", () => {
  const chained = workflowFiles.filter(
    (fileName) => parseWorkflow(fileName).on.workflow_run !== undefined,
  );

  test("are exactly the two release workflows", () => {
    expect(chained.sort()).toEqual(["release.yml", "site-release.yml"]);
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

  test.each(chained)(
    "%s pins every checkout to the CI or dispatch revision",
    (fileName) => {
      const workflow = parseWorkflow(fileName);
      for (const [name, job] of Object.entries(workflow.jobs)) {
        if (job.uses || name === "defer-stable-exit") continue;
        const checkout = job.steps.find((step) =>
          step.uses?.startsWith("actions/checkout@"),
        );
        expect(checkout?.with?.ref).toBe(
          fileName === "site-release.yml" && name === "release"
            ? "${{ needs.classify.outputs.revision }}"
            : "${{ github.event.workflow_run.head_sha || github.sha }}",
        );
      }
    },
  );

  test.each(chained)(
    "%s proves the revision is on main before running its code",
    (fileName) => {
      const workflow = parseWorkflow(fileName);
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
    },
  );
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

describe("release dist-tags", () => {
  test.each([
    ["release.yml", "Publish to npm", "core"],
    ["site-release.yml", "Publish site and theme packages to npm", "site"],
  ])(
    "%s checks the published lane's tags before reporting success",
    (file, publish, lane) => {
      const workflow = readWorkflow(file);
      const step = workflowStep(file, "Verify published dist-tags");
      expect(workflow.indexOf(step)).toBeGreaterThan(
        workflow.indexOf(`- name: ${publish}`),
      );
      expect(step).toContain(`bun scripts/verify-release-tags.ts ${lane}`);
      expect(step).not.toContain("continue-on-error");
      expect(step).not.toContain("if:");
    },
  );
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

  test.each(["release.yml", "site-release.yml"])(
    "%s allows recovery only from the generated stable version commit on main",
    (file) => {
      const step = workflowStep(file, "Verify release revision is on main");
      expect(step).toContain(
        "STABLE_VERSION_SHA: ${{ inputs.stable_version_sha }}",
      );
      expect(step).toContain("bash scripts/checkout-stable-version.sh");
      expect(
        step.indexOf("git merge-base --is-ancestor HEAD origin/main"),
      ).toBeLessThan(step.indexOf("bash scripts/checkout-stable-version.sh"));
      expect(workflowStep(file, "Detect release mode")).toContain(
        '"$mode" != "stable-version"',
      );
    },
  );

  test("a stable retry neither versions a second time nor trusts the SDK alone", () => {
    for (const step of [
      "Version core packages or coordinated stable plan",
      "Commit and push version bump",
    ]) {
      expect(workflowStep("release.yml", step)).toContain(
        "if: steps.release_mode.outputs.mode != 'stable-version'",
      );
    }
    const step = workflowStep(
      "release.yml",
      "Coordinate stable site publication",
    );
    expect(step).toContain('site_release_passed "$previous_site_release"');
    expect(step).toContain("--event workflow_dispatch");
    expect(step).toContain("Stable Site ${release_sha}");
    expect(step).not.toContain("--commit");
    expect(step).not.toContain("git rev-parse origin/main");
    const evidence = workflowStep(
      "release.yml",
      "Run exact stable-site registry matrix",
    );
    expect(evidence).toContain("bun scripts/verify-release-tags.ts site");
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
    expect(siteStep).toContain("gh workflow run site-release.yml --ref main");
    expect(siteStep).toContain('-f stable_version_sha="$release_sha"');
    expect(siteStep).toContain(
      'gh run watch "$site_release_run" --exit-status',
    );
    expect(siteStep).toContain('npm view "@rizom/site@${expected_site}"');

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

  test("after main moves, Site CI and publication use the same validated version commit", () => {
    const workflow = parseWorkflow("site-release.yml");
    expect(readWorkflow("site-release.yml")).toContain(
      "format('Stable Site {0}', inputs.stable_version_sha)",
    );
    expect(workflowStep("site-release.yml", "Detect release mode")).toContain(
      "revision=$(git rev-parse HEAD)",
    );
    const checks = workflow.jobs["stable-ci"];
    expect(checks?.needs).toBe("classify");
    expect(checks?.uses).toBe("./.github/workflows/site-ci.yml");
    expect(checks?.with?.["stable_version_sha"]).toBe(
      "${{ needs.classify.outputs.revision }}",
    );
    expect(jobCondition(workflow, "stable-ci")).toEndWith(
      " && needs.classify.outputs.mode == 'stable-version'",
    );
    const checkout = workflowStep("site-ci.yml", "Check out code");
    expect(checkout).toContain(
      "ref: ${{ inputs.stable_version_sha || github.sha }}",
    );
    expect(workflow.jobs["release"]?.needs).toEqual(["classify", "stable-ci"]);
    expect(jobCondition(workflow, "release")).toContain(
      "needs.classify.outputs.mode == 'stable-version' && needs.stable-ci.result == 'success'",
    );
  });

  test("keeps standard versioning serialized while stable publication bypasses the core wait lock", () => {
    const workflow = readWorkflow("site-release.yml");

    expect(workflow).toContain("name: Classify Site Release");
    expect(workflow).toContain(
      "group: ${{ needs.classify.outputs.mode == 'stable-version' && 'npm-stable-site-release' || 'npm-release-main' }}",
    );
    expect(
      jobCondition(parseWorkflow("site-release.yml"), "release"),
    ).toContain(
      "needs.classify.outputs.mode == 'standard' && needs.stable-ci.result == 'skipped'",
    );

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
      "git show HEAD^:packages/brain-cli/package.json",
    );
    expect(prerequisiteStep).toContain("^0\\.2\\.0-alpha\\.[0-9]+$");
    expect(prerequisiteStep).toContain('npm view "@rizom/brain@${expected}"');

    expect(
      workflow.indexOf("- name: Publish site and theme packages to npm"),
    ).toBeGreaterThan(
      workflow.indexOf("- name: Verify compatible core runtime is published"),
    );
  });
});

describe("docs content sync", () => {
  test("stages the doc and guide folders it writes", () => {
    const step = workflowStep("release.yml", "Sync docs content repo");
    expect(step).toContain("bun scripts/sync-docs-content.ts");
    expect(step).toContain('git -C "$workdir/content" add -A doc guide');
  });
});
