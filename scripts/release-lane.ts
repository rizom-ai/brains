#!/usr/bin/env bun
import {
  assertCoordinatedStableReleasePlan,
  assertReleaseConfigReferencesWorkspacePackages,
  assertReleasePlanMatchesLane,
  graduationMachine,
  graduationStage,
  inferReleaseLane,
  migratePrereleaseHistory,
  readPrereleaseHistory,
  packageMatchesReleaseLane,
  resolveReleaseVersionStrategy,
  type ReleaseLane,
} from "@brains/build-tools";
import assembleReleasePlan from "@changesets/assemble-release-plan";
import { readConfig } from "@changesets/config";
import parseChangesetFile from "@changesets/parse";
import { getPackages } from "@manypkg/get-packages";
import { isNotFoundError } from "@brains/utils/predicates";
import { z } from "@brains/utils/zod";
import {
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  rmdir,
} from "node:fs/promises";
import { appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { releaseMode } from "./lib/graduation";
import { RELEASE_LINE_FILE, readReleaseLine } from "./lib/release-line";
import { NOMINATION_FILE } from "./lib/stable-candidate";
import { gitIn } from "./lib/version-commit";

const repositoryRoot = process.cwd();
const changesetDir = join(repositoryRoot, ".changeset");

const changesetConfigSchema = z.looseObject({
  fixed: z.array(z.array(z.string())).default([]),
  linked: z.array(z.array(z.string())).default([]),
  ignore: z.array(z.string()).default([]),
});

// Only `packages` selects workspace members; a group's `dependencies` may name
// external packages that are correctly absent from the workspace.
const syncpackGroupSchema = z.looseObject({
  packages: z.array(z.string()).default([]),
});
const syncpackConfigSchema = z.looseObject({
  versionGroups: z.array(syncpackGroupSchema).default([]),
  semverGroups: z.array(syncpackGroupSchema).default([]),
});

const command = process.argv[2];
const requestedLane = process.argv[3];

if (command === "add") {
  await addChangeset(
    requestedLane === undefined ? undefined : parseLane(requestedLane),
  );
} else if (command === "check") {
  if (requestedLane === undefined) {
    await validateRepository();
  } else {
    await validateLane(parseLane(requestedLane));
  }
} else if (command === "version") {
  await versionLane(parseLane(requestedLane));
} else if (command === "mode") {
  await reportMode();
} else {
  throw new Error(
    "Usage: bun scripts/release-lane.ts <add|check|version|mode> [core|site]",
  );
}

interface PendingChangeset {
  fileName: string;
  id: string;
  lane: ReleaseLane;
  summary: string;
  releases: ReturnType<typeof parseChangesetFile>["releases"];
}

async function addChangeset(
  explicitLane: ReleaseLane | undefined,
): Promise<void> {
  await assertNoUnscopedPendingChangesets();
  const before = new Set(await rootChangesetFiles());
  const exitCode = await run([process.execPath, "run", "changeset:raw"]);
  if (exitCode !== 0) {
    process.exit(exitCode);
  }

  const created = (await rootChangesetFiles()).filter(
    (fileName) => !before.has(fileName),
  );
  if (created.length === 0) {
    console.log("No changeset created.");
    return;
  }
  if (created.length !== 1) {
    throw new Error(
      `Expected one changeset, but found ${created.length}: ${created.join(", ")}`,
    );
  }

  const sourceName = created[0];
  if (sourceName === undefined) {
    throw new Error("Expected a newly created changeset");
  }
  const parsed = parseChangesetFile(
    await readFile(join(changesetDir, sourceName), "utf8"),
  );
  const lane = explicitLane ?? inferReleaseLane(parsed.releases);
  const targetName = `${lane}--${sourceName}`;
  await rename(join(changesetDir, sourceName), join(changesetDir, targetName));
  await validateRepository();
  console.log(`Queued .changeset/${targetName} for the ${lane} release lane.`);
}

/**
 * Prints how a release of the checked-out commit runs, and writes it to
 * GITHUB_OUTPUT with the brain alpha that a stable release graduates.
 */
async function reportMode(): Promise<void> {
  const { mode, brainAlpha = "" } = await releaseMode(
    gitIn(repositoryRoot),
    "HEAD",
  );
  const outputFile = process.env["GITHUB_OUTPUT"];
  if (outputFile)
    appendFileSync(
      outputFile,
      `mode=${mode}\nbrain_candidate_version=${brainAlpha}\n`,
    );
  console.log(`Release mode: ${mode}`);
}

async function versionLane(lane: ReleaseLane): Promise<void> {
  const preState = await readPreState();
  const strategy = resolveReleaseVersionStrategy(
    lane,
    graduationStage({ preMode: preState?.mode }),
  );
  const pending = await validateRepository();

  if (strategy === "defer") {
    console.log(
      "Stable prerelease exit is versioned once by the core release; site versioning is deferred.",
    );
    return;
  }
  if (strategy === "stable") {
    await migratePrereleaseHistory(repositoryRoot);
    const exitCode = await run([
      process.execPath,
      "run",
      "changeset:version:raw",
    ]);
    if (exitCode !== 0) {
      process.exit(exitCode);
    }
    await finishVersion();
    // CLI 3 consumes the archive but leaves its empty directory behind. Never
    // discard remaining history: a nonempty archive must fail before publish.
    await rmdir(join(changesetDir, "pre")).catch((error: unknown) => {
      if (!isNotFoundError(error)) throw error;
    });
    // The nomination belongs to this exit, which its version commit ends:
    // consumed like pre.json, so no later release reads a stale one.
    await rm(join(repositoryRoot, NOMINATION_FILE), { force: true });
    return;
  }

  const selected = pending.filter((changeset) => changeset.lane === lane);
  if (selected.length === 0) {
    console.log(`No pending ${lane} changesets.`);
    return;
  }

  await migratePrereleaseHistory(repositoryRoot);
  const opposite = pending.filter((changeset) => changeset.lane !== lane);
  const stashDir = await mkdtemp(join(repositoryRoot, ".release-lane-stash-"));
  let exitCode: number;
  const stashed: PendingChangeset[] = [];

  try {
    for (const changeset of opposite) {
      await rename(
        join(changesetDir, changeset.fileName),
        join(stashDir, changeset.fileName),
      );
      stashed.push(changeset);
    }
    exitCode = await run([process.execPath, "run", "changeset:version:raw"]);
  } finally {
    for (const changeset of stashed.reverse()) {
      await rename(
        join(stashDir, changeset.fileName),
        join(changesetDir, changeset.fileName),
      );
    }
    await rm(stashDir, { recursive: true, force: true });
  }

  if (exitCode !== 0) {
    process.exit(exitCode);
  }
  await finishVersion();
}

async function finishVersion(): Promise<void> {
  await formatChangelogs();
  // Frozen installs tolerate stale workspace versions. Refresh them and
  // their internal pins in the same commit as the bumped manifests.
  const exitCode = await run([
    process.execPath,
    "install",
    "--lockfile-only",
    "--ignore-scripts",
  ]);
  if (exitCode !== 0) process.exit(exitCode);
}

/**
 * Changesets indents every line of a summary under its entry, its blank lines
 * too, so a summary of more than one paragraph writes lines of spaces the
 * format check rejects. The changelogs a version writes are formatted as
 * every other file is.
 */
async function formatChangelogs(): Promise<void> {
  const { packages } = await getPackages(repositoryRoot);
  const changelogs = packages
    .map(({ dir }) => join(dir, "CHANGELOG.md"))
    .filter((path) => existsSync(path));
  if (changelogs.length === 0) return;
  const exitCode = await run([
    process.execPath,
    "fmt",
    "--no-script",
    ...changelogs,
  ]);
  if (exitCode !== 0) {
    process.exit(exitCode);
  }
}

async function validateRepository(): Promise<PendingChangeset[]> {
  await assertNoUnscopedPendingChangesets();
  await assertConsumedChangesetsReferenceWorkspacePackages();
  await assertReleaseConfigNamesLivePackages();
  const pending = await pendingChangesets();
  for (const lane of ["core", "site"] as const) {
    assertChangesetsMatchLane(lane, pending);
  }

  const preState = await readPreState();
  if (preState !== undefined && versionsGlobally(preState)) {
    await validateStableReleasePlan(pending, preState);
  } else {
    for (const lane of ["core", "site"] as const) {
      await validateLanePlan(lane, pending, preState);
    }
  }

  console.log(
    `Validated ${pending.length} pending changeset${pending.length === 1 ? "" : "s"} across independent release lanes.`,
  );
  return pending;
}

async function validateLane(
  lane: ReleaseLane,
  knownPending?: readonly PendingChangeset[],
): Promise<void> {
  const pending = knownPending ?? (await pendingChangesets());
  assertChangesetsMatchLane(lane, pending);
  const preState = await readPreState();
  if (preState !== undefined && versionsGlobally(preState)) {
    await validateStableReleasePlan(pending, preState);
    return;
  }
  await validateLanePlan(lane, pending, preState);
}

/** Whether the next version step is a stable graduation's, for both lanes. */
function versionsGlobally({
  mode,
}: NonNullable<Parameters<typeof assembleReleasePlan>[3]>): boolean {
  const stage = graduationStage({ preMode: mode });
  return stage !== undefined && graduationMachine.can(stage, "version");
}

function assertChangesetsMatchLane(
  lane: ReleaseLane,
  pending: readonly PendingChangeset[],
): void {
  const wrongExplicitPackages = pending
    .filter((changeset) => changeset.lane === lane)
    .flatMap((changeset) =>
      changeset.releases
        .filter((release) => !packageMatchesReleaseLane(release.name, lane))
        .map((release) => `${changeset.fileName}: ${release.name}`),
    );
  if (wrongExplicitPackages.length > 0) {
    throw new Error(
      `${lane} changeset queue contains packages from the other lane:\n${wrongExplicitPackages.join("\n")}`,
    );
  }
}

async function validateLanePlan(
  lane: ReleaseLane,
  allPending: readonly PendingChangeset[],
  preState: Parameters<typeof assembleReleasePlan>[3],
): Promise<void> {
  const pending = allPending.filter((changeset) => changeset.lane === lane);
  if (pending.length === 0) {
    return;
  }

  const { packages, privatePackages, config } = await releasePlanContext();
  const plan = assembleReleasePlan(
    pending.map(changesetInput),
    packages,
    config,
    preState,
  );
  assertReleasePlanMatchesLane(
    lane,
    plan.releases.map((release) => ({
      name: release.name,
      type: release.type,
      private: privatePackages.has(release.name),
      ...(release.newVersion === undefined
        ? {}
        : { newVersion: release.newVersion }),
    })),
  );
  if (preState === undefined) {
    await assertPlanStaysOnReleaseLine(
      plan.releases.filter(({ name }) => !privatePackages.has(name)),
      pending,
    );
  }
}

/**
 * Outside prerelease mode a merged changeset publishes as it is, so a `minor`
 * would open the next line by itself. Refuse it until the stated line is
 * raised. A line raised ahead of its first minor still lets patches through.
 */
async function assertPlanStaysOnReleaseLine(
  releases: ReturnType<typeof assembleReleasePlan>["releases"],
  pending: readonly PendingChangeset[],
): Promise<void> {
  const line = await readReleaseLine(repositoryRoot);
  const leaving = releases
    .filter(
      ({ type, newVersion }) =>
        type !== "none" && !Bun.semver.satisfies(newVersion, `<=${line}`),
    )
    .map(({ name, newVersion }) => `${name} ${newVersion}`)
    .sort();
  if (leaving.length > 0) {
    // A release can follow another package's bump, so name what asked for one.
    const asking = pending
      .filter(({ releases: asked }) =>
        asked.some(({ type }) => type === "minor" || type === "major"),
      )
      .map(({ fileName }) => `.changeset/${fileName}`);
    throw new Error(
      `These releases would leave the intended ${line} release line:\n${leaving.join("\n")}\nChangesets that ask for more than a patch: ${asking.join(", ") || "none"}\nUse a patch changeset. To open a new line on purpose, raise "line" in ${RELEASE_LINE_FILE} in the same pull request.`,
    );
  }
}

async function validateStableReleasePlan(
  pending: readonly PendingChangeset[],
  preState: NonNullable<Parameters<typeof assembleReleasePlan>[3]>,
): Promise<void> {
  const { packages, privatePackages, config } = await releasePlanContext();
  const history = await readPrereleaseHistory(repositoryRoot);
  const consumed = await Promise.all(
    history.consumedFiles.map(async (fileName) => ({
      id: fileName.startsWith("pre/")
        ? fileName.slice(0, -3)
        : `pre/${fileName.slice(0, -3)}`,
      ...parseChangesetFile(
        await readFile(join(changesetDir, fileName), "utf8"),
      ),
    })),
  );
  const plan = assembleReleasePlan(
    [...pending.map(changesetInput), ...consumed],
    packages,
    config,
    preState,
  );
  assertCoordinatedStableReleasePlan(
    plan.releases.map((release) => ({
      name: release.name,
      type: release.type,
      private: privatePackages.has(release.name),
      ...(release.newVersion === undefined
        ? {}
        : { newVersion: release.newVersion }),
    })),
  );
}

async function releasePlanContext(): Promise<{
  packages: Awaited<ReturnType<typeof getPackages>>;
  privatePackages: Set<string>;
  config: NonNullable<Awaited<ReturnType<typeof readConfig>>["config"]>;
}> {
  const packages = await getPackages(repositoryRoot);
  const result = await readConfig(repositoryRoot, packages);
  if (result.config === undefined) {
    throw new Error(result.errors.join("\n"));
  }
  const config = result.config;
  const privatePackages = new Set(
    packages.packages
      .filter(({ packageJson }) => packageJson.private === true)
      .map(({ packageJson }) => packageJson.name),
  );
  return { packages, privatePackages, config };
}

function changesetInput({ id, summary, releases }: PendingChangeset): {
  id: string;
  summary: string;
  releases: PendingChangeset["releases"];
} {
  return { id, summary, releases };
}

async function pendingChangesets(): Promise<PendingChangeset[]> {
  const history = await readPrereleaseHistory(repositoryRoot);
  const pending: PendingChangeset[] = [];

  for (const fileName of history.pendingFiles) {
    const id = fileName.slice(0, -3);
    const lane = laneFromFileName(fileName);
    if (lane === undefined) {
      continue;
    }
    const parsed = parseChangesetFile(
      await readFile(join(changesetDir, fileName), "utf8"),
    );
    pending.push({ fileName, id, lane, ...parsed });
  }

  return pending.sort((a, b) => a.fileName.localeCompare(b.fileName));
}

async function assertNoUnscopedPendingChangesets(): Promise<void> {
  const history = await readPrereleaseHistory(repositoryRoot);
  const unscoped = history.pendingFiles.filter(
    (fileName) => laneFromFileName(fileName) === undefined,
  );
  if (unscoped.length > 0) {
    throw new Error(
      `Pending changesets must use a core-- or site-- queue prefix. Recreate them with \`bun changeset\` (the lane is inferred from the packages): ${unscoped.join(", ")}`,
    );
  }
}

async function assertConsumedChangesetsReferenceWorkspacePackages(): Promise<void> {
  const history = await readPrereleaseHistory(repositoryRoot);
  if (history.consumedFiles.length === 0) {
    return;
  }

  const { packages } = await getPackages(repositoryRoot);
  const workspacePackages = new Set(
    packages.map(({ packageJson }) => packageJson.name),
  );
  const missing: string[] = [];

  for (const fileName of history.consumedFiles) {
    const parsed = parseChangesetFile(
      await readFile(join(changesetDir, fileName), "utf8"),
    );
    for (const release of parsed.releases) {
      if (!workspacePackages.has(release.name)) {
        missing.push(`${fileName}: ${release.name}`);
      }
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Consumed prerelease changesets reference packages that are no longer in the workspace:\n${missing.join("\n")}`,
    );
  }
}

/**
 * Package deletions leave inert entries behind in release and dependency
 * config. Hold both files to the live workspace so the next retirement fails
 * here instead of during a release.
 */
async function assertReleaseConfigNamesLivePackages(): Promise<void> {
  const { packages } = await getPackages(repositoryRoot);
  const changesetConfig = changesetConfigSchema.parse(
    JSON.parse(await readFile(join(changesetDir, "config.json"), "utf8")),
  );
  const syncpackConfig = syncpackConfigSchema.parse(
    JSON.parse(
      await readFile(join(repositoryRoot, ".syncpackrc.json"), "utf8"),
    ),
  );
  const syncpackPackages = [
    ...syncpackConfig.versionGroups,
    ...syncpackConfig.semverGroups,
  ].flatMap((group) => group.packages);

  assertReleaseConfigReferencesWorkspacePackages(
    packages.map(({ packageJson }) => packageJson.name),
    [
      {
        source: ".changeset/config.json",
        names: [
          ...changesetConfig.fixed.flat(),
          ...changesetConfig.linked.flat(),
          ...changesetConfig.ignore,
        ],
      },
      {
        source: ".syncpackrc.json",
        names: syncpackPackages,
      },
    ],
  );
}

async function rootChangesetFiles(): Promise<string[]> {
  return (await readdir(changesetDir))
    .filter((fileName) => fileName.endsWith(".md") && fileName !== "README.md")
    .sort();
}

async function readPreState(): Promise<
  Parameters<typeof assembleReleasePlan>[3]
> {
  return (await readPrereleaseHistory(repositoryRoot)).state;
}

function laneFromFileName(fileName: string): ReleaseLane | undefined {
  if (fileName.startsWith("core--")) {
    return "core";
  }
  if (fileName.startsWith("site--")) {
    return "site";
  }
  return undefined;
}

function parseLane(value: string | undefined): ReleaseLane {
  if (value === "core" || value === "site") {
    return value;
  }
  throw new Error("Release lane must be either core or site");
}

async function run(argv: string[]): Promise<number> {
  const child = Bun.spawn(argv, {
    cwd: repositoryRoot,
    env: process.env,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
  });
  return child.exited;
}
