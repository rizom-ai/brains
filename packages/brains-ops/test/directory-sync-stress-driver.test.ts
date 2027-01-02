import { caughtError, createTempDir } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { Database } from "bun:sqlite";
import { describe, expect, it } from "bun:test";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { resolveDirectorySyncStressPlan } from "../src/directory-sync-stress";
import {
  cleanupDirectorySyncStress,
  runDeployedDirectorySyncStress,
  verifyDirectorySyncStressAccess,
  type DeployedDirectorySyncStressResult,
  type StressCommandOptions,
  type StressCommandResult,
  type StressCommandRunner,
} from "../src/directory-sync-stress-system";
import {
  listProbeFiles,
  stressProbeFiles,
  type StressProbeFiles,
} from "../src/stress-probes";

interface CommandCall {
  command: string;
  args: string[];
  cwd?: string;
  contentGitTokenConfigured?: boolean;
}

interface ScriptedSystemOptions {
  warmupFailures?: number;
  renameNoteCounts?: number[];
  rejectRuntimeMonitor?: boolean;
  runtimeLog?: string;
  containerStartedAt?: string[];
  queueNeverAdvances?: boolean;
  /** Make `docker inspect` answer with something we cannot read. */
  unreadableContainerInspect?: boolean;
  /** Make the in-container /health/operate answer a body of the wrong shape. */
  malformedQueuePayload?: boolean;
  /** Make the in-container entity count print something we cannot read. */
  unreadableEntityCounts?: boolean;
}

const environment = {
  HCLOUD_TOKEN: "test-hcloud-token",
  HCLOUD_PROJECT: "test",
  KAMAL_SSH_PRIVATE_KEY: "test-private-key",
  CONTENT_REPO_ADMIN_TOKEN: "test-content-token",
};

async function createSmokePilotRepo(): Promise<string> {
  const root = await createTempDir("brains-ops-stress-driver-");
  const files = {
    "deploy/hosts/rover-smoke.json": JSON.stringify({
      instance: "rover-smoke",
      project: "test",
      serverId: 1,
      method: "verified",
      approvedBy: "fixture",
      state: "active",
      key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcH",
    }),
    "pilot.yaml": `brainVersion: 0.2.0-alpha.253
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: age1testpublickey
`,
    "users/smoke.yaml": `handle: smoke
embeddingEnabled: false
topicExtractionEnabled: false
skillDerivationEnabled: false
swotDerivationEnabled: false
discord:
  enabled: false
`,
    "cohorts/smoke.yaml": `members:
  - smoke
`,
  } satisfies Record<string, string>;

  for (const [relativePath, content] of Object.entries(files)) {
    const path = join(root, relativePath);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
  }
  return root;
}

class ScriptedStressSystem {
  readonly calls: CommandCall[] = [];
  readonly options: ScriptedSystemOptions;
  checkoutDir: string | undefined;
  healthPayloadCalls = 0;
  entityCountReads = 0;
  renamePayloadReads = 0;
  private clockMs = Date.parse("2026-08-06T06:00:00.000Z");
  private revParseHeadCalls = 0;
  private containerInspectCalls = 0;
  private remainingWarmupFailures: number;
  private renameNoteCounts: number[];
  private completedImports = 0;

  constructor(options: ScriptedSystemOptions = {}) {
    this.options = options;
    this.remainingWarmupFailures = options.warmupFailures ?? 0;
    this.renameNoteCounts = [...(options.renameNoteCounts ?? [])];
  }

  now = (): Date => new Date(this.clockMs);

  // Virtual-time scheduler. The driver runs concurrent loops (settle polling,
  // health monitor, runtime monitor) that share this clock; advancing it at
  // sleep() call time would let event-loop scheduling decide which loop gets
  // the settle window's virtual time. Instead sleepers park with a wake time
  // and a single advancer wakes them in wake-time order, pausing while any
  // scripted fetch or command, or any work on the probe files, is in flight so
  // I/O takes zero virtual time. Otherwise a slow disk would let the monitors
  // sample on and on while the run writes its probes.
  private sleepers: Array<{
    wakeAt: number;
    seq: number;
    resolve: () => void;
  }> = [];
  private sleeperSeq = 0;
  private advancing = false;
  private inflight = 0;
  private idle: (() => void) | undefined;

  sleep = (milliseconds: number): Promise<void> => {
    return new Promise<void>((resolve) => {
      this.sleepers.push({
        wakeAt: this.clockMs + milliseconds,
        seq: this.sleeperSeq++,
        resolve,
      });
      void this.advanceClock();
    });
  };

  private async advanceClock(): Promise<void> {
    if (this.advancing) return;
    this.advancing = true;
    try {
      while (this.sleepers.length > 0) {
        // Let every runnable continuation execute and park before time moves.
        await new Promise((resolve) => setImmediate(resolve));
        if (this.inflight > 0) {
          await new Promise<void>((resolve) => {
            this.idle = resolve;
          });
          continue;
        }
        const next = this.sleepers.reduce((a, b) =>
          b.wakeAt < a.wakeAt || (b.wakeAt === a.wakeAt && b.seq < a.seq)
            ? b
            : a,
        );
        this.sleepers.splice(this.sleepers.indexOf(next), 1);
        this.clockMs = Math.max(this.clockMs, next.wakeAt);
        next.resolve();
      }
    } finally {
      this.advancing = false;
    }
  }

  fetchImpl = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    return this.outsideTime(() => this.fetchScripted(input, init));
  };

  readonly probeFiles: StressProbeFiles = {
    apply: (...args) => this.outsideTime(() => stressProbeFiles.apply(...args)),
    list: (...args) => this.outsideTime(() => stressProbeFiles.list(...args)),
    remove: (...args) =>
      this.outsideTime(() => stressProbeFiles.remove(...args)),
  };

  private async outsideTime<T>(work: () => Promise<T>): Promise<T> {
    this.inflight += 1;
    try {
      return await work();
    } finally {
      this.inflight -= 1;
      if (this.inflight === 0) this.idle?.();
    }
  }

  private fetchScripted = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
    if (url.hostname === "api.hetzner.cloud") {
      return Response.json({
        servers: [
          {
            id: 1,
            labels: { brain: "rover-smoke" },
            status: "running",
            public_net: { ipv4: { ip: "203.0.113.10" } },
          },
        ],
      });
    }
    if (
      url.pathname !== "/health/live" &&
      url.pathname !== "/health/ready" &&
      url.pathname !== "/health/operate"
    ) {
      return new Response("not found", { status: 404 });
    }

    const isPayloadPoll = init?.method !== "GET";
    if (isPayloadPoll) {
      this.healthPayloadCalls += 1;
      if (this.remainingWarmupFailures > 0) {
        this.remainingWarmupFailures -= 1;
        return new Response("unavailable", { status: 503 });
      }
    }

    // What a caller without a session gets: no queue and no entity counts.
    return Response.json({
      status: "ready",
      operationalStatus: "operational",
      checks: [],
      app: { version: "0.2.0-alpha.253", daemons: [] },
    });
  };

  /** What /health/operate answers inside the container. */
  private queueHealth(): unknown {
    if (this.options.malformedQueuePayload)
      return { status: "ready", resources: { queue: {} } };
    return {
      status: "ready",
      operationalStatus: "operational",
      resources: {
        queue: {
          totals: { pending: 0, processing: 0 },
          byType: [
            {
              type: "directory-sync:directory-import",
              status: "completed",
              count: this.completedImports,
            },
          ],
        },
      },
    };
  }

  /** What the runtime's database holds: 7 notes and 34 others, plus probes. */
  private async entityCounts(): Promise<
    Array<{ entityType: string; count: number }>
  > {
    const probes = this.checkoutDir
      ? await listProbeFiles(this.checkoutDir)
      : [];
    let probeNotes = probes.length;
    if (
      probes.some((file) => file.includes("stress-renamed-")) &&
      this.options.renameNoteCounts !== undefined
    ) {
      this.renamePayloadReads += 1;
      probeNotes =
        this.renameNoteCounts.shift() ??
        this.options.renameNoteCounts.at(-1) ??
        probes.length;
    }
    return [
      { entityType: "note", count: 7 + probeNotes },
      { entityType: "topic", count: 34 },
    ];
  }

  commandRunner: StressCommandRunner = async (
    command: string,
    args: readonly string[],
    commandOptions?: StressCommandOptions,
  ): Promise<StressCommandResult> => {
    return this.outsideTime(() =>
      this.runScriptedCommand(command, args, commandOptions),
    );
  };

  private runScriptedCommand = async (
    command: string,
    args: readonly string[],
    commandOptions?: StressCommandOptions,
  ): Promise<StressCommandResult> => {
    const call = {
      command,
      args: [...args],
      ...(commandOptions?.cwd ? { cwd: commandOptions.cwd } : {}),
      ...(command === "git"
        ? {
            contentGitTokenConfigured:
              commandOptions?.env?.["GH_TOKEN"] ===
                environment.CONTENT_REPO_ADMIN_TOKEN &&
              commandOptions.env["GITHUB_TOKEN"] ===
                environment.CONTENT_REPO_ADMIN_TOKEN,
          }
        : {}),
    };
    this.calls.push(call);

    if (command === "git" && args.includes("clone")) {
      const checkoutDir = args.at(-1);
      if (!checkoutDir) throw new Error("Missing scripted checkout path");
      this.checkoutDir = checkoutDir;
      await mkdir(checkoutDir, { recursive: true });
      await writeFile(join(checkoutDir, "keep.md"), "baseline\n");
      return ok();
    }
    if (command === "git") {
      if (
        args[0] === "push" &&
        args[1] === "origin" &&
        args[2] === "main" &&
        !this.options.queueNeverAdvances
      ) {
        this.completedImports += 100;
      }
      if (args[0] === "rev-parse" && args[1] === "HEAD^{tree}") {
        return ok("baseline-tree\n");
      }
      if (args[0] === "rev-parse" && args[1] === "HEAD") {
        const value =
          this.revParseHeadCalls === 0
            ? "baseline-head"
            : `phase-commit-${this.revParseHeadCalls}`;
        this.revParseHeadCalls += 1;
        return ok(`${value}\n`);
      }
      return ok();
    }
    if (command === "ssh") {
      expect(args[0]).toBe("-F");
      const hostIndex = args.findIndex((arg) => arg.startsWith("root@"));
      const remote = args.slice(hostIndex + 1);
      if (remote[0] === "docker" && remote[1] === "ps") {
        return ok("rover-web-smoke\n");
      }
      if (remote[0] === "docker" && remote[1] === "inspect") {
        if (this.options.unreadableContainerInspect) {
          return ok("not json at all");
        }
        const startedAt =
          this.options.containerStartedAt?.[
            Math.min(
              this.containerInspectCalls,
              this.options.containerStartedAt.length - 1,
            )
          ] ?? "2026-08-06T05:59:00.000Z";
        this.containerInspectCalls += 1;
        return ok(
          `${JSON.stringify([
            {
              RestartCount: 0,
              State: {
                Status: "running",
                OOMKilled: false,
                StartedAt: startedAt,
              },
            },
          ])}\n`,
        );
      }
      if (remote.includes("stats")) {
        if (this.options.rejectRuntimeMonitor) {
          throw new Error("ssh spawn failed");
        }
        return ok("4.25%,12.50%,17\n");
      }
      if (remote[0] === "docker" && remote[1] === "logs") {
        return ok(this.options.runtimeLog ?? "runtime evidence\n");
      }
      if (
        remote[0] === "docker" &&
        remote[1] === "exec" &&
        remote[3] === "bun" &&
        remote[4] === "-e"
      ) {
        if (remote[5]?.includes("/health/operate"))
          return ok(JSON.stringify(this.queueHealth()));
        this.entityCountReads += 1;
        if (this.options.unreadableEntityCounts) {
          return ok("not json at all");
        }
        return ok(`${JSON.stringify(await this.entityCounts())}\n`);
      }
      if (remote[0] === "docker" && remote[1] === "exec") {
        return ok();
      }
      return ok();
    }
    throw new Error(`Unexpected command: ${command} ${args.join(" ")}`);
  };
}

function ok(stdout = ""): StressCommandResult {
  return { exitCode: 0, stdout, stderr: "" };
}

async function runScriptedProfile(
  profile: "regression" | "load",
  system: ScriptedStressSystem,
  logger: (line: string) => void = () => {},
): Promise<{
  rootDir: string;
  artifactsDir: string;
  result: DeployedDirectorySyncStressResult;
}> {
  const rootDir = await createSmokePilotRepo();
  const artifactsDir = join(rootDir, "artifacts");
  const result = await runDeployedDirectorySyncStress({
    rootDir,
    handle: "smoke",
    profile,
    confirmation: "stress:smoke",
    artifactsDir,
    env: environment,
    fetchImpl: system.fetchImpl,
    commandRunner: system.commandRunner,
    probeFiles: system.probeFiles,
    now: system.now,
    sleep: system.sleep,
    logger,
  });
  return { rootDir, artifactsDir, result };
}

function relevantGitAndSshCalls(calls: CommandCall[]): string[] {
  return calls.flatMap((call) => {
    if (call.command === "git") {
      return [`git ${call.args.join(" ")}`];
    }
    if (call.command !== "ssh") return [];
    const hostIndex = call.args.findIndex((arg) => arg.startsWith("root@"));
    const remote = call.args.slice(hostIndex + 1);
    if (remote.includes("stats")) return [];
    return [`ssh ${remote.join(" ")}`];
  });
}

describe("deployed directory-sync stress driver", () => {
  it("verifies the exact content credential path without writing a remote ref", async () => {
    const system = new ScriptedStressSystem();
    const rootDir = await createSmokePilotRepo();
    const artifactsDir = join(rootDir, "access-artifacts");

    const result = await verifyDirectorySyncStressAccess({
      rootDir,
      handle: "smoke",
      confirmation: "stress:smoke",
      artifactsDir,
      env: environment,
      commandRunner: system.commandRunner,
      now: system.now,
    });

    expect(result).toMatchObject({
      success: true,
      artifactsDir,
      target: {
        handle: "smoke",
        domain: "smoke.rizom.ai",
        contentRepo: "rizom-ai/rover-smoke-content",
      },
      remoteHead: "baseline-head",
    });
    expect(
      JSON.parse(
        await readFile(join(artifactsDir, "access-check.json"), "utf8"),
      ),
    ).toMatchObject({ success: true, remoteHead: "baseline-head" });

    const clone = system.calls.find(
      (call) => call.command === "git" && call.args.includes("clone"),
    );
    expect(clone?.contentGitTokenConfigured).toBe(true);
    const pushes = system.calls.filter(
      (call) => call.command === "git" && call.args[0] === "push",
    );
    expect(pushes).toHaveLength(1);
    expect(pushes[0]?.args).toEqual([
      "push",
      "--dry-run",
      "origin",
      "HEAD:refs/heads/ops/directory-sync-stress-access-check-20260806060000",
    ]);
  });

  it("runs the real prepare, monitor, phase, cleanup, and evidence lifecycle", async () => {
    const system = new ScriptedStressSystem();
    const { artifactsDir, result } = await runScriptedProfile(
      "regression",
      system,
    );

    expect(result.report.success).toBe(true);
    expect(result.report.phases.map((phase) => phase.id)).toEqual([
      "add20",
      "update20",
      "delete20",
    ]);
    expect(result.report.cleanup).toMatchObject({
      success: true,
      probesRemaining: 0,
      contentTreeRestored: true,
    });
    expect(result.report.metrics.runtime.length).toBeGreaterThan(0);
    expect(await readFile(join(artifactsDir, "report.json"), "utf8")).toContain(
      '"success": true',
    );

    expect(system.calls.some((call) => call.command === "gh")).toBe(false);
    const clone = system.calls.find(
      (call) => call.command === "git" && call.args.includes("clone"),
    );
    expect(clone?.args).toContain(
      "https://github.com/rizom-ai/rover-smoke-content.git",
    );
    expect(clone?.args.join(" ")).not.toContain("test-content-token");
    expect(clone?.contentGitTokenConfigured).toBe(true);

    const commands = relevantGitAndSshCalls(system.calls);
    expect(commands).toContain(
      "git push origin HEAD:refs/heads/ops/directory-sync-stress-backup-20260806060000",
    );
    expect(
      commands.filter((command) => command === "git push origin main"),
    ).toHaveLength(3);
    expect(
      commands.filter((command) =>
        command.startsWith(
          "ssh docker exec rover-web-smoke git -C /app/brain-data merge-base --is-ancestor phase-commit-",
        ),
      ),
    ).toHaveLength(3);
    const backupDeletionIndex = commands.indexOf(
      "git push origin --delete ops/directory-sync-stress-backup-20260806060000",
    );
    const runtimeLogsIndex = commands.indexOf(
      "ssh docker logs --since 2026-08-06T06:00:00.000Z rover-web-smoke",
    );
    expect(backupDeletionIndex).toBeGreaterThan(-1);
    expect(runtimeLogsIndex).toBeGreaterThan(backupDeletionIndex);
  });

  it("requires durable import completion and queue drain for each phase", async () => {
    const system = new ScriptedStressSystem({ queueNeverAdvances: true });
    const { result } = await runScriptedProfile("regression", system);

    expect(result.report.success).toBe(false);
    expect(result.report.failure).toContain(
      "add20: health did not observe 1 completed import job(s) with a drained queue",
    );
    expect(result.report.phases.map((phase) => phase.id)).toEqual(["add20"]);
  });

  it("detects a watchdog restart even when Docker RestartCount stays zero", async () => {
    const system = new ScriptedStressSystem({
      containerStartedAt: [
        "2026-08-06T05:59:00.000Z",
        "2026-08-06T06:05:00.000Z",
      ],
    });
    const { result } = await runScriptedProfile("regression", system);

    expect(result.report.success).toBe(false);
    expect(result.report.failure).toBe("container: restarted 1 time(s)");
    expect(result.report.metrics.container?.restartCount).toBe(1);
  });

  it("fails the run when the queue payload is not the shape we expect", async () => {
    // A body we cannot parse means the endpoint answered with something else,
    // not that the queue is busy. Treating it as "not drained yet" would burn
    // the whole poll window and then blame the queue.
    const system = new ScriptedStressSystem({ malformedQueuePayload: true });

    const outcome = await runScriptedProfile("regression", system).then(
      ({ result }) =>
        `reported success=${result.report.success} failure=${result.report.failure}`,
      (error: unknown) => caughtError(error).message,
    );

    expect(outcome).toContain("Unexpected /health/operate payload");
  });

  it("reads entity counts from the runtime database over SSH", async () => {
    // /health/operate answers without a session and carries no counts, so
    // baselines come from the runtime container the harness reaches by SSH.
    const system = new ScriptedStressSystem();
    const { artifactsDir, result } = await runScriptedProfile(
      "regression",
      system,
    );

    expect(result.report.success).toBe(true);
    expect(result.report.baseline).toEqual({
      entities: 41,
      notes: 7,
      version: "0.2.0-alpha.253",
    });
    expect(result.report.cleanup).toMatchObject({
      finalEntities: 41,
      finalNotes: 7,
    });
    expect(system.entityCountReads).toBeGreaterThan(0);
    const countReads = relevantGitAndSshCalls(system.calls).filter(
      (command) =>
        command.startsWith("ssh docker exec rover-web-smoke bun -e '") &&
        command.includes("bun:sqlite") &&
        command.includes("brain.db") &&
        command.endsWith("'"),
    );
    expect(countReads).toHaveLength(system.entityCountReads);

    // The program the remote shell receives runs against a real database.
    const quoted = countReads[0] ?? "";
    const program = quoted.slice(quoted.indexOf("'") + 1, -1);
    expect(program).not.toContain("'");
    const dataDir = await createTempDir("brains-ops-entity-counts-");
    const database = new Database(join(dataDir, "brain.db"));
    database.run('CREATE TABLE entities (id TEXT, "entityType" TEXT)');
    database.run("INSERT INTO entities VALUES ('a', 'note'), ('b', 'note')");
    database.run("INSERT INTO entities VALUES ('c', 'topic')");
    database.close();
    const child = Bun.spawn(["bun", "-e", program], {
      env: { ...process.env, XDG_DATA_HOME: dataDir },
      stdout: "pipe",
    });
    expect(await child.exited).toBe(0);
    expect(JSON.parse(await new Response(child.stdout).text())).toEqual([
      { entityType: "note", count: 2 },
      { entityType: "topic", count: 1 },
    ]);

    expect(
      JSON.parse(await readFile(join(artifactsDir, "state.json"), "utf8")),
    ).toMatchObject({
      baseline: { entities: 41, notes: 7, version: "0.2.0-alpha.253" },
    });
  });

  it("fails the run when the entity counts cannot be read", async () => {
    // An answer we cannot parse is not "no reading yet": polling on would
    // burn the whole baseline window and then blame health.
    const system = new ScriptedStressSystem({ unreadableEntityCounts: true });

    const outcome = await runScriptedProfile("regression", system).then(
      ({ result }) => `reported success=${result.report.success}`,
      (error: unknown) => caughtError(error).message,
    );

    expect(outcome).toContain("Could not read entity counts");
  });

  it("fails the run when the container state cannot be read", async () => {
    // Every container acceptance check — OOM, restarts, stopped status — reads
    // metrics.container. If an unreadable inspect silently yields no
    // observation, all three are skipped and a run that was OOM-killed passes.
    const system = new ScriptedStressSystem({
      unreadableContainerInspect: true,
    });

    const outcome = await runScriptedProfile("regression", system).then(
      ({ result }) => `reported success=${result.report.success}`,
      (error: unknown) => caughtError(error).message,
    );

    expect(outcome).toContain("Could not read docker inspect output");
  });

  it("leaves the brain's log on the server, and says where", async () => {
    const said: string[] = [];
    const system = new ScriptedStressSystem({
      runtimeLog:
        "[2026-08-06T06:01:00.000Z] [auth] Sign in: https://smoke.rizom.ai/setup?token=private-link\n",
    });
    // The workflow uploads this folder, and anybody can download it.
    const { artifactsDir, result } = await runScriptedProfile(
      "regression",
      system,
      (line) => said.push(line),
    );

    expect(result.report.success).toBe(true);
    const evidence = (await readdir(artifactsDir)).sort();
    expect(evidence).toEqual([
      "health-samples.json",
      "report.json",
      "report.md",
      "state.json",
    ]);
    for (const name of evidence)
      expect(await readFile(join(artifactsDir, name), "utf8")).not.toContain(
        "private-link",
      );
    expect(said.join("\n")).toContain(
      "docker logs --since 2026-08-06T06:00:00.000Z rover-web-smoke",
    );
    expect(said.join("\n")).not.toContain("private-link");
  });

  it("fails the hermetic gate when runtime logs contain external AI usage", async () => {
    const system = new ScriptedStressSystem({
      runtimeLog:
        "[2026-08-06T06:01:00.000Z] [EmbeddingJobHandler] ai:usage {\n",
    });
    const { result } = await runScriptedProfile("regression", system);

    expect(result.report.success).toBe(false);
    expect(result.report.failure).toBe("external AI: observed 1 call(s)");
    expect(result.report.metrics.externalAiCalls).toBe(1);
  });

  it("refuses a deployed stress run without the hermetic smoke posture", async () => {
    const system = new ScriptedStressSystem();
    const rootDir = await createSmokePilotRepo();
    await writeFile(
      join(rootDir, "users", "smoke.yaml"),
      "handle: smoke\ndiscord:\n  enabled: false\n",
    );

    await expect(
      runDeployedDirectorySyncStress({
        rootDir,
        handle: "smoke",
        profile: "regression",
        confirmation: "stress:smoke",
        env: environment,
        fetchImpl: system.fetchImpl,
        commandRunner: system.commandRunner,
        probeFiles: system.probeFiles,
        now: system.now,
        sleep: system.sleep,
        logger() {},
      }),
    ).rejects.toThrow("requires embeddingEnabled: false");
  });

  it("refuses a nominally hermetic run with AI-backed derivations enabled", async () => {
    const system = new ScriptedStressSystem();
    const rootDir = await createSmokePilotRepo();
    await writeFile(
      join(rootDir, "users", "smoke.yaml"),
      `handle: smoke
embeddingEnabled: false
topicExtractionEnabled: false
skillDerivationEnabled: false
swotDerivationEnabled: true
discord:
  enabled: false
`,
    );

    await expect(
      runDeployedDirectorySyncStress({
        rootDir,
        handle: "smoke",
        profile: "regression",
        confirmation: "stress:smoke",
        env: environment,
        fetchImpl: system.fetchImpl,
        commandRunner: system.commandRunner,
        probeFiles: system.probeFiles,
        now: system.now,
        sleep: system.sleep,
        logger() {},
      }),
    ).rejects.toThrow("requires swotDerivationEnabled: false");
  });

  it("allows feature-enabled smoke only with an explicit external AI cap", async () => {
    const system = new ScriptedStressSystem({
      runtimeLog:
        "[2026-08-06T06:01:00.000Z] [EmbeddingJobHandler] ai:usage {\n",
    });
    const rootDir = await createSmokePilotRepo();
    await writeFile(
      join(rootDir, "users", "smoke.yaml"),
      "handle: smoke\ndiscord:\n  enabled: false\n",
    );
    const plan = resolveDirectorySyncStressPlan("regression");
    plan.maximumExternalAiCalls = 1;

    const result = await runDeployedDirectorySyncStress({
      rootDir,
      handle: "smoke",
      profile: "regression",
      plan,
      confirmation: "stress:smoke",
      env: environment,
      fetchImpl: system.fetchImpl,
      commandRunner: system.commandRunner,
      probeFiles: system.probeFiles,
      now: system.now,
      sleep: system.sleep,
      logger() {},
    });

    expect(result.report.success).toBe(true);
    expect(result.report.metrics.externalAiCalls).toBe(1);
  });

  it("excludes tolerated warmup failures from the gate but preserves them as evidence", async () => {
    const system = new ScriptedStressSystem({ warmupFailures: 1 });
    const { artifactsDir, result } = await runScriptedProfile(
      "regression",
      system,
    );

    expect(result.report.success).toBe(true);
    expect(result.report.metrics.health.every((sample) => sample.ok)).toBe(
      true,
    );
    const allHealth = z
      .array(z.looseObject({ ok: z.boolean() }))
      .parse(
        JSON.parse(
          await readFile(join(artifactsDir, "health-samples.json"), "utf8"),
        ),
      );
    expect(allHealth.some((sample) => !sample.ok)).toBe(true);
  });

  it("does not create a backup branch before the health baseline succeeds", async () => {
    const system = new ScriptedStressSystem({ warmupFailures: 100 });
    const rootDir = await createSmokePilotRepo();

    let failure: unknown;
    try {
      await runDeployedDirectorySyncStress({
        rootDir,
        handle: "smoke",
        profile: "regression",
        confirmation: "stress:smoke",
        artifactsDir: join(rootDir, "artifacts"),
        env: environment,
        fetchImpl: system.fetchImpl,
        commandRunner: system.commandRunner,
        probeFiles: system.probeFiles,
        now: system.now,
        sleep: system.sleep,
        logger() {},
      });
    } catch (error) {
      failure = error;
    }
    expect(caughtError(failure).message).toBe(
      "Smoke health was unavailable before stress testing",
    );
    expect(
      system.calls.some((call) =>
        call.args.some((arg) =>
          arg.includes("refs/heads/ops/directory-sync-stress-backup-"),
        ),
      ),
    ).toBe(false);
  });

  it("requires two stable post-settle note counts for rename persistence", async () => {
    const system = new ScriptedStressSystem({
      renameNoteCounts: [350, 351, 350, 350],
    });
    const { result } = await runScriptedProfile("load", system);

    expect(result.report.success).toBe(true);
    expect(system.renamePayloadReads).toBe(4);
    expect(
      result.report.phases.find((phase) => phase.id === "rename100")
        ?.persistenceLatencyMs,
    ).toBeGreaterThanOrEqual(55_000);
  });

  it("fails a rename whose note count never stabilizes", async () => {
    const system = new ScriptedStressSystem({ renameNoteCounts: [351] });
    const { result } = await runScriptedProfile("load", system);

    expect(result.report.success).toBe(false);
    expect(result.report.failure).toContain(
      "rename100: health did not stabilize at 357 notes",
    );
    expect(
      result.report.phases.some((phase) => phase.id === "update350b"),
    ).toBe(false);
  });

  it("reports a runtime monitor rejection without an unhandled rejection", async () => {
    const system = new ScriptedStressSystem({ rejectRuntimeMonitor: true });
    const { result } = await runScriptedProfile("regression", system);

    expect(result.report.success).toBe(false);
    expect(result.report.failure).toBe("monitor: ssh spawn failed");
  });
});

describe("directory-sync stress cleanup", () => {
  it("prunes stale backup branches only after all probes are gone", async () => {
    const rootDir = await createSmokePilotRepo();
    const calls: CommandCall[] = [];
    let checkoutDir = "";
    const runner: StressCommandRunner = async (command, args, options) => {
      calls.push({
        command,
        args: [...args],
        ...(options?.cwd ? { cwd: options.cwd } : {}),
      });
      if (command === "git" && args.includes("clone")) {
        checkoutDir = args.at(-1) ?? "";
        await mkdir(checkoutDir, { recursive: true });
        await writeFile(join(checkoutDir, "keep.md"), "baseline\n");
        return ok();
      }
      if (command === "git" && args[0] === "ls-remote") {
        return ok(
          "abc123\trefs/heads/ops/directory-sync-stress-backup-old-run\n",
        );
      }
      return ok(args[0] === "rev-parse" ? "cleanup-head\n" : "");
    };

    const result = await cleanupDirectorySyncStress({
      rootDir,
      handle: "smoke",
      confirmation: "stress:smoke",
      env: { CONTENT_REPO_ADMIN_TOKEN: "test-content-token" },
      commandRunner: runner,
      logger() {},
    });

    expect(result.backupBranchesDeleted).toEqual([
      "ops/directory-sync-stress-backup-old-run",
    ]);
    expect(
      calls.some(
        (call) =>
          call.args.join(" ") ===
          "push origin --delete ops/directory-sync-stress-backup-old-run",
      ),
    ).toBe(true);
  });

  it("retains backup branches when a probe remains", async () => {
    const rootDir = await createSmokePilotRepo();
    const calls: CommandCall[] = [];
    let checkoutDir = "";
    const runner: StressCommandRunner = async (command, args, options) => {
      calls.push({
        command,
        args: [...args],
        ...(options?.cwd ? { cwd: options.cwd } : {}),
      });
      if (command === "git" && args.includes("clone")) {
        checkoutDir = args.at(-1) ?? "";
        await mkdir(checkoutDir, { recursive: true });
        await writeFile(
          join(checkoutDir, "directory-sync-stress-001.md"),
          "probe\n",
        );
        return ok();
      }
      if (
        command === "git" &&
        args[0] === "push" &&
        args[1] === "origin" &&
        args[2] === "main"
      ) {
        await writeFile(
          join(checkoutDir, "directory-sync-stress-999.md"),
          "residual\n",
        );
      }
      return ok(args[0] === "rev-parse" ? "cleanup-head\n" : "");
    };

    const result = await cleanupDirectorySyncStress({
      rootDir,
      handle: "smoke",
      confirmation: "stress:smoke",
      env: { CONTENT_REPO_ADMIN_TOKEN: "test-content-token" },
      commandRunner: runner,
      logger() {},
    });

    expect(result.success).toBe(false);
    expect(result.probesRemaining).toBe(1);
    expect(result.backupBranchesDeleted).toEqual([]);
    expect(calls.some((call) => call.args[0] === "ls-remote")).toBe(false);
  });
});
