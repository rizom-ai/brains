import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseYamlDocument } from "@brains/utils/yaml";
import { z } from "@brains/utils/zod";
import {
  publishGraduationSiteLane,
  type WorkflowRuns,
} from "./graduation-site-release";

const workflowSchema = z.looseObject({
  "run-name": z.string().optional(),
  on: z.looseObject({
    workflow_dispatch: z
      .looseObject({ inputs: z.record(z.string(), z.unknown()).optional() })
      .nullish(),
  }),
  jobs: z.record(
    z.string(),
    z.looseObject({
      steps: z.array(
        z.looseObject({
          name: z.string().optional(),
          id: z.string().optional(),
          if: z.string().optional(),
          uses: z.string().optional(),
          run: z.string().optional(),
          with: z.record(z.string(), z.unknown()).optional(),
          env: z.record(z.string(), z.unknown()).optional(),
        }),
      ),
    }),
  ),
});
type Workflow = z.output<typeof workflowSchema>;
type Step = Workflow["jobs"][string]["steps"][number];

function workflow(fileName: string): Workflow {
  const parsed = parseYamlDocument(
    readFileSync(
      join(import.meta.dir, "../../.github/workflows", fileName),
      "utf8",
    ),
    workflowSchema,
  );
  if (!parsed.ok) throw new Error(`Invalid ${fileName}: ${parsed.error}`);
  return parsed.data;
}

function steps(fileName: string, job: string): Step[] {
  return workflow(fileName).jobs[job]?.steps ?? [];
}

function stepNamed(fileName: string, job: string, name: string): Step {
  const step = steps(fileName, job).find(
    (candidate) => candidate.name === name,
  );
  if (!step) throw new Error(`${fileName} ${job} has no step "${name}"`);
  return step;
}

const checkout = (fileName: string, job: string): Step | undefined =>
  steps(fileName, job).find((step) =>
    step.uses?.startsWith("actions/checkout@"),
  );

let scratch: string;
beforeAll(async () => {
  scratch = await mkdtemp(join(tmpdir(), "graduation-site-release-"));
});
afterAll(async () => {
  await rm(scratch, { recursive: true, force: true });
});

/** Runs a workflow step's own shell, as the runner would, and reads its outputs. */
async function runStep(
  step: Step,
  env: Record<string, string>,
): Promise<{ exitCode: number; outputs: Record<string, string> }> {
  const outputFile = join(scratch, `output-${crypto.randomUUID()}`);
  await Bun.write(outputFile, "");
  const child = Bun.spawn(["bash", "-c", step.run ?? "exit 97"], {
    env: { PATH: process.env["PATH"], GITHUB_OUTPUT: outputFile, ...env },
    stdout: "ignore",
    stderr: "ignore",
  });
  const exitCode = await child.exited;
  const outputs = Object.fromEntries(
    (await Bun.file(outputFile).text())
      .split("\n")
      .filter((line) => line.includes("="))
      .map((line) => {
        const at = line.indexOf("=");
        return [line.slice(0, at), line.slice(at + 1)];
      }),
  );
  return { exitCode, outputs };
}

/** The commit Site Release reads out of the Site CI run that triggered it. */
async function pinRead(event: string, title: string): Promise<string> {
  const read = await runStep(
    stepNamed(
      "site-release.yml",
      "classify",
      "Read the graduation commit Site CI checked",
    ),
    { CI_EVENT: event, CI_TITLE: title },
  );
  if (read.exitCode !== 0) throw new Error(`Site Release refused "${title}"`);
  return read.outputs["sha"] ?? "";
}

const V = "1111111111111111111111111111111111111111";
const T = "2222222222222222222222222222222222222222";

interface Run {
  id: string;
  workflow: string;
  event: string;
  /** What GitHub records for the run: the tip of the branch it started on. */
  headSha: string;
  title: string;
  /** What the run checked out, and so checked or published. */
  revision: string;
}

/**
 * GitHub Actions as far as the graduation touches it. A dispatch names a
 * branch, never a commit, so a dispatched run always starts on main's tip.
 * Titles and checkouts follow the workflow files; the tests below hold the
 * files to the same expressions.
 */
function github(options: { main: string; siteCiPasses?: boolean }): {
  runs: Run[];
  published: string[];
  actions: WorkflowRuns;
  push: () => Promise<Run>;
} {
  const runs: Run[] = [];
  const published: string[] = [];
  const start = (run: Omit<Run, "id">): Run => {
    const started = { ...run, id: String(runs.length + 1) };
    runs.unshift(started);
    return started;
  };
  const siteCi = (event: string, sha: string | undefined): Run =>
    start({
      workflow: "site-ci.yml",
      event,
      headSha: options.main,
      // run-name, then the checkout's `ref: ${{ inputs.sha }}`.
      title:
        sha === undefined
          ? event === "push"
            ? "feat: a commit message"
            : "Site CI"
          : `Site CI at ${sha}`,
      revision: sha ?? options.main,
    });
  // Site Release starts when a Site CI run on main succeeds, and publishes
  // the site lane from the revision classify checked out.
  const siteRelease = async (ci: Run): Promise<Run> => {
    const pinned = await pinRead(ci.event, ci.title);
    const release = start({
      workflow: "site-release.yml",
      event: "workflow_run",
      headSha: options.main,
      title:
        ci.event === "workflow_dispatch"
          ? `Site Release after ${ci.title}`
          : "Site Release",
      revision: pinned || ci.headSha,
    });
    published.push(release.revision);
    return release;
  };
  const complete = async (run: Run): Promise<boolean> => {
    if (run.workflow !== "site-ci.yml") return true;
    if (options.siteCiPasses === false) return false;
    await siteRelease(run);
    return true;
  };
  return {
    runs,
    published,
    push: async (): Promise<Run> => {
      const run = siteCi("push", undefined);
      await complete(run);
      return run;
    },
    actions: {
      latest: async (file, title): Promise<string | undefined> =>
        runs.find((run) => run.workflow === file && run.title === title)?.id,
      dispatch: async (file, inputs): Promise<void> => {
        if (file !== "site-ci.yml") throw new Error(`Unexpected ${file}`);
        siteCi("workflow_dispatch", inputs["sha"]);
      },
      succeeded: async (id): Promise<boolean> => {
        const run = runs.find((candidate) => candidate.id === id);
        if (!run) throw new Error(`No run ${id}`);
        return complete(run);
      },
    },
  };
}

const quiet = { log: (): void => {}, sleep: async (): Promise<void> => {} };

describe("a graduation interrupted after its version commit, retried once main has moved", () => {
  test("checks and publishes the site lane from the version commit, not main's tip", async () => {
    const hub = github({ main: T });
    await publishGraduationSiteLane({
      sha: V,
      runs: hub.actions,
      sitePublished: async () => hub.published.includes(V),
      ...quiet,
    });

    const [siteRelease, siteCi] = hub.runs;
    // GitHub starts the dispatched run on main's tip; the run checks V.
    expect(siteCi).toMatchObject({
      workflow: "site-ci.yml",
      headSha: T,
      revision: V,
    });
    expect(siteRelease).toMatchObject({
      workflow: "site-release.yml",
      headSha: T,
      revision: V,
    });
    expect(hub.published).toEqual([V]);
  });

  test("a second retry waits for its own runs, not the failed attempt's", async () => {
    const failing = github({ main: T, siteCiPasses: false });
    const retry = (hub: ReturnType<typeof github>): Promise<void> =>
      publishGraduationSiteLane({
        sha: V,
        runs: hub.actions,
        sitePublished: async () => hub.published.includes(V),
        ...quiet,
      });
    await expect(retry(failing)).rejects.toThrow("Site CI");

    const hub = github({ main: T });
    hub.runs.push(...failing.runs);
    await retry(hub);
    expect(hub.published).toEqual([V]);
    expect(
      hub.runs.filter((run) => run.workflow === "site-ci.yml"),
    ).toHaveLength(2);
  });

  test("a push to main meanwhile still releases what its own Site CI run checked", async () => {
    const hub = github({ main: T });
    await hub.push();
    expect(hub.published).toEqual([T]);
  });
});

describe("publishing the graduation's site lane", () => {
  test("dispatches nothing when every site-lane package is already on npm", async () => {
    const hub = github({ main: T });
    await publishGraduationSiteLane({
      sha: V,
      runs: hub.actions,
      sitePublished: async () => true,
      ...quiet,
    });
    expect(hub.runs).toEqual([]);
  });

  test("fails when Site CI fails on the version commit", async () => {
    const hub = github({ main: T, siteCiPasses: false });
    await expect(
      publishGraduationSiteLane({
        sha: V,
        runs: hub.actions,
        sitePublished: async () => false,
        ...quiet,
      }),
    ).rejects.toThrow(`Site CI failed on ${V}`);
    expect(hub.published).toEqual([]);
  });

  test("fails when no run for the version commit appears", async () => {
    const hub = github({ main: T });
    await expect(
      publishGraduationSiteLane({
        sha: V,
        runs: { ...hub.actions, dispatch: async () => {} },
        sitePublished: async () => false,
        ...quiet,
      }),
    ).rejects.toThrow(`Timed out waiting for Site CI at ${V}`);
  });

  test("fails when Site Release ends without the site lane on npm", async () => {
    const hub = github({ main: T });
    await expect(
      publishGraduationSiteLane({
        sha: V,
        runs: hub.actions,
        sitePublished: async () => false,
        ...quiet,
      }),
    ).rejects.toThrow("without publishing every site-lane package");
  });
});

// The model above follows these expressions; a change to either file that
// breaks the pairing fails here.
describe("Site CI pinned to a graduation commit", () => {
  test("takes the commit as a dispatch input and names the run after it", () => {
    const siteCi = workflow("site-ci.yml");
    expect(siteCi.on.workflow_dispatch?.inputs).toHaveProperty("sha");
    expect(siteCi["run-name"]).toBe(
      "${{ inputs.sha && format('Site CI at {0}', inputs.sha) || '' }}",
    );
  });

  test("checks out the pinned commit in every job", () => {
    const jobs = Object.keys(workflow("site-ci.yml").jobs);
    expect(jobs.length).toBeGreaterThan(0);
    for (const job of jobs)
      expect(checkout("site-ci.yml", job)?.with?.["ref"]).toBe(
        "${{ inputs.sha }}",
      );
  });

  test("refuses a pin that is not a full commit id before checking anything out", async () => {
    // A branch name would check out one thing while Site Release, finding no
    // commit in the title, released main's tip on the strength of that run.
    for (const job of Object.keys(workflow("site-ci.yml").jobs)) {
      const [verify] = steps("site-ci.yml", job);
      expect(verify?.if).toBe("inputs.sha != ''");
      expect(verify?.env).toEqual({ PINNED_SHA: "${{ inputs.sha }}" });
      const check = async (sha: string): Promise<number> =>
        verify ? (await runStep(verify, { PINNED_SHA: sha })).exitCode : 97;
      expect(await check(V)).toBe(0);
      expect(await check("main")).not.toBe(0);
      expect(await check(V.slice(0, 12))).not.toBe(0);
      expect(await check(`${V} `)).not.toBe(0);
    }
  });
});

describe("Site Release after a pinned Site CI run", () => {
  test("reads the pin from the triggering run before checking out", () => {
    const classify = steps("site-release.yml", "classify");
    const read = classify.findIndex((step) => step.id === "pin");
    expect(read).toBe(0);
    expect(classify[read]?.env).toEqual({
      CI_EVENT: "${{ github.event.workflow_run.event }}",
      CI_TITLE: "${{ github.event.workflow_run.display_title }}",
    });
    expect(checkout("site-release.yml", "classify")?.with?.["ref"]).toBe(
      "${{ steps.pin.outputs.sha || github.event.workflow_run.head_sha || 'main' }}",
    );
  });

  test("names its run after the Site CI run, so Core Release can find it", () => {
    expect(workflow("site-release.yml")["run-name"]).toBe(
      "${{ github.event.workflow_run.event == 'workflow_dispatch' && format('Site Release after {0}', github.event.workflow_run.display_title) || '' }}",
    );
    // GitHub cuts a commit-message title at 72 characters. Titles this short
    // read back whole whether or not it cuts a run-name too.
    expect(`Site Release after Site CI at ${V}`.length).toBeLessThanOrEqual(72);
  });

  test("takes a pin only from a dispatched run's title", async () => {
    expect(await pinRead("workflow_dispatch", `Site CI at ${V}`)).toBe(V);
    expect(await pinRead("workflow_dispatch", "Site CI")).toBe("");
    // A push run's title is its commit message, which anyone merging writes.
    expect(await pinRead("push", `Site CI at ${V}`)).toBe("");
    await expect(
      pinRead("workflow_dispatch", "Site CI at main"),
    ).rejects.toThrow("refused");
  });

  test("lets only the unfinished graduation be pinned", () => {
    const choose = stepNamed(
      "site-release.yml",
      "classify",
      "Choose the commit Site CI verified",
    );
    expect(choose.run).toBe("bun scripts/release-source.ts site-ci.yml");
    expect(choose.env?.["GRADUATION_SHA"]).toBe("${{ steps.pin.outputs.sha }}");
  });

  test("publishes the pinned commit", () => {
    expect(checkout("site-release.yml", "release")?.with?.["ref"]).toBe(
      "${{ needs.classify.outputs.mode == 'stable-version' && (needs.classify.outputs.graduation || github.event.workflow_run.head_sha) || needs.classify.outputs.sha }}",
    );
  });
});

describe("Core Release coordinating the stable site lane", () => {
  test("pins Site CI to the commit it has checked out", () => {
    const step = stepNamed(
      "release.yml",
      "release",
      "Coordinate stable site publication",
    );
    expect(step.if).toBe("steps.release_mode.outputs.mode != 'standard'");
    expect(step.run).toBe(
      'bun scripts/graduation-site-release.ts "$(git rev-parse HEAD)"',
    );
    expect(step.env).toEqual({ GH_TOKEN: "${{ secrets.GITHUB_TOKEN }}" });
  });
});
