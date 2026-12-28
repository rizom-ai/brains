import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import type { FetchLike } from "@brains/utils/fetch-like";

import {
  assertDirectorySyncStressTarget,
  directorySyncStressPlanSchema,
  directorySyncStressProfileSchema,
  resolveDirectorySyncStressPlan,
  runDirectorySyncStressPlan,
  type DirectorySyncStressPlan,
  type DirectorySyncStressProfile,
  type DirectorySyncStressReport,
} from "./directory-sync-stress";
import { loadPilotRegistry, type ResolvedUser } from "./load-registry";
import type { PilotConfig } from "./schema";
import { runStressCommand, type StressCommandRunner } from "./stress-command";
import { GitCheckout } from "./stress-git-checkout";
import {
  listProbeFiles,
  removeProbeFiles,
  stressProbeFiles,
  type StressProbeFiles,
} from "./stress-probes";
import {
  SystemDirectorySyncStressDriver,
  requiredEnvironmentSchema,
} from "./stress-system-driver";

export {
  runStressCommand,
  type StressCommandOptions,
  type StressCommandResult,
  type StressCommandRunner,
} from "./stress-command";

export interface DeployedDirectorySyncStressOptions {
  rootDir: string;
  handle: string;
  profile: DirectorySyncStressProfile;
  plan?: DirectorySyncStressPlan;
  confirmation: string;
  artifactsDir?: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: FetchLike;
  commandRunner?: StressCommandRunner;
  probeFiles?: StressProbeFiles;
  logger?: (message: string) => void;
  now?: () => Date;
  sleep?: (milliseconds: number) => Promise<void>;
}

export interface VerifyDirectorySyncStressAccessOptions {
  rootDir: string;
  handle: string;
  confirmation: string;
  artifactsDir?: string;
  env?: NodeJS.ProcessEnv;
  commandRunner?: StressCommandRunner;
  now?: () => Date;
}

export interface CleanupDirectorySyncStressOptions {
  rootDir: string;
  handle: string;
  confirmation: string;
  artifactsDir?: string;
  env?: NodeJS.ProcessEnv;
  commandRunner?: StressCommandRunner;
  logger?: (message: string) => void;
  now?: () => Date;
}

export interface DeployedDirectorySyncStressResult {
  runId: string;
  artifactsDir: string;
  target: {
    handle: string;
    domain: string;
    contentRepo: string;
  };
  startedAt: string;
  completedAt: string;
  report: DirectorySyncStressReport;
}

export interface VerifyDirectorySyncStressAccessResult {
  success: true;
  artifactsDir: string;
  checkedAt: string;
  remoteHead: string;
  target: {
    handle: string;
    domain: string;
    contentRepo: string;
  };
}

export interface CleanupDirectorySyncStressResult {
  success: boolean;
  artifactsDir: string;
  probesRemoved: number;
  probesRemaining: number;
  backupBranchesDeleted: string[];
  cleanupCommit?: string;
}

export async function runDeployedDirectorySyncStress(
  options: DeployedDirectorySyncStressOptions,
): Promise<DeployedDirectorySyncStressResult> {
  const now: () => Date = options.now ?? ((): Date => new Date());
  const startedAt = now().toISOString();
  const runId = createRunId(startedAt);
  const artifactsDir = resolve(
    options.artifactsDir ??
      join(options.rootDir, ".brains-ops", "stress", runId),
  );
  await mkdir(artifactsDir, { recursive: true });

  const { pilot, user, contentRepo } = await resolveStressUser(
    options.rootDir,
    options.handle,
  );
  assertDirectorySyncStressTarget({
    handle: user.handle,
    domain: user.domain,
    contentRepo,
    confirmation: options.confirmation,
  });
  const profile = directorySyncStressProfileSchema.parse(options.profile);
  const plan = options.plan
    ? directorySyncStressPlanSchema.parse(options.plan)
    : resolveDirectorySyncStressPlan(profile);
  if (plan.profile !== profile) {
    throw new Error(
      `Directory-sync stress plan profile ${plan.profile} does not match requested profile ${profile}`,
    );
  }
  if ((plan.maximumExternalAiCalls ?? 0) === 0) {
    assertHermeticDirectorySyncPosture(user);
  }

  const environment = requiredEnvironmentSchema.parse(
    options.env ?? process.env,
  );
  const driver = new SystemDirectorySyncStressDriver({
    runId,
    artifactsDir,
    user,
    contentRepo: `${pilot.githubOrg}/${contentRepo}`,
    rootDir: options.rootDir,
    environment,
    fetchImpl: options.fetchImpl ?? fetch,
    commandRunner: options.commandRunner ?? runStressCommand,
    probeFiles: options.probeFiles ?? stressProbeFiles,
    logger: options.logger ?? console.info,
    now,
    sleep: options.sleep ?? Bun.sleep,
  });

  let report: DirectorySyncStressReport;
  try {
    report = await runDirectorySyncStressPlan(plan, driver);
  } finally {
    await driver.dispose();
  }

  const result: DeployedDirectorySyncStressResult = {
    runId,
    artifactsDir,
    target: {
      handle: user.handle,
      domain: user.domain,
      contentRepo: `${pilot.githubOrg}/${contentRepo}`,
    },
    startedAt,
    completedAt: now().toISOString(),
    report,
  };
  await writeStressArtifacts(result);
  return result;
}

export async function verifyDirectorySyncStressAccess(
  options: VerifyDirectorySyncStressAccessOptions,
): Promise<VerifyDirectorySyncStressAccessResult> {
  const now: () => Date = options.now ?? ((): Date => new Date());
  const checkedAt = now().toISOString();
  const runId = createRunId(checkedAt);
  const artifactsDir = resolve(
    options.artifactsDir ??
      join(options.rootDir, ".brains-ops", "stress", `access-check-${runId}`),
  );
  await mkdir(artifactsDir, { recursive: true });

  const { pilot, user, contentRepo } = await resolveStressUser(
    options.rootDir,
    options.handle,
  );
  assertDirectorySyncStressTarget({
    handle: user.handle,
    domain: user.domain,
    contentRepo,
    confirmation: options.confirmation,
  });
  assertHermeticDirectorySyncPosture(user);

  const token = (options.env ?? process.env)["CONTENT_REPO_ADMIN_TOKEN"];
  if (!token) {
    throw new Error("Missing CONTENT_REPO_ADMIN_TOKEN");
  }

  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "brains-ops-directory-sync-access-check-"),
  );
  try {
    const checkout = await GitCheckout.clone(
      options.commandRunner ?? runStressCommand,
      `${pilot.githubOrg}/${contentRepo}`,
      join(temporaryRoot, "content"),
      token,
    );
    const remoteHead = await checkout.output(["rev-parse", "HEAD"]);
    await checkout.run([
      "push",
      "--dry-run",
      "origin",
      `HEAD:refs/heads/ops/directory-sync-stress-access-check-${runId}`,
    ]);

    const result: VerifyDirectorySyncStressAccessResult = {
      success: true,
      artifactsDir,
      checkedAt,
      remoteHead,
      target: {
        handle: user.handle,
        domain: user.domain,
        contentRepo: `${pilot.githubOrg}/${contentRepo}`,
      },
    };
    await writeFile(
      join(artifactsDir, "access-check.json"),
      `${JSON.stringify(result, null, 2)}\n`,
    );
    return result;
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
}

export async function cleanupDirectorySyncStress(
  options: CleanupDirectorySyncStressOptions,
): Promise<CleanupDirectorySyncStressResult> {
  const now: () => Date = options.now ?? ((): Date => new Date());
  const artifactsDir = resolve(
    options.artifactsDir ??
      join(
        options.rootDir,
        ".brains-ops",
        "stress",
        `cleanup-${createRunId(now().toISOString())}`,
      ),
  );
  await mkdir(artifactsDir, { recursive: true });

  const { pilot, user, contentRepo } = await resolveStressUser(
    options.rootDir,
    options.handle,
  );
  assertDirectorySyncStressTarget({
    handle: user.handle,
    domain: user.domain,
    contentRepo,
    confirmation: options.confirmation,
  });
  const token = (options.env ?? process.env)["CONTENT_REPO_ADMIN_TOKEN"];
  if (!token) {
    throw new Error("Missing CONTENT_REPO_ADMIN_TOKEN");
  }

  const runner = options.commandRunner ?? runStressCommand;
  const logger = options.logger ?? console.info;
  const temporaryRoot = await mkdtemp(
    join(tmpdir(), "brains-ops-directory-sync-cleanup-"),
  );
  const checkoutDir = join(temporaryRoot, "content");
  try {
    const checkout = await GitCheckout.clone(
      runner,
      `${pilot.githubOrg}/${contentRepo}`,
      checkoutDir,
      token,
    );
    const probesRemoved = await removeProbeFiles(checkout.dir);
    let cleanupCommit: string | undefined;
    if (probesRemoved > 0) {
      await checkout.commitAll(
        "test(directory-sync): clean residual stress probes",
      );
      await checkout.pushMainWithRebase();
      cleanupCommit = await checkout.output(["rev-parse", "HEAD"]);
      logger(`Removed ${probesRemoved} directory-sync stress probes`);
    }
    const probesRemaining = (await listProbeFiles(checkout.dir)).length;
    const backupBranchesDeleted =
      probesRemaining === 0 ? await checkout.pruneStressBackupBranches() : [];
    const result: CleanupDirectorySyncStressResult = {
      success: probesRemaining === 0,
      artifactsDir,
      probesRemoved,
      probesRemaining,
      backupBranchesDeleted,
      ...(cleanupCommit ? { cleanupCommit } : {}),
    };
    await writeFile(
      join(artifactsDir, "cleanup.json"),
      `${JSON.stringify(result, null, 2)}\n`,
    );
    return result;
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
}

function assertHermeticDirectorySyncPosture(user: ResolvedUser): void {
  if (user.embeddingEnabled !== false) {
    throw new Error(
      "Directory-sync stress requires embeddingEnabled: false for a hermetic smoke workload",
    );
  }
  if (user.topicExtractionEnabled !== false) {
    throw new Error(
      "Directory-sync stress requires topicExtractionEnabled: false for a hermetic smoke workload",
    );
  }
  if (user.skillDerivationEnabled !== false) {
    throw new Error(
      "Directory-sync stress requires skillDerivationEnabled: false for a hermetic smoke workload",
    );
  }
  if (user.swotDerivationEnabled !== false) {
    throw new Error(
      "Directory-sync stress requires swotDerivationEnabled: false for a hermetic smoke workload",
    );
  }
}

async function resolveStressUser(
  rootDir: string,
  handle: string,
): Promise<{ pilot: PilotConfig; user: ResolvedUser; contentRepo: string }> {
  const registry = await loadPilotRegistry(rootDir);
  const user = registry.users.find((candidate) => candidate.handle === handle);
  if (!user) {
    throw new Error(`Unknown pilot user: ${handle}`);
  }
  if (user.contentRepo === undefined)
    throw new Error(
      `Directory-sync stress needs a content repository; ${handle} has none`,
    );
  return { pilot: registry.pilot, user, contentRepo: user.contentRepo };
}

function createRunId(timestamp: string): string {
  return timestamp.replace(/[-:.TZ]/g, "").slice(0, 14);
}

async function writeStressArtifacts(
  result: DeployedDirectorySyncStressResult,
): Promise<void> {
  await writeFile(
    join(result.artifactsDir, "report.json"),
    `${JSON.stringify(result, null, 2)}\n`,
  );
  await writeFile(
    join(result.artifactsDir, "report.md"),
    renderStressMarkdown(result),
  );
}

function renderStressMarkdown(
  result: DeployedDirectorySyncStressResult,
): string {
  const runtime = result.report.metrics.runtime;
  const health = result.report.metrics.health;
  const cpu = runtime.map((sample) => sample.cpuPercent).sort((a, b) => a - b);
  const memory = runtime.map((sample) => sample.memoryPercent);
  const failures = health.filter((sample) => !sample.ok);
  const lines = [
    "# Directory-sync stress report",
    "",
    `- Run: \`${result.runId}\``,
    `- Target: \`${result.target.handle}\` (${result.target.domain})`,
    `- Profile: \`${result.report.profile}\``,
    `- Version: \`${result.report.baseline.version}\``,
    `- Result: **${result.report.success ? "PASS" : "FAIL"}**`,
    `- Started: ${result.startedAt}`,
    `- Completed: ${result.completedAt}`,
    "",
    "## Phases",
    "",
    "| Phase | Operation | Count | Result | Pull latency | Persistence latency |",
    "| --- | --- | ---: | --- | ---: | ---: |",
    ...result.report.phases.map(
      (phase) =>
        `| ${phase.id} | ${phase.operation} | ${phase.count} | ${phase.success ? "pass" : `fail: ${phase.error ?? "unknown"}`} | ${formatDuration(phase.commitLatencyMs)} | ${formatDuration(phase.persistenceLatencyMs)} |`,
    ),
    "",
    "## Runtime",
    "",
    `- Samples: ${runtime.length}`,
    `- CPU p50/p95/p99/max: ${formatPercent(percentile(cpu, 0.5))} / ${formatPercent(percentile(cpu, 0.95))} / ${formatPercent(percentile(cpu, 0.99))} / ${formatPercent(cpu.at(-1))}`,
    `- Memory max: ${formatPercent(memory.length ? Math.max(...memory) : undefined)}`,
    `- PIDs max: ${runtime.length ? Math.max(...runtime.map((sample) => sample.pids)) : "n/a"}`,
    `- Container status/restarts/OOM: ${result.report.metrics.container ? `${result.report.metrics.container.status} / ${result.report.metrics.container.restartCount} / ${result.report.metrics.container.oomKilled}` : "unknown"}`,
    `- External AI calls: ${result.report.metrics.externalAiCalls ?? 0}`,
    `- Health samples: ${health.length}`,
    `- Health failures: ${failures.length}`,
    "",
    "## Cleanup",
    "",
    `- Result: ${result.report.cleanup.success ? "pass" : "fail"}`,
    `- Remaining probes: ${result.report.cleanup.probesRemaining}`,
    `- Final entities: ${result.report.cleanup.finalEntities ?? "unknown"}`,
    `- Final notes: ${result.report.cleanup.finalNotes ?? "unknown"}`,
    `- Content tree restored: ${result.report.cleanup.contentTreeRestored ?? "unknown"}`,
    "",
  ];
  if (result.report.failure) {
    lines.push("## Failure", "", result.report.failure, "");
  }
  return `${lines.join("\n")}\n`;
}

function percentile(
  values: readonly number[],
  ratio: number,
): number | undefined {
  if (values.length === 0) return undefined;
  const index = Math.max(0, Math.ceil(values.length * ratio) - 1);
  return values[index];
}

function formatPercent(value: number | undefined): string {
  return value === undefined ? "n/a" : `${value.toFixed(2)}%`;
}

function formatDuration(value: number | undefined): string {
  return value === undefined ? "n/a" : `${(value / 1_000).toFixed(1)}s`;
}
