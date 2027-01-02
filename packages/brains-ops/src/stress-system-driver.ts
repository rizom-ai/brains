import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { prepareDeployHost } from "@brains/deploy-support";
import type { FetchLike } from "@brains/utils/fetch-like";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";

import type {
  resolveDirectorySyncStressPlan,
  DirectorySyncStressDriver,
  DirectorySyncStressPhase,
  StressBaseline,
  StressCleanupResult,
  StressContainerState,
  StressMetrics,
  StressPhaseResult,
  StressRuntimeSample,
} from "./directory-sync-stress";
import type { ResolvedUser } from "./load-registry";
import {
  commandError,
  type StressCommandOptions,
  type StressCommandResult,
  type StressCommandRunner,
} from "./stress-command";
import { GitCheckout } from "./stress-git-checkout";
import {
  noteCount,
  StressHealthMonitor,
  stressEntityCountsSchema,
  type StressEntityCounts,
} from "./stress-health-monitor";
import type { StressProbeFiles } from "./stress-probes";

export const requiredEnvironmentSchema: z.ZodObject<{
  HCLOUD_TOKEN: z.ZodString;
  HCLOUD_PROJECT: z.ZodString;
  KAMAL_SSH_PRIVATE_KEY: z.ZodString;
  CONTENT_REPO_ADMIN_TOKEN: z.ZodString;
}> = z.object({
  HCLOUD_TOKEN: z.string().min(1),
  HCLOUD_PROJECT: z.string().min(1),
  KAMAL_SSH_PRIVATE_KEY: z.string().min(1),
  CONTENT_REPO_ADMIN_TOKEN: z.string().min(1),
});

const stressQueueHealthPayloadSchema = z.object({
  status: z.literal("ready"),
  operationalStatus: z.literal("operational"),
  resources: z.object({
    queue: z.object({
      totals: z.object({
        pending: z.number().int().nonnegative(),
        processing: z.number().int().nonnegative(),
      }),
      byType: z.array(
        z.object({
          type: z.string(),
          status: z.string(),
          count: z.number().int().nonnegative(),
        }),
      ),
    }),
  }),
});

/**
 * Counts entities by type in the runtime's database the way the runtime's
 * operator view does: every row, no visibility filter. The database lives in
 * the container's data directory (XDG_DATA_HOME, else ./data under /app). The
 * remote shell receives it single-quoted, so it must contain no single quote.
 */
const ENTITY_COUNT_PROGRAM = [
  'import { Database } from "bun:sqlite";',
  'const path = (process.env.XDG_DATA_HOME || "./data") + "/brain.db";',
  "const db = new Database(path, { readonly: true });",
  'const rows = db.query(`SELECT "entityType" AS "entityType", COUNT(*) AS "count" FROM entities GROUP BY "entityType"`).all();',
  "process.stdout.write(JSON.stringify(rows));",
].join(" ");

/**
 * Prints what `/health/operate` answers inside the runtime container, status
 * and body: only there does it carry the queue without a session. Runs
 * single-quoted like the count above.
 */
const QUEUE_HEALTH_PROGRAM = [
  'const response = await fetch("http://127.0.0.1:8080/health/operate", { signal: AbortSignal.timeout(20000) });',
  "if (!response.ok) process.exit(1);",
  "process.stdout.write(await response.text());",
].join(" ");

interface StressQueueSnapshot {
  pending: number;
  processing: number;
  completedImports: number;
}

interface InspectedContainerState extends StressContainerState {
  startedAt: string;
}

interface SystemDriverOptions {
  runId: string;
  artifactsDir: string;
  user: ResolvedUser;
  /** `org/name` of the smoke content repository. */
  contentRepo: string;
  rootDir: string;
  environment: z.infer<typeof requiredEnvironmentSchema>;
  fetchImpl: FetchLike;
  commandRunner: StressCommandRunner;
  probeFiles: StressProbeFiles;
  logger: (message: string) => void;
  now: () => Date;
  sleep: (milliseconds: number) => Promise<void>;
}

export class SystemDirectorySyncStressDriver implements DirectorySyncStressDriver {
  readonly #options: SystemDriverOptions;
  readonly #monitor: StressHealthMonitor;
  #temporaryRoot: string | undefined;
  #checkout: GitCheckout | undefined;
  #configPath: string | undefined;
  #serverIp: string | undefined;
  #container: string | undefined;
  #backupBranch: string | undefined;
  #originalTree: string | undefined;
  #initialContainerState: InspectedContainerState | undefined;

  constructor(options: SystemDriverOptions) {
    this.#options = options;
    this.#monitor = new StressHealthMonitor({
      domain: options.user.domain,
      fetchImpl: options.fetchImpl,
      now: options.now,
      sleep: options.sleep,
      sampleRuntime: (): Promise<StressRuntimeSample | undefined> =>
        this.#sampleRuntime(),
      readEntityCounts: (): Promise<StressEntityCounts | undefined> =>
        this.#readEntityCounts(),
    });
  }

  async prepare(
    plan: ReturnType<typeof resolveDirectorySyncStressPlan>,
  ): Promise<StressBaseline> {
    this.#temporaryRoot = await mkdtemp(
      join(tmpdir(), "brains-ops-directory-sync-stress-"),
    );
    const checkoutDir = join(this.#temporaryRoot, "content");
    const sshKeyPath = join(this.#temporaryRoot, "id_ed25519");
    const target = await prepareDeployHost({
      rootDir: this.#options.rootDir,
      instanceName: `rover-${this.#options.user.handle}`,
      project: this.#options.environment.HCLOUD_PROJECT,
      token: this.#options.environment.HCLOUD_TOKEN,
      directory: this.#temporaryRoot,
      identityFile: sshKeyPath,
      fetchImpl: this.#options.fetchImpl,
    });
    this.#serverIp = target.serverIp;
    this.#configPath = target.configPath;
    await writeFile(
      sshKeyPath,
      normalizePrivateKey(this.#options.environment.KAMAL_SSH_PRIVATE_KEY),
      { mode: 0o600 },
    );
    await chmod(sshKeyPath, 0o600);

    const containerResult = await this.#ssh([
      "docker",
      "ps",
      "--filter",
      "label=service=rover",
      "--filter",
      "label=role=web",
      "--format",
      "{{.Names}}",
    ]);
    this.#container = containerResult.stdout.trim().split(/\r?\n/)[0];
    if (!this.#container || !/^[A-Za-z0-9_.-]+$/.test(this.#container)) {
      throw new Error("Unable to resolve a running smoke container");
    }

    const checkout = await GitCheckout.clone(
      this.#options.commandRunner,
      this.#options.contentRepo,
      checkoutDir,
      this.#options.environment.CONTENT_REPO_ADMIN_TOKEN,
    );
    this.#checkout = checkout;
    if ((await this.#options.probeFiles.list(checkout.dir)).length > 0) {
      throw new Error("Directory-sync stress probes already exist");
    }

    const originalHead = await checkout.output(["rev-parse", "HEAD"]);
    this.#originalTree = await checkout.output(["rev-parse", "HEAD^{tree}"]);
    this.#initialContainerState = await this.#readContainerState();

    const baseline = await this.#monitor.waitForHealthSnapshot(60_000);
    if (!baseline) {
      throw new Error("Smoke health was unavailable before stress testing");
    }

    this.#backupBranch = `ops/directory-sync-stress-backup-${this.#options.runId}`;
    await checkout.run([
      "push",
      "origin",
      `HEAD:refs/heads/${this.#backupBranch}`,
    ]);
    await this.#monitor.discoverEndpoints();
    await writeFile(
      join(this.#options.artifactsDir, "state.json"),
      `${JSON.stringify(
        {
          runId: this.#options.runId,
          profile: plan.profile,
          originalHead,
          originalTree: this.#originalTree,
          backupBranch: this.#backupBranch,
          baseline: {
            entities: baseline.entities,
            notes: noteCount(baseline),
            version: baseline.version,
          },
        },
        null,
        2,
      )}\n`,
    );

    this.#options.logger(
      `Prepared ${plan.profile} directory-sync stress run for ${this.#options.user.handle}`,
    );
    return {
      entities: baseline.entities,
      notes: noteCount(baseline),
      version: baseline.version,
    };
  }

  async startMonitoring(): Promise<void> {
    this.#assertPrepared();
    this.#monitor.start();
  }

  async executePhase(
    phase: DirectorySyncStressPhase,
    baseline: StressBaseline,
  ): Promise<StressPhaseResult> {
    this.#assertPrepared();
    const checkout = this.#checkout;
    if (!checkout) {
      throw new Error("Directory-sync stress checkout is not prepared");
    }
    await checkout.sync();
    const healthSampleOffset = this.#monitor.healthSamples.length;
    const started = this.#options.now().getTime();
    const queueBefore = await this.#readQueueSnapshot();
    if (queueBefore?.pending !== 0 || queueBefore.processing !== 0) {
      return failedPhase(
        phase,
        "health did not provide a drained queue before the phase",
      );
    }

    await this.#options.probeFiles.apply(checkout.dir, phase);
    await checkout.commitAll(`test(directory-sync): stress ${phase.id}`);
    await checkout.pushMainWithRebase();
    const pushedAt = this.#options.now().getTime();
    const commit = await checkout.output(["rev-parse", "HEAD"]);
    const commitLatencyMs = await this.#waitForRuntimeCommit(
      commit,
      15 * 60_000,
    );
    if (commitLatencyMs === undefined) {
      return failedPhase(phase, "runtime did not pull the phase commit");
    }

    let persistenceLatencyMs: number | undefined;
    if (phase.operation === "rename") {
      const expectedNotes = baseline.notes + phase.targetProbeCount;
      if (phase.settleMs > 0) {
        await this.#options.sleep(phase.settleMs);
      }
      const snapshot = await this.#monitor.waitForStableEntityBaseline(
        expectedNotes,
        undefined,
        20 * 60_000,
      );
      persistenceLatencyMs = this.#options.now().getTime() - pushedAt;
      if (!snapshot) {
        return failedPhase(
          phase,
          `health did not stabilize at ${expectedNotes} notes`,
          commitLatencyMs,
          persistenceLatencyMs,
        );
      }
    } else if (phase.operation === "add" || phase.operation === "delete") {
      const expectedNotes = baseline.notes + phase.targetProbeCount;
      const persistenceStarted = this.#options.now().getTime();
      const snapshot = await this.#monitor.waitForEntityBaseline(
        expectedNotes,
        undefined,
        20 * 60_000,
      );
      persistenceLatencyMs = this.#options.now().getTime() - persistenceStarted;
      if (!snapshot) {
        return failedPhase(
          phase,
          `health did not reach ${expectedNotes} notes`,
          commitLatencyMs,
          persistenceLatencyMs,
        );
      }
    }

    if (phase.operation !== "rename" && phase.settleMs > 0) {
      await this.#options.sleep(phase.settleMs);
    }

    const expectedImportJobs =
      phase.operation === "delete" ? 0 : Math.ceil(phase.count / 50);
    const queueDrained = await this.#waitForQueueDrain(
      queueBefore.completedImports + expectedImportJobs,
      20 * 60_000,
    );
    if (!queueDrained) {
      return failedPhase(
        phase,
        `health did not observe ${expectedImportJobs} completed import job(s) with a drained queue`,
        commitLatencyMs,
        persistenceLatencyMs,
      );
    }

    const healthFailure = this.#monitor.healthSamples
      .slice(healthSampleOffset)
      .find((sample) => !sample.ok);
    if (healthFailure) {
      return failedPhase(
        phase,
        `${healthFailure.endpoint} unavailable (${healthFailure.status === 0 ? (healthFailure.error ?? "unknown") : healthFailure.status})`,
        commitLatencyMs,
        persistenceLatencyMs,
      );
    }

    this.#options.logger(
      `Completed ${phase.id} in ${this.#options.now().getTime() - started}ms`,
    );
    return {
      id: phase.id,
      operation: phase.operation,
      count: phase.count,
      success: true,
      commitLatencyMs,
      ...(persistenceLatencyMs === undefined ? {} : { persistenceLatencyMs }),
    };
  }

  async cleanup(baseline: StressBaseline): Promise<StressCleanupResult> {
    const checkout = this.#checkout;
    if (!checkout) {
      return {
        success: false,
        probesRemaining: 0,
        error: "stress checkout was not prepared",
      };
    }

    try {
      await checkout.sync(true);
      const removed = await this.#options.probeFiles.remove(checkout.dir);
      if (removed > 0) {
        await checkout.commitAll("test(directory-sync): remove stress probes");
        await checkout.pushMainWithRebase();
      }

      const probesRemaining = (
        await this.#options.probeFiles.list(checkout.dir)
      ).length;
      this.#monitor.markGateEnd();
      const finalSnapshot = await this.#monitor.waitForEntityBaseline(
        baseline.notes,
        baseline.entities,
        20 * 60_000,
      );
      await checkout.sync(true);
      const finalTree = await checkout.output(["rev-parse", "HEAD^{tree}"]);
      const contentTreeRestored = finalTree === this.#originalTree;
      const success =
        probesRemaining === 0 &&
        finalSnapshot !== undefined &&
        contentTreeRestored;
      if (success && this.#backupBranch) {
        const deletion = await checkout.run(
          ["push", "origin", "--delete", this.#backupBranch],
          false,
        );
        if (deletion.exitCode !== 0) {
          this.#options.logger(
            `Warning: unable to delete backup branch ${this.#backupBranch}`,
          );
        }
      }

      return {
        success,
        probesRemaining,
        ...(finalSnapshot
          ? {
              finalEntities: finalSnapshot.entities,
              finalNotes: noteCount(finalSnapshot),
            }
          : {}),
        contentTreeRestored,
        ...(!success
          ? {
              error: !finalSnapshot
                ? "entity baseline was not restored before cleanup timeout"
                : !contentTreeRestored
                  ? "content tree differs from the pre-stress baseline"
                  : "stress probes remain after cleanup",
            }
          : {}),
      };
    } catch (error) {
      return {
        success: false,
        probesRemaining: (await this.#options.probeFiles.list(checkout.dir))
          .length,
        error: getErrorMessage(error),
      };
    }
  }

  async stopMonitoring(): Promise<StressMetrics> {
    await this.#monitor.stop();
    await writeFile(
      join(this.#options.artifactsDir, "health-samples.json"),
      `${JSON.stringify(this.#monitor.healthSamples, null, 2)}\n`,
    );
    let externalAiCalls = 0;
    if (this.#container && this.#monitor.startedAt) {
      const logs = await this.#ssh(
        ["docker", "logs", "--since", this.#monitor.startedAt, this.#container],
        false,
      );
      const runtimeLog = `${logs.stdout}${logs.stderr}`;
      externalAiCalls = runtimeLog.match(/\] ai:usage \{/g)?.length ?? 0;
      // The evidence is uploaded, and as public as its repository.
      this.#options.logger(
        `The brain's log stays on the server, as it can hold sign-in links and what people wrote. Read it there: docker logs --since ${this.#monitor.startedAt} ${this.#container}`,
      );
    }
    const container = await this.#readContainerState();
    const metrics: StressMetrics = {
      health: this.#monitor.gateHealthSamples(),
      runtime: [...this.#monitor.runtimeSamples],
      externalAiCalls,
      ...(container ? { container } : {}),
    };
    if (this.#monitor.error) {
      throw this.#monitor.error;
    }
    return metrics;
  }

  async dispose(): Promise<void> {
    await this.#monitor.stop();
    if (this.#temporaryRoot) {
      await rm(this.#temporaryRoot, { recursive: true, force: true });
    }
  }

  /**
   * Observed container state, or undefined when this run has no container.
   *
   * Every container acceptance check (OOM, restarts, stopped status) reads the
   * observation this returns, and skips itself when there is none. So "no
   * container to inspect" and "could not inspect the container" must not both
   * answer undefined: the second would let an OOM-killed run report success.
   * Only the first is undefined; a failed read raises.
   */
  async #readContainerState(): Promise<InspectedContainerState | undefined> {
    if (!this.#container) return undefined;
    const result = await this.#ssh(
      ["docker", "inspect", this.#container],
      false,
    );
    if (result.exitCode !== 0) {
      throw new Error(
        `docker inspect ${this.#container} exited with code ${result.exitCode}`,
      );
    }

    let inspections;
    try {
      inspections = z
        .array(
          z.object({
            RestartCount: z.number().int().nonnegative(),
            State: z.object({
              Status: z.string(),
              OOMKilled: z.boolean(),
              StartedAt: z.string().min(1),
            }),
          }),
        )
        .parse(JSON.parse(result.stdout));
    } catch (error) {
      throw new Error(
        `Could not read docker inspect output for ${this.#container}`,
        { cause: error },
      );
    }

    const inspection = inspections[0];
    if (!inspection) {
      throw new Error(`docker inspect reported no such container`);
    }

    const reportedRestarts = Math.max(
      0,
      inspection.RestartCount -
        (this.#initialContainerState?.restartCount ?? 0),
    );
    const manuallyRestarted =
      this.#initialContainerState !== undefined &&
      inspection.State.StartedAt !== this.#initialContainerState.startedAt;
    return {
      status: inspection.State.Status,
      restartCount: Math.max(reportedRestarts, manuallyRestarted ? 1 : 0),
      oomKilled:
        inspection.State.OOMKilled &&
        !(this.#initialContainerState?.oomKilled ?? false),
      startedAt: inspection.State.StartedAt,
    };
  }

  async #waitForRuntimeCommit(
    commit: string,
    timeoutMs: number,
  ): Promise<number | undefined> {
    const container = this.#container;
    if (!container) {
      throw new Error("Directory-sync stress container is not prepared");
    }
    const started = this.#options.now().getTime();
    while (this.#options.now().getTime() - started < timeoutMs) {
      const result = await this.#ssh(
        [
          "docker",
          "exec",
          container,
          "git",
          "-C",
          "/app/brain-data",
          "merge-base",
          "--is-ancestor",
          commit,
          "HEAD",
        ],
        false,
      );
      if (result.exitCode === 0) {
        return this.#options.now().getTime() - started;
      }
      await this.#options.sleep(5_000);
    }
    return undefined;
  }

  /**
   * A queue reading from inside the runtime container, or undefined when the
   * endpoint is momentarily unreachable.
   *
   * Callers poll this, so a request that fails or answers non-2xx is a normal
   * "not yet" and returns undefined. A body we cannot parse is different: the
   * endpoint answered and its shape is not what we expect, which would
   * otherwise present as a queue that never drains until the poll times out.
   */
  async #readQueueSnapshot(): Promise<StressQueueSnapshot | undefined> {
    const container = this.#container;
    if (!container) {
      throw new Error("Directory-sync stress container is not prepared");
    }
    const result = await this.#ssh(
      ["docker", "exec", container, "bun", "-e", `'${QUEUE_HEALTH_PROGRAM}'`],
      false,
    );
    if (result.exitCode !== 0) return undefined;

    const queue = this.#parseQueue(result.stdout);
    const completedImports = queue.byType
      .filter(
        (entry) =>
          entry.type === "directory-sync:directory-import" &&
          entry.status === "completed",
      )
      .reduce((total, entry) => total + entry.count, 0);
    return {
      pending: queue.totals.pending,
      processing: queue.totals.processing,
      completedImports,
    };
  }

  #parseQueue(
    body: string,
  ): z.output<typeof stressQueueHealthPayloadSchema>["resources"]["queue"] {
    try {
      return stressQueueHealthPayloadSchema.parse(JSON.parse(body)).resources
        .queue;
    } catch (error) {
      throw new Error(
        `Unexpected /health/operate payload from ${this.#options.user.domain}`,
        { cause: error },
      );
    }
  }

  async #waitForQueueDrain(
    minimumCompletedImports: number,
    timeoutMs: number,
  ): Promise<boolean> {
    const started = this.#options.now().getTime();
    let consecutiveMatches = 0;
    while (this.#options.now().getTime() - started < timeoutMs) {
      const queue = await this.#readQueueSnapshot();
      if (
        queue?.pending === 0 &&
        queue.processing === 0 &&
        queue.completedImports >= minimumCompletedImports
      ) {
        consecutiveMatches += 1;
        if (consecutiveMatches === 2) return true;
      } else {
        consecutiveMatches = 0;
      }
      await this.#options.sleep(5_000);
    }
    return false;
  }

  /**
   * Entity counts by type, read inside the runtime container from its own
   * database: the unauthenticated /health/operate carries no counts, and SSH
   * is the harness's authenticated way in. A failed command is a normal "not
   * yet" for the polling caller; output we cannot read raises.
   */
  async #readEntityCounts(): Promise<StressEntityCounts | undefined> {
    const container = this.#container;
    if (!container) {
      throw new Error("Directory-sync stress container is not prepared");
    }
    const result = await this.#ssh(
      ["docker", "exec", container, "bun", "-e", `'${ENTITY_COUNT_PROGRAM}'`],
      false,
    );
    if (result.exitCode !== 0) return undefined;
    try {
      return stressEntityCountsSchema.parse(JSON.parse(result.stdout));
    } catch (error) {
      throw new Error(`Could not read entity counts from ${container}`, {
        cause: error,
      });
    }
  }

  async #sampleRuntime(): Promise<StressRuntimeSample | undefined> {
    const container = this.#container;
    if (!container) {
      throw new Error("Directory-sync stress container is not prepared");
    }
    const result = await this.#ssh(
      [
        "timeout",
        "15",
        "docker",
        "stats",
        "--no-stream",
        "--format",
        "{{.CPUPerc}},{{.MemPerc}},{{.PIDs}}",
        container,
      ],
      false,
    );
    return parseStressRuntimeSample(
      result.stdout.trim(),
      this.#options.now().toISOString(),
    );
  }

  async #ssh(
    remoteArgs: readonly string[],
    required = true,
  ): Promise<StressCommandResult> {
    const serverIp = this.#serverIp;
    if (!this.#configPath || !serverIp) {
      throw new Error("Directory-sync stress SSH access is not prepared");
    }
    const result = await this.#run("ssh", [
      "-F",
      this.#configPath,
      `root@${serverIp}`,
      ...remoteArgs,
    ]);
    if (required && result.exitCode !== 0) {
      throw commandError("ssh", remoteArgs, result);
    }
    return result;
  }

  async #run(
    command: string,
    args: readonly string[],
    options?: StressCommandOptions,
  ): Promise<StressCommandResult> {
    return this.#options.commandRunner(command, args, options);
  }

  #assertPrepared(): void {
    if (
      !this.#checkout ||
      !this.#configPath ||
      !this.#serverIp ||
      !this.#container
    ) {
      throw new Error("Directory-sync stress driver is not prepared");
    }
  }
}

function failedPhase(
  phase: DirectorySyncStressPhase,
  error: string,
  commitLatencyMs?: number,
  persistenceLatencyMs?: number,
): StressPhaseResult {
  return {
    id: phase.id,
    operation: phase.operation,
    count: phase.count,
    success: false,
    ...(commitLatencyMs === undefined ? {} : { commitLatencyMs }),
    ...(persistenceLatencyMs === undefined ? {} : { persistenceLatencyMs }),
    error,
  };
}

export function parseStressRuntimeSample(
  output: string,
  timestamp: string,
): StressRuntimeSample | undefined {
  const [cpuText, memoryText, pidsText] = output.split(",");
  if (!cpuText || !memoryText || !pidsText) return undefined;
  const cpuPercent = Number.parseFloat(cpuText.replace("%", ""));
  const memoryPercent = Number.parseFloat(memoryText.replace("%", ""));
  const pids = Number.parseInt(pidsText, 10);
  if (
    !Number.isFinite(cpuPercent) ||
    !Number.isFinite(memoryPercent) ||
    !Number.isFinite(pids)
  ) {
    return undefined;
  }
  return { timestamp, cpuPercent, memoryPercent, pids };
}

function normalizePrivateKey(value: string): string {
  return `${value.replace(/\r\n/g, "\n").replace(/\\n/g, "\n").trimEnd()}\n`;
}
