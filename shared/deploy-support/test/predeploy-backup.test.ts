import { afterEach, describe, expect, it } from "bun:test";
import { runProcess } from "@brains/utils/run-process";
import { Database } from "bun:sqlite";
import {
  chmod,
  lstat,
  mkdtemp,
  readdir,
  readFile,
  readlink,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "@brains/utils/zod";

import { renderPredeployBackupRemoteScript } from "../src/deploy-scripts/create-predeploy-backup";
import {
  capturePredeployBackup,
  type PredeployCaptureConfig,
} from "../src/deploy-scripts/predeploy-backup-capture";
import {
  PREDEPLOY_NOT_READY_EXIT,
  renderPredeployReadinessProgram,
} from "../src/deploy-scripts/predeploy-backup-remote-steps";
import {
  parsePredeployBackupOutput,
  predeployBackupDiagnostic,
  predeployBackupFailureLines,
  predeployBackupLogLines,
  predeployBackupNotices,
} from "../src/deploy-scripts/predeploy-backup-report";

// The capture verifies its archives with GNU `tar --compare`. It runs only
// on the Linux deploy host, so its tests run only on Linux; BSD tar on macOS
// has no --compare.
const LINUX = process.platform === "linux";

const temporaryDirectories: string[] = [];

/** The configuration of a brain that syncs its content with a repository. */
async function namesRemote(backupDir: string): Promise<void> {
  await writeFile(
    join(backupDir, "brain.yaml"),
    "plugins:\n  directory-sync:\n    git:\n      repo: example/content\n",
  );
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true })),
  );
});

async function git(cwd: string, args: string[]): Promise<string> {
  const result = await runProcess(["git", ...args], { cwd });
  if (result.exitCode !== 0) {
    throw new Error(`git ${args[0]} failed`);
  }
  return result.stdout.trim();
}

// Wait for the writer's first insert, not a fixed number of filesystem polls.
async function startWriter(
  script: string,
  source: string,
): Promise<Bun.Subprocess<"ignore", "pipe", "pipe">> {
  const writer = Bun.spawn([process.execPath, script, source], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const { value } = await writer.stdout.getReader().read();
  expect(new TextDecoder().decode(value)).toBe("R");
  return writer;
}

describe("predeploy backup output", () => {
  it("accepts only a complete verified result", () => {
    expect(
      parsePredeployBackupOutput(`SNAPSHOT_ID=predeploy-smoke-v1-20260901T000000Z
BACKUP=/opt/brain-state/backups/predeploy-smoke-v1-20260901T000000Z
SOURCE_VERSION=0.2.0-alpha.342
TARGET_VERSION=v1
TOTAL_BYTES=123
DURATION_SECONDS=4
VERIFICATION=passed
`),
    ).toEqual({
      applicable: true,
      snapshotId: "predeploy-smoke-v1-20260901T000000Z",
      backupPath:
        "/opt/brain-state/backups/predeploy-smoke-v1-20260901T000000Z",
      sourceVersion: "0.2.0-alpha.342",
      targetVersion: "v1",
      totalBytes: 123,
      durationSeconds: 4,
      verification: "passed",
    });
    expect(
      parsePredeployBackupOutput(
        "pre-deploy snapshot: not applicable (new server)\n",
      ),
    ).toEqual({ applicable: false, reason: "new server" });
    expect(
      parsePredeployBackupOutput(
        "pre-deploy snapshot: not applicable (restored from 1b4e28ba-2fa1-11d2-883f-0016d3cca427)\n",
      ),
    ).toEqual({
      applicable: false,
      reason: "restored from 1b4e28ba-2fa1-11d2-883f-0016d3cca427",
    });
    expect(() =>
      parsePredeployBackupOutput("SNAPSHOT_ID=incomplete\n"),
    ).toThrow("Incomplete predeploy backup result");
  });

  it("carries the snapshot's asset verification counts into the deploy log", () => {
    const result =
      parsePredeployBackupOutput(`SNAPSHOT_ID=predeploy-smoke-v1-20260901T000000Z
BACKUP=/opt/brain-state/backups/predeploy-smoke-v1-20260901T000000Z
SOURCE_VERSION=0.2.0-alpha.342
TARGET_VERSION=v1
ASSETS_REFERENCED=3
ASSETS_VERIFIED=3
ASSETS_FAILED=0
TOTAL_BYTES=123
DURATION_SECONDS=4
VERIFICATION=passed
`);

    expect(result).toMatchObject({
      assets: { referenced: 3, verified: 3, failed: 0 },
    });
    expect(predeployBackupLogLines(result)).toEqual([
      "pre-deploy snapshot verified: predeploy-smoke-v1-20260901T000000Z",
      "pre-deploy snapshot assets: 3 referenced, 3 verified, 0 failed",
    ]);
  });

  it("counts the entries of each failed asset in the deploy log, and names none", () => {
    const digest = "a".repeat(64);
    expect(
      predeployBackupFailureLines(
        "ASSETS_REFERENCED=2\nASSETS_VERIFIED=1\nASSETS_FAILED=1\n",
        `pre-deploy snapshot: asset failed: ${digest} (image/cover, image/og): chunks hash to a different digest\nerror: brain.db: asset verification failed\n`,
      ),
    ).toEqual([
      "pre-deploy snapshot assets: 2 referenced, 1 verified, 1 failed",
      `::error title=Pre-deploy backup::asset failed: ${digest} (2 entries, named on the server in /opt/brain-state/backups/asset-verify.json): chunks hash to a different digest`,
    ]);
    expect(
      predeployBackupFailureLines(
        "",
        "pre-deploy snapshot: insufficient disk\n",
      ),
    ).toEqual([]);
  });

  it("says why a backup failed without what is private in the server's words", () => {
    expect(
      predeployBackupDiagnostic(
        `pre-deploy snapshot: asset failed: ${"a".repeat(64)} (image/our-divorce): has no published asset
error: brain.db: asset verification failed: 1 of 2 referenced assets
fatal: unable to access 'https://x-access-token:ghp_secret@github.com/ada/notes.git/'
`,
      ),
    ).toBe(
      "error: brain.db: asset verification failed: 1 of 2 referenced assets\nfatal: unable to access 'https://[redacted]@github.com/ada/notes.git/'",
    );
  });

  it("renders a secret-safe fail-closed remote program", async () => {
    const script = renderPredeployBackupRemoteScript();

    expect(script).toContain("set -euo pipefail");
    expect(script).toContain("a brain started while its files were copied");
    expect(script).toContain("sha256sum --check");
    expect(script).toContain('mv "$incomplete" "$final"');
    expect(script).toContain("DEFAULT_RETENTION_COUNT");
    expect(script).toContain('case "$candidate" in *.incomplete)');
    expect(script).toContain('[ "$candidate" != "$preserve" ]');
    expect(script).toContain(
      'prune_verified "$DEFAULT_RETENTION_COUNT" "$final"',
    );
    expect(script).not.toContain("skip_predeploy_backup");
    expect(script).not.toContain(".Config.Env");
    expect(script).not.toMatch(/cp\s+[^\n]*\.db/);
    const syntax = await runProcess(["bash", "-n"], { stdin: script });
    expect(syntax.exitCode).toBe(0);
  });

  it("requires the mounted content directory, not a Git checkout, on the host", () => {
    const script = renderPredeployBackupRemoteScript();
    expect(script).not.toContain("$content_root/.git");
    expect(script).toContain('if [ ! -d "$content_root" ]; then');
  });

  it("runs the readiness gate inside the current runtime", () => {
    expect(renderPredeployBackupRemoteScript()).toContain(
      `docker exec "$container" bun -e '\n${renderPredeployReadinessProgram()}'`,
    );
    expect(renderPredeployReadinessProgram()).not.toContain("'");
  });
});

describe.skipIf(!LINUX)("predeploy snapshot retention on the host", () => {
  const HANDLE = "smoke";

  /**
   * A host with a healthy runtime, its databases and content, and fakes for
   * the two commands that reach outside it: `docker` (the runtime, whose
   * capture writes into the snapshot directory as the mounted volume would)
   * and `df`. `FAKE_CAPTURE` chooses how the capture ends.
   */
  async function fakeHost(): Promise<{
    hostRoot: string;
    backupRoot: string;
    fakeBin: string;
  }> {
    const root = await mkdtemp(join(tmpdir(), "predeploy-host-"));
    temporaryDirectories.push(root);
    const hostRoot = join(root, "opt");
    const stateRoot = join(hostRoot, "brain-state");
    const backupRoot = join(stateRoot, "backups");
    const fakeBin = join(root, "bin");
    await Bun.$`mkdir -p ${backupRoot} ${join(hostRoot, "brain-runtime", "auth")} ${join(hostRoot, "brain-data")} ${fakeBin}`.quiet();
    await Promise.all(
      [
        "brain.db",
        "brain-jobs.db",
        "conversations.db",
        "embeddings.db",
        "runtime-state.db",
      ]
        .map((name) => join(stateRoot, name))
        .concat(join(hostRoot, "brain-runtime", "auth", "auth.db"))
        .map((path) => writeFile(path, "db")),
    );
    await writeFile(join(hostRoot, "brain.yaml"), "bundles: [core]\n");
    await writeFile(
      join(fakeBin, "docker"),
      `#!/usr/bin/env bash
case "$1" in
  ps) echo runtime ;;
  inspect)
    case "$*" in
      *State.Status*) echo running ;;
      *State.Health*) echo healthy ;;
      *json*) echo '{}' ;;
      *) echo sha256:image ;;
    esac ;;
  image) echo image@sha256:digest ;;
  exec)
    if [ "$2" != -i ]; then
      case "$*" in *pkg.version*) printf 0.0.0 ;; esac
      exit 0
    fi
    cat > /dev/null
    for arg in "$@"; do
      case "$arg" in BACKUP_DIR=*) dir="${backupRoot}/\${arg##*/}" ;; esac
    done
    echo database > "$dir/brain.db"
    case "$FAKE_CAPTURE" in
      fail)
        echo '{"failed":1}' > "$dir/brain.db.asset-verify.json"
        echo "error: brain.db: capture failed" >&2; exit 1 ;;
      slow)
        touch "${join(root, "capturing")}"
        for _ in $(seq 1 500); do [ ! -e "${join(root, "killed")}" ] || break; sleep 0.01; done ;;
    esac
    printf '{\\n  "outcome": "verified"\\n}\\n' > "$dir/manifest.json"
    chmod 600 "$dir"/* ;;
esac
`,
      { mode: 0o755 },
    );
    await writeFile(
      join(fakeBin, "df"),
      "#!/usr/bin/env bash\necho Avail\necho 1000000000000000\n",
      { mode: 0o755 },
    );
    return { hostRoot, backupRoot, fakeBin };
  }

  /** A verified snapshot as an earlier run left it. */
  async function verifiedSnapshot(
    backupRoot: string,
    name: string,
  ): Promise<void> {
    const dir = join(backupRoot, name);
    await Bun.$`mkdir -p ${dir}`.quiet();
    await writeFile(
      join(dir, "manifest.json"),
      '{\n  "outcome": "verified"\n}\n',
    );
    await writeFile(join(dir, "manifest.sha256"), "");
  }

  function spawnBackup(
    host: Awaited<ReturnType<typeof fakeHost>>,
    capture: "verified" | "fail" | "slow",
  ): Bun.Subprocess<"pipe", "pipe", "pipe"> {
    const child = Bun.spawn(
      ["bash", "-s", "--", HANDLE, "abcdef0123456789", "brain", "5"],
      {
        stdin: "pipe",
        stdout: "pipe",
        stderr: "pipe",
        env: {
          ...process.env,
          PATH: `${host.fakeBin}:${process.env["PATH"] ?? ""}`,
          FAKE_CAPTURE: capture,
        },
      },
    );
    void child.stdin.write(
      renderPredeployBackupRemoteScript({ hostRoot: host.hostRoot }),
    );
    void child.stdin.end();
    return child;
  }

  async function runBackup(
    host: Awaited<ReturnType<typeof fakeHost>>,
    capture: "verified" | "fail",
  ): Promise<{ exitCode: number; stdout: string; stderr: string }> {
    const child = spawnBackup(host, capture);
    const [exitCode, stdout, stderr] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    return { exitCode, stdout, stderr };
  }

  async function appears(path: string, attempts = 500): Promise<boolean> {
    if (await Bun.file(path).exists()) return true;
    if (attempts === 0) return false;
    await Bun.sleep(10);
    return appears(path, attempts - 1);
  }

  async function snapshots(backupRoot: string): Promise<string[]> {
    return (await readdir(backupRoot))
      .filter((name) => name.startsWith("predeploy-"))
      .sort();
  }

  it("keeps the most recent captures, whatever their commit hashes", async () => {
    const host = await fakeHost();
    // The commit hash sorts opposite to the capture time.
    const days = ["01", "02", "03", "04", "05", "06"];
    const names = days.map(
      (day, index) =>
        `predeploy-${HANDLE}-${String(9 - index).repeat(12)}-202001${day}T000000Z`,
    );
    await Promise.all(
      names.map((name) => verifiedSnapshot(host.backupRoot, name)),
    );

    const result = await runBackup(host, "verified");

    expect(result.exitCode).toBe(0);
    const created = result.stdout.match(/^SNAPSHOT_ID=(.+)$/m)?.[1];
    expect(created).toStartWith(`predeploy-${HANDLE}-abcdef012345-`);
    expect(await snapshots(host.backupRoot)).toEqual(
      [...names.slice(2), String(created)].sort(),
    );
  });

  it("makes a second capture in the second the first one ended", async () => {
    const host = await fakeHost();
    const clock = join(host.hostRoot, "..", "clock");
    await writeFile(clock, "1800000000");
    // Time stands still, except for whoever waits.
    await writeFile(
      join(host.fakeBin, "date"),
      `#!/usr/bin/env bash
case "$*" in
  *-d*) exec ${Bun.which("date")} "$@" ;;
  *) exec ${Bun.which("date")} -d "@$(cat "${clock}")" "$@" ;;
esac
`,
      { mode: 0o755 },
    );
    await writeFile(
      join(host.fakeBin, "sleep"),
      `#!/usr/bin/env bash\necho $(($(cat "${clock}") + $1)) >"${clock}"\n`,
      { mode: 0o755 },
    );

    const first = await runBackup(host, "verified");
    const second = await runBackup(host, "verified");

    expect(first).toMatchObject({ exitCode: 0, stderr: "" });
    expect(second).toMatchObject({ exitCode: 0, stderr: "" });
    expect(await snapshots(host.backupRoot)).toEqual([
      `predeploy-${HANDLE}-abcdef012345-20270115T080000Z`,
      `predeploy-${HANDLE}-abcdef012345-20270115T080001Z`,
    ]);
  });

  it("leaves only which assets failed behind when the capture fails", async () => {
    const host = await fakeHost();
    const earlier = `predeploy-${HANDLE}-aaaaaaaaaaaa-20200101T000000Z`;
    await verifiedSnapshot(host.backupRoot, earlier);

    const result = await runBackup(host, "fail");

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain("capture failed");
    expect(await snapshots(host.backupRoot)).toEqual([earlier]);
    expect(
      await readFile(join(host.backupRoot, "asset-verify.json"), "utf8"),
    ).toBe('{"failed":1}\n');
  });

  it("leaves nothing behind when the run is interrupted", async () => {
    const host = await fakeHost();
    const child = spawnBackup(host, "slow");
    const marker = join(host.hostRoot, "..", "capturing");
    expect(await appears(marker)).toBe(true);

    child.kill("SIGTERM");
    // Bash acts on it once the capture it waits for is over.
    await writeFile(join(host.hostRoot, "..", "killed"), "");

    expect(await child.exited).not.toBe(0);
    expect(await snapshots(host.backupRoot)).toEqual([]);
  });

  it("removes what an earlier crashed run left half-written", async () => {
    const host = await fakeHost();
    const crashed = join(
      host.backupRoot,
      `predeploy-${HANDLE}-aaaaaaaaaaaa-20200101T000000Z.incomplete`,
    );
    await Bun.$`mkdir -p ${crashed}`.quiet();
    await writeFile(join(crashed, "brain.db"), "partial copy");

    const result = await runBackup(host, "verified");

    expect(result.exitCode).toBe(0);
    expect(await snapshots(host.backupRoot)).toEqual([
      String(result.stdout.match(/^SNAPSHOT_ID=(.+)$/m)?.[1]),
    ]);
  });

  it("never touches a capture another run is still writing", async () => {
    const host = await fakeHost();
    const writing = join(
      host.backupRoot,
      `predeploy-${HANDLE}-aaaaaaaaaaaa-20200101T000000Z.incomplete`,
    );
    await Bun.$`mkdir -p ${writing}`.quiet();
    const locked = join(host.hostRoot, "..", "locked");
    // Without forking, so stopping it releases the lock at once.
    const other = Bun.spawn([
      "flock",
      "--no-fork",
      join(host.backupRoot, ".predeploy.lock"),
      "sh",
      "-c",
      `touch "${locked}" && exec sleep 30`,
    ]);
    try {
      expect(await appears(locked)).toBe(true);

      const result = await runBackup(host, "verified");

      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).toContain(
        "pre-deploy snapshot: another capture is running on this server",
      );
      expect(await snapshots(host.backupRoot)).toEqual([
        `predeploy-${HANDLE}-aaaaaaaaaaaa-20200101T000000Z.incomplete`,
      ]);
    } finally {
      other.kill();
      await other.exited;
    }
  });
});

describe("predeploy backup notices", () => {
  it("surfaces the runtime's own notices as workflow warnings, and nothing else", () => {
    expect(
      predeployBackupNotices(
        "pre-deploy snapshot: runtime is degraded (contact:intake); backing it up anyway\nWarning: Permanently added host\n",
      ),
    ).toEqual([
      "::warning title=Pre-deploy backup::runtime is degraded (contact:intake); backing it up anyway",
    ]);
    expect(predeployBackupNotices("")).toEqual([]);
  });
});

describe("predeploy readiness gate", () => {
  const idleQueue = {
    totals: { pending: 0, processing: 0 },
    staleLeaseCount: 0,
  };

  async function gate(
    status: number,
    health: unknown,
  ): Promise<{ exitCode: number; stderr: string }> {
    const server = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: () => Response.json(health, { status }),
    });
    try {
      const result = await runProcess([
        process.execPath,
        "-e",
        renderPredeployReadinessProgram(
          `http://127.0.0.1:${server.port}/health/ready`,
        ),
      ]);
      return { exitCode: result.exitCode, stderr: result.stderr };
    } finally {
      await server.stop(true);
    }
  }

  it("backs up a ready runtime whose plugins report degradation", async () => {
    const result = await gate(200, {
      status: "ready",
      operationalStatus: "degraded",
      checks: [
        { name: "routing", status: "healthy" },
        { name: "contact:intake", status: "degraded" },
      ],
      resources: { queue: idleQueue },
    });

    expect(result.exitCode).toBe(0);
    expect(result.stderr).toContain(
      "pre-deploy snapshot: runtime is degraded (contact:intake)",
    );
  });

  it("refuses while the job queue has work", async () => {
    const result = await gate(200, {
      status: "ready",
      operationalStatus: "operational",
      checks: [],
      resources: {
        queue: { ...idleQueue, totals: { pending: 1, processing: 0 } },
      },
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      "pre-deploy snapshot: job queue is not idle (1 pending, 0 processing, 0 abandoned); rerun once it drains",
    );
  });

  it("refuses while a job holds a current lease", async () => {
    const result = await gate(200, {
      status: "ready",
      operationalStatus: "operational",
      checks: [],
      resources: {
        queue: { totals: { pending: 0, processing: 2 }, staleLeaseCount: 1 },
      },
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      "pre-deploy snapshot: job queue is not idle (0 pending, 2 processing, 1 abandoned); rerun once it drains",
    );
  });

  it("backs up past an abandoned job, which the next worker reruns", async () => {
    const result = await gate(200, {
      status: "ready",
      operationalStatus: "degraded",
      checks: [{ name: "attempt-leases", status: "degraded" }],
      resources: {
        queue: { totals: { pending: 0, processing: 1 }, staleLeaseCount: 1 },
      },
    });

    expect(result.exitCode).toBe(0);
    expect(result.stderr).toContain(
      "pre-deploy snapshot: 1 abandoned job(s) will rerun after the deploy",
    );
  });

  it("backs up past pending jobs the running version can never claim", async () => {
    const result = await gate(200, {
      status: "ready",
      operationalStatus: "degraded",
      checks: [{ name: "job-queue-progress", status: "degraded" }],
      resources: {
        queue: {
          totals: { pending: 2, processing: 0 },
          unclaimablePending: 2,
          staleLeaseCount: 0,
        },
      },
    });

    expect(result.exitCode).toBe(0);
    expect(result.stderr).toContain(
      "pre-deploy snapshot: 2 pending job(s) cannot run on this version; backing them up as they stand",
    );
  });

  it("still refuses while work the running version can claim is pending", async () => {
    const result = await gate(200, {
      status: "ready",
      operationalStatus: "operational",
      checks: [],
      resources: {
        queue: {
          totals: { pending: 3, processing: 0 },
          unclaimablePending: 2,
          staleLeaseCount: 0,
        },
      },
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      "pre-deploy snapshot: job queue is not idle (1 pending, 0 processing, 0 abandoned); rerun once it drains",
    );
  });

  it("gives up on a runtime that does not answer its readiness check", async () => {
    const server = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: () => new Promise<Response>(() => {}),
    });
    try {
      const result = await runProcess([
        process.execPath,
        "-e",
        renderPredeployReadinessProgram(
          `http://127.0.0.1:${server.port}/health/ready`,
          200,
        ),
      ]);

      expect(result.exitCode).toBe(PREDEPLOY_NOT_READY_EXIT);
      expect(result.stderr).toContain(
        "pre-deploy snapshot: current runtime did not answer its readiness check",
      );
    } finally {
      await server.stop(true);
    }
  });

  it("bounds the readiness check the deploy runs in the container", () => {
    expect(renderPredeployReadinessProgram()).toContain(
      "AbortSignal.timeout(15000)",
    );
  });

  it("tells a runtime that is not ready from one that is busy", async () => {
    const result = await gate(503, {
      status: "not_ready",
      operationalStatus: "degraded",
      checks: [{ name: "routing", status: "unhealthy" }],
      resources: { queue: idleQueue },
    });

    expect(result.exitCode).toBe(PREDEPLOY_NOT_READY_EXIT);
    expect(result.stderr).toContain(
      "pre-deploy snapshot: current runtime is not ready",
    );
  });
});

describe.skipIf(!LINUX)("predeploy backup without a content repo", () => {
  async function localBrain(
    yaml = "bundles: [core]\n",
  ): Promise<PredeployCaptureConfig> {
    const root = await mkdtemp(join(tmpdir(), "predeploy-local-"));
    temporaryDirectories.push(root);
    const backupDir = join(root, "backup");
    const contentRoot = join(root, "brain-data");
    await Bun.$`mkdir -p ${backupDir} ${contentRoot}`.quiet();
    await writeFile(join(backupDir, "brain.yaml"), yaml);
    const source = join(root, "source.db");
    const db = new Database(source, { create: true });
    db.run("CREATE TABLE entries(value TEXT)");
    db.run("INSERT INTO entries VALUES ('saved')");
    db.close(false);
    return {
      backupDir,
      contentRoot,
      databases: [
        {
          source,
          name: "brain.db",
          method: "vacuum",
          quickCheck: "bun",
          logicalVector: false,
        },
      ],
      metadata: {
        snapshotId: "predeploy-local",
        targetHandle: "test",
        host: "test-host",
        startedAt: new Date().toISOString(),
        sourceVersion: "source",
        targetVersion: "target",
        toolVersion: "test",
        containerId: "container",
        imageId: "image",
        imageDigest: "digest",
      },
    };
  }

  it("verifies the database even with an empty content directory", async () => {
    const config = await localBrain();
    await capturePredeployBackup(config);
    const snapshot = new Database(join(config.backupDir, "brain.db"), {
      readonly: true,
    });
    expect(snapshot.query("SELECT value FROM entries").get()).toEqual({
      value: "saved",
    });
    snapshot.close(false);
    expect(
      await Bun.file(join(config.backupDir, "manifest.json")).json(),
    ).toMatchObject({
      outcome: "verified",
      git: null,
      contentArchive: "content.tar",
      databases: [{ quickCheck: "ok" }],
    });
  });

  it("round-trips local content, including hidden files and symlinks", async () => {
    const config = await localBrain(
      "plugins:\n  directory-sync:\n    autoSync: true\n",
    );
    const { contentRoot, backupDir } = config;
    await Bun.write(join(contentRoot, "notes/first.md"), "keep this\n");
    await writeFile(join(contentRoot, ".hidden"), "also saved");
    await Bun.$`ln -s notes/first.md ${join(contentRoot, "link")}`.quiet();
    await capturePredeployBackup(config);
    const restored = join(backupDir, "restored");
    await Bun.$`mkdir ${restored} && tar -xf ${join(backupDir, "content.tar")} -C ${restored}`.quiet();
    expect(await readFile(join(restored, "notes/first.md"), "utf8")).toBe(
      "keep this\n",
    );
    expect(await readFile(join(restored, ".hidden"), "utf8")).toBe(
      "also saved",
    );
    expect(await readlink(join(restored, "link"))).toBe("notes/first.md");
  });

  it("does not silently downgrade a missing configured checkout to a local backup", async () => {
    const config = await localBrain(
      "plugins:\n  directory-sync:\n    git:\n      repo: example/content\n",
    );
    const failure = await capturePredeployBackup(config).catch(
      (error: unknown) => error,
    );
    expect(String(failure)).toContain("Content checkout missing");
    expect(
      await Bun.file(join(config.backupDir, "manifest.json")).exists(),
    ).toBe(false);
  });

  /** A checkout with one commit, as the brain's local history leaves it. */
  async function history(contentRoot: string): Promise<void> {
    await git(contentRoot, ["init", "-b", "content"]);
    await git(contentRoot, ["config", "user.name", "Brain"]);
    await git(contentRoot, ["config", "user.email", "brain@localhost"]);
    await writeFile(join(contentRoot, "note.md"), "committed\n");
    await git(contentRoot, ["add", "-A"]);
    await git(contentRoot, ["commit", "-m", "Auto-sync"]);
    await writeFile(join(contentRoot, "note.md"), "not committed yet\n");
  }

  it("captures the local history of a brain that never had a remote", async () => {
    const config = await localBrain();
    await history(config.contentRoot);
    const head = await git(config.contentRoot, ["rev-parse", "HEAD"]);

    await capturePredeployBackup(config);

    expect(
      await Bun.file(join(config.backupDir, "manifest.json")).json(),
    ).toMatchObject({
      outcome: "verified",
      git: {
        head,
        branch: "content",
        upstream: null,
        observedRemoteHead: null,
        aheadBehind: null,
        clean: false,
        bundleVerified: true,
      },
    });
    const restored = join(config.backupDir, "restored");
    await git(config.backupDir, [
      "clone",
      "--branch",
      "content",
      join(config.backupDir, "content.bundle"),
      restored,
    ]);
    await git(restored, [
      "apply",
      "--binary",
      join(config.backupDir, "content-unstaged.patch"),
    ]);
    expect(await readFile(join(restored, "note.md"), "utf8")).toBe(
      "not committed yet\n",
    );
  });

  const withRepository =
    "plugins:\n  directory-sync:\n    git:\n      repo: example/content\n";

  it.each([
    ["the remote a brain no longer has", "bundles: [core]\n", false],
    // Its token is the owner's, which only the running brain has.
    ["a repository connected in Studio", "bundles: [core]\n", true],
    ["one a brain with a repository moved to", withRepository, true],
  ])("doesn't contact %s", async (_name, yaml, connectedInStudio) => {
    const config = await localBrain(yaml);
    const { contentRoot, backupDir } = config;
    await history(contentRoot);
    if (connectedInStudio)
      await writeFile(join(contentRoot, ".git/rizom-owner-git.json"), "{}");
    const trace = join(backupDir, "origin-contacted");
    const script = join(backupDir, "tripwire.sh");
    await writeFile(script, `#!/bin/sh\ntouch "${trace}"\nexit 1\n`);
    await chmod(script, 0o755);
    const settings = {
      "remote.origin.url": join(backupDir, "gone.git"),
      "remote.origin.fetch": "+refs/heads/*:refs/remotes/origin/*",
      "remote.origin.uploadpack": script,
      "branch.content.remote": "origin",
      "branch.content.merge": "refs/heads/content",
    };
    for (const [key, value] of Object.entries(settings))
      await git(contentRoot, ["config", key, value]);
    await git(contentRoot, [
      "update-ref",
      "refs/remotes/origin/content",
      "HEAD",
    ]);

    await capturePredeployBackup(config);

    expect(await Bun.file(trace).exists()).toBe(false);
    expect(
      await Bun.file(join(backupDir, "manifest.json")).json(),
    ).toMatchObject({ git: { observedRemoteHead: null } });
  });

  it("never treats a broken checkout as a plain directory", async () => {
    const config = await localBrain();
    await git(config.contentRoot, ["init", "-b", "main"]);
    const failure = await capturePredeployBackup(config).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(Error);
    expect(
      await Bun.file(join(config.backupDir, "manifest.json")).exists(),
    ).toBe(false);
  });
});

describe("predeploy backup capture program", () => {
  it("ships the standalone capture file to the runtime", async () => {
    const root = await mkdtemp(join(tmpdir(), "predeploy-backup-ship-"));
    temporaryDirectories.push(root);
    const shipped = join(root, "shipped.ts");
    const ssh = join(root, "ssh");
    await writeFile(
      ssh,
      `#!/usr/bin/env bash
grep '^CAPTURE_PROGRAM_BASE64=' | sed 's/^CAPTURE_PROGRAM_BASE64="//; s/"$//' | base64 -d > ${JSON.stringify(shipped)}
echo "pre-deploy snapshot: not applicable (new server)"
`,
    );
    await chmod(ssh, 0o755);
    const scripts = join(import.meta.dir, "..", "src", "deploy-scripts");

    const run = await runProcess(
      [process.execPath, join(scripts, "create-predeploy-backup.ts")],
      {
        env: {
          PATH: `${root}:${process.env["PATH"] ?? ""}`,
          SERVER_IP: "192.0.2.1",
          TARGET_HANDLE: "smoke",
          TARGET_VERSION: "v1",
          SERVICE_NAME: "rover",
          BRAIN_SSH_CONFIG: "/dev/null",
        },
      },
    );

    expect(run.exitCode).toBe(0);
    expect(await readFile(shipped, "utf8")).toBe(
      await readFile(join(scripts, "predeploy-backup-capture.ts"), "utf8"),
    );
  });

  it("stops an SSH session that outlives its time limit", async () => {
    const root = await mkdtemp(join(tmpdir(), "predeploy-backup-hung-"));
    temporaryDirectories.push(root);
    const ssh = join(root, "ssh");
    await writeFile(ssh, "#!/usr/bin/env bash\nexec sleep 30\n");
    await chmod(ssh, 0o755);
    const scripts = join(import.meta.dir, "..", "src", "deploy-scripts");
    const started = Date.now();

    const run = await runProcess(
      [process.execPath, join(scripts, "create-predeploy-backup.ts")],
      {
        env: {
          PATH: `${root}:${process.env["PATH"] ?? ""}`,
          SERVER_IP: "192.0.2.1",
          TARGET_HANDLE: "smoke",
          TARGET_VERSION: "v1",
          SERVICE_NAME: "rover",
          BRAIN_SSH_CONFIG: "/dev/null",
          PREDEPLOY_BACKUP_TIMEOUT_SECONDS: "1",
        },
      },
    );

    expect(run.exitCode).not.toBe(0);
    expect(run.stderr).toContain(
      "Predeploy backup did not finish within 1 seconds",
    );
    expect(Date.now() - started).toBeLessThan(15_000);
  });

  it("does not finalize after a required database failure", async () => {
    const root = await mkdtemp(join(tmpdir(), "predeploy-backup-missing-"));
    temporaryDirectories.push(root);
    const backupDir = join(root, "backup");
    await Bun.$`mkdir -p ${backupDir}`.quiet();

    let failure: unknown;
    try {
      await capturePredeployBackup({
        backupDir,
        contentRoot: join(root, "missing-content"),
        databases: [
          {
            source: join(root, "missing.db"),
            name: "missing.db",
            method: "vacuum",
            quickCheck: "bun",
            logicalVector: false,
          },
        ],
        metadata: {
          snapshotId: "predeploy-test-missing",
          targetHandle: "test",
          host: "test-host",
          startedAt: new Date().toISOString(),
          sourceVersion: "source",
          targetVersion: "target",
          toolVersion: "test",
          containerId: "container",
          imageId: "image",
          imageDigest: "digest",
        },
      });
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(Error);
    expect(String(failure)).toContain("Required database missing");
    expect(await Bun.file(join(backupDir, "manifest.json")).exists()).toBe(
      false,
    );
  });

  it.skipIf(!LINUX)(
    "waits out a writer that holds the database instead of failing the snapshot",
    async () => {
      const root = await mkdtemp(join(tmpdir(), "predeploy-backup-busy-"));
      temporaryDirectories.push(root);
      const sourceDatabase = join(root, "source.db");
      const backupDir = join(root, "backup");
      const contentDir = join(root, "content");
      const remoteDir = join(root, "remote.git");
      const lockerPath = join(root, "locker.ts");
      await Bun.$`mkdir -p ${backupDir} ${contentDir}`.quiet();
      await namesRemote(backupDir);

      const database = new Database(sourceDatabase, { create: true });
      database.run("PRAGMA journal_mode=WAL");
      database.run("CREATE TABLE entries(id INTEGER PRIMARY KEY, value TEXT)");
      database.run("INSERT INTO entries(value) VALUES ('before')");
      database.close(false);

      await git(contentDir, ["init", "-b", "main"]);
      await git(contentDir, ["config", "user.name", "Backup Test"]);
      await git(contentDir, ["config", "user.email", "backup@example.com"]);
      await writeFile(join(contentDir, "tracked.txt"), "base\n");
      await git(contentDir, ["add", "tracked.txt"]);
      await git(contentDir, ["commit", "-m", "base"]);
      await git(root, ["init", "--bare", remoteDir]);
      await git(contentDir, ["remote", "add", "origin", remoteDir]);
      await git(contentDir, ["push", "--set-upstream", "origin", "main"]);

      await writeFile(
        lockerPath,
        `import { Database } from "bun:sqlite";
const db = new Database(process.argv[2]);
db.run("PRAGMA locking_mode=EXCLUSIVE");
db.run("BEGIN EXCLUSIVE");
db.run("INSERT INTO entries(value) VALUES ('held')");
process.stdout.write("R");
await Bun.sleep(400);
db.run("COMMIT");
db.close(false);
`,
      );
      const locker = await startWriter(lockerPath, sourceDatabase);

      await capturePredeployBackup({
        backupDir,
        contentRoot: contentDir,
        databases: [
          {
            source: sourceDatabase,
            name: "source.db",
            method: "vacuum",
            quickCheck: "bun",
            logicalVector: false,
          },
        ],
        metadata: {
          snapshotId: "predeploy-test-busy",
          targetHandle: "test",
          host: "test-host",
          startedAt: new Date().toISOString(),
          sourceVersion: "source",
          targetVersion: "target",
          toolVersion: "test",
          containerId: "container",
          imageId: "image",
          imageDigest: "digest",
        },
      });

      expect(await locker.exited).toBe(0);
      const snapshot = new Database(join(backupDir, "source.db"), {
        readonly: true,
      });
      expect(
        snapshot.query("SELECT value FROM entries ORDER BY id").all(),
      ).toEqual([{ value: "before" }, { value: "held" }]);
      expect(snapshot.query("PRAGMA quick_check").get()).toEqual({
        quick_check: "ok",
      });
      snapshot.close(false);
    },
  );

  it.skipIf(!LINUX)(
    "snapshots WAL writes and round-trips exact dirty Git state without mutation",
    async () => {
      const root = await mkdtemp(join(tmpdir(), "predeploy-backup-"));
      temporaryDirectories.push(root);
      const sourceDatabase = join(root, "source.db");
      const backupDir = join(root, "backup");
      const contentDir = join(root, "content");
      const remoteDir = join(root, "remote.git");
      const restoredDir = join(root, "restored");
      const writerPath = join(root, "writer.ts");

      await Bun.write(join(root, "placeholder"), "");
      await Bun.$`mkdir -p ${backupDir} ${contentDir}`.quiet();
      await namesRemote(backupDir);

      const database = new Database(sourceDatabase, { create: true });
      database.run("PRAGMA journal_mode=WAL");
      database.run("CREATE TABLE entries(id INTEGER PRIMARY KEY, value TEXT)");
      for (let index = 0; index < 20; index += 1) {
        database.run("INSERT INTO entries(value) VALUES (?)", [
          `initial-${index}`,
        ]);
      }
      database.close(false);

      await git(contentDir, ["init", "-b", "main"]);
      await git(contentDir, ["config", "user.name", "Backup Test"]);
      await git(contentDir, ["config", "user.email", "backup@example.com"]);
      await writeFile(join(contentDir, ".gitignore"), "ignored.bin\n");
      await writeFile(join(contentDir, "tracked.txt"), "base\n");
      await git(contentDir, ["add", ".gitignore", "tracked.txt"]);
      await git(contentDir, ["commit", "-m", "base"]);
      await git(root, ["init", "--bare", remoteDir]);
      await git(contentDir, ["remote", "add", "origin", remoteDir]);
      await git(contentDir, ["push", "--set-upstream", "origin", "main"]);

      await writeFile(join(contentDir, "tracked.txt"), "staged\n");
      await git(contentDir, ["add", "tracked.txt"]);
      await writeFile(join(contentDir, "tracked.txt"), "unstaged\n");
      await writeFile(
        join(contentDir, "untracked.bin"),
        new Uint8Array([0, 1, 2, 3, 255]),
      );
      await writeFile(
        join(contentDir, "ignored.bin"),
        new Uint8Array([9, 8, 7]),
      );
      await writeFile(join(contentDir, "executable.sh"), "#!/bin/sh\nexit 0\n");
      await chmod(join(contentDir, "executable.sh"), 0o755);
      await Bun.$`ln -s tracked.txt ${join(contentDir, "tracked-link")}`.quiet();

      const originalHead = await git(contentDir, ["rev-parse", "HEAD"]);
      const originalStatus = await git(contentDir, [
        "status",
        "--porcelain=v1",
        "--untracked-files=all",
      ]);

      await writeFile(
        writerPath,
        `import { Database } from "bun:sqlite";
const db = new Database(process.argv[2]);
for (let index = 0; index < 80; index += 1) {
  db.run("INSERT INTO entries(value) VALUES (?)", [\`concurrent-\${index}\`]);
  if (index === 0) process.stdout.write("R");
  await Bun.sleep(5);
}
db.close(false);
`,
      );
      const writer = await startWriter(writerPath, sourceDatabase);

      const config: PredeployCaptureConfig = {
        backupDir,
        contentRoot: contentDir,
        databases: [
          {
            source: sourceDatabase,
            name: "source.db",
            method: "vacuum",
            quickCheck: "bun",
            logicalVector: false,
          },
        ],
        metadata: {
          snapshotId: "predeploy-test-v1-20260901T000000Z",
          targetHandle: "test",
          host: "test-host",
          startedAt: new Date().toISOString(),
          sourceVersion: "source",
          targetVersion: "target",
          toolVersion: "test",
          containerId: "container",
          imageId: "image",
          imageDigest: "digest",
        },
      };
      await capturePredeployBackup(config);

      const snapshot = new Database(join(backupDir, "source.db"), {
        readonly: true,
      });
      expect(snapshot.query("PRAGMA quick_check").get()).toEqual({
        quick_check: "ok",
      });
      const countRow = z
        .looseObject({ count: z.number() })
        .nullable()
        .parse(snapshot.query("SELECT COUNT(*) AS count FROM entries").get());
      const capturedCount = Number(countRow?.count);
      snapshot.close(false);
      expect(capturedCount).toBeGreaterThanOrEqual(21);
      expect(capturedCount).toBeLessThanOrEqual(100);

      const writerExit = await writer.exited;
      if (writerExit !== 0) {
        throw new Error(await new Response(writer.stderr).text());
      }

      expect(await git(contentDir, ["rev-parse", "HEAD"])).toBe(originalHead);
      expect(
        await git(contentDir, [
          "status",
          "--porcelain=v1",
          "--untracked-files=all",
        ]),
      ).toBe(originalStatus);

      const manifestSchema = z.looseObject({
        outcome: z.string(),
        databases: z.array(
          z.looseObject({ quickCheck: z.string(), status: z.string() }),
        ),
        git: z.looseObject({
          stagedPatchBytes: z.number(),
          unstagedPatchBytes: z.number(),
          untrackedFiles: z.number(),
          ignoredFiles: z.number(),
          bundleVerified: z.boolean(),
        }),
      });
      const manifest = manifestSchema.parse(
        await Bun.file(join(backupDir, "manifest.json")).json(),
      );
      expect(manifest.outcome).toBe("verified");
      expect(manifest.databases).toEqual([
        expect.objectContaining({ status: "captured", quickCheck: "ok" }),
      ]);
      expect(manifest.git).toEqual(
        expect.objectContaining({
          stagedPatchBytes: expect.any(Number),
          unstagedPatchBytes: expect.any(Number),
          untrackedFiles: 3,
          ignoredFiles: 1,
          bundleVerified: true,
        }),
      );
      expect(JSON.stringify(manifest)).not.toContain("process.env");

      await git(root, [
        "clone",
        join(backupDir, "content.bundle"),
        restoredDir,
      ]);
      await git(restoredDir, [
        "apply",
        "--binary",
        "--index",
        join(backupDir, "content-staged.patch"),
      ]);
      await git(restoredDir, [
        "apply",
        "--binary",
        join(backupDir, "content-unstaged.patch"),
      ]);
      await runProcess([
        "tar",
        "-C",
        restoredDir,
        "-xf",
        join(backupDir, "content-untracked.tar"),
      ]);
      await runProcess([
        "tar",
        "-C",
        restoredDir,
        "-xf",
        join(backupDir, "content-ignored.tar"),
      ]);

      expect(
        await git(restoredDir, [
          "status",
          "--porcelain=v1",
          "--untracked-files=all",
        ]),
      ).toBe(originalStatus);
      expect(
        await git(restoredDir, [
          "ls-files",
          "--others",
          "--ignored",
          "--exclude-standard",
        ]),
      ).toBe("ignored.bin");
      expect(
        new Uint8Array(await readFile(join(restoredDir, "untracked.bin"))),
      ).toEqual(new Uint8Array([0, 1, 2, 3, 255]));
      expect(
        new Uint8Array(await readFile(join(restoredDir, "ignored.bin"))),
      ).toEqual(new Uint8Array([9, 8, 7]));
      expect(
        (await lstat(join(restoredDir, "executable.sh"))).mode & 0o111,
      ).toBeGreaterThan(0);
      expect(await readlink(join(restoredDir, "tracked-link"))).toBe(
        "tracked.txt",
      );
    },
    20_000,
  );
});

describe.skipIf(!LINUX)("predeploy embeddings capture", () => {
  async function contentCheckout(root: string): Promise<string> {
    const contentDir = join(root, "content");
    const remoteDir = join(root, "remote.git");
    await Bun.$`mkdir -p ${contentDir}`.quiet();
    await git(contentDir, ["init", "-b", "main"]);
    await git(contentDir, ["config", "user.name", "Backup Test"]);
    await git(contentDir, ["config", "user.email", "backup@example.com"]);
    await writeFile(join(contentDir, "tracked.txt"), "base\n");
    await git(contentDir, ["add", "tracked.txt"]);
    await git(contentDir, ["commit", "-m", "base"]);
    await git(root, ["init", "--bare", remoteDir]);
    await git(contentDir, ["remote", "add", "origin", remoteDir]);
    await git(contentDir, ["push", "--set-upstream", "origin", "main"]);
    return contentDir;
  }

  async function embeddingsDatabase(
    path: string,
    index: "present" | "dropped" | "never",
  ): Promise<void> {
    const { createClient } = await import("@libsql/client");
    const client = createClient({ url: `file:${path}` });
    try {
      await client.execute(
        "CREATE TABLE embeddings (entity_id TEXT NOT NULL, entity_type TEXT NOT NULL, embedding F32_BLOB(3) NOT NULL, PRIMARY KEY(entity_id, entity_type))",
      );
      if (index !== "never")
        await client.execute(
          "CREATE INDEX embeddings_embedding_idx ON embeddings(libsql_vector_idx(embedding))",
        );
      await client.execute(
        "INSERT INTO embeddings VALUES ('note-1', 'note', vector('[1, 2, 3]'))",
      );
      if (index === "dropped")
        await client.execute("DROP INDEX IF EXISTS embeddings_embedding_idx");
    } finally {
      client.close();
    }
  }

  for (const index of ["present", "dropped", "never"] as const) {
    it(`verifies an embeddings database whose vector index is ${index}`, async () => {
      const root = await mkdtemp(join(tmpdir(), `predeploy-embeddings-`));
      temporaryDirectories.push(root);
      const backupDir = join(root, "backup");
      await Bun.$`mkdir -p ${backupDir}`.quiet();
      await namesRemote(backupDir);
      const source = join(root, "embeddings.db");
      await embeddingsDatabase(source, index);

      await capturePredeployBackup({
        backupDir,
        contentRoot: await contentCheckout(root),
        databases: [
          {
            source,
            name: "embeddings.db",
            method: "serialize",
            quickCheck: "libsql",
            logicalVector: true,
          },
        ],
        metadata: {
          snapshotId: `predeploy-test-embeddings-${index}`,
          targetHandle: "test",
          host: "test-host",
          startedAt: new Date().toISOString(),
          sourceVersion: "source",
          targetVersion: "target",
          toolVersion: "test",
          containerId: "container",
          imageId: "image",
          imageDigest: "digest",
        },
      });

      // Count through libSQL as the app does: plain SQLite answers COUNT(*)
      // from the vector index's empty b-tree while that index exists.
      const { createClient } = await import("@libsql/client");
      const snapshot = createClient({
        url: `file:${join(backupDir, "embeddings.db")}`,
      });
      const countRow = z
        .looseObject({ count: z.number() })
        .parse(
          (await snapshot.execute("SELECT COUNT(*) AS count FROM embeddings"))
            .rows[0],
        );
      snapshot.close();
      expect(countRow.count).toBe(1);
      expect(await Bun.file(join(backupDir, "manifest.json")).exists()).toBe(
        true,
      );
    });
  }
});

describe("predeploy asset verification", () => {
  const PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );
  const digest = new Bun.CryptoHasher("sha256").update(PNG).digest("hex");
  /** A digest no published asset holds. */
  const MISSING = "f".repeat(64);

  async function contentCheckout(root: string): Promise<string> {
    const contentDir = join(root, "content");
    const remoteDir = join(root, "remote.git");
    await Bun.$`mkdir -p ${contentDir}`.quiet();
    await git(contentDir, ["init", "-b", "main"]);
    await git(contentDir, ["config", "user.name", "Backup Test"]);
    await git(contentDir, ["config", "user.email", "backup@example.com"]);
    await writeFile(join(contentDir, "tracked.txt"), "base\n");
    await git(contentDir, ["add", "tracked.txt"]);
    await git(contentDir, ["commit", "-m", "base"]);
    await git(root, ["init", "--bare", remoteDir]);
    await git(contentDir, ["remote", "add", "origin", remoteDir]);
    await git(contentDir, ["push", "--set-upstream", "origin", "main"]);
    return contentDir;
  }

  /** A brain.db with one image referencing one staged, published asset. */
  function brainDatabase(
    path: string,
    options: {
      assets?: boolean;
      corrupt?: boolean;
      orphan?: boolean;
      missing?: boolean;
    } = {},
  ): void {
    const database = new Database(path, { create: true });
    database.run(
      "CREATE TABLE entities (id TEXT NOT NULL, entityType TEXT NOT NULL, content TEXT NOT NULL)",
    );
    if (options.assets === false) {
      database.run(
        "INSERT INTO entities VALUES ('cover', 'image', 'data:image/png;base64,AAAA')",
      );
      database.close(false);
      return;
    }
    database.run(
      "CREATE TABLE asset_uploads (upload_id TEXT PRIMARY KEY NOT NULL, created INTEGER NOT NULL)",
    );
    database.run(
      "CREATE TABLE asset_chunks (upload_id TEXT NOT NULL, ordinal INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (upload_id, ordinal))",
    );
    database.run(
      "CREATE TABLE assets (digest TEXT PRIMARY KEY NOT NULL, upload_id TEXT NOT NULL UNIQUE, size_bytes INTEGER NOT NULL, chunk_count INTEGER NOT NULL, created INTEGER NOT NULL)",
    );
    database.run("INSERT INTO asset_uploads VALUES ('upload-1', 1)");
    database.run("INSERT INTO asset_chunks VALUES ('upload-1', 0, ?)", [
      options.corrupt ? Buffer.alloc(PNG.byteLength) : PNG,
    ]);
    database.run("INSERT INTO assets VALUES (?, 'upload-1', ?, 1, 1)", [
      digest,
      PNG.byteLength,
    ]);
    if (options.orphan) {
      database.run("INSERT INTO asset_uploads VALUES ('orphan', 1)");
    }
    database.run("INSERT INTO entities VALUES ('cover', 'image', ?)", [
      `asset://sha256/${digest}`,
    ]);
    database.run("INSERT INTO entities VALUES ('cover-copy', 'image', ?)", [
      `asset://sha256/${digest}`,
    ]);
    if (options.missing) {
      database.run("INSERT INTO entities VALUES ('lost', 'image', ?)", [
        `asset://sha256/${MISSING}`,
      ]);
    }
    database.close(false);
  }

  async function capture(
    options: Parameters<typeof brainDatabase>[1] = {},
  ): Promise<{
    backupDir: string;
    error?: unknown;
    stdout: string[];
    stderr: string[];
  }> {
    const stdout: string[] = [];
    const stderr: string[] = [];
    const output = {
      stdout: (line: string): void => void stdout.push(line),
      stderr: (line: string): void => void stderr.push(line),
    };
    const root = await mkdtemp(join(tmpdir(), "predeploy-assets-"));
    temporaryDirectories.push(root);
    const backupDir = join(root, "backup");
    await Bun.$`mkdir -p ${backupDir}`.quiet();
    await namesRemote(backupDir);
    const source = join(root, "brain.db");
    brainDatabase(source, options);
    try {
      await capturePredeployBackup(
        {
          backupDir,
          contentRoot: await contentCheckout(root),
          databases: [
            {
              source,
              name: "brain.db",
              method: "vacuum",
              quickCheck: "bun",
              logicalVector: false,
              assets: true,
            },
          ],
          metadata: {
            snapshotId: "predeploy-test-assets",
            targetHandle: "test",
            host: "test-host",
            startedAt: new Date().toISOString(),
            sourceVersion: "source",
            targetVersion: "target",
            toolVersion: "test",
            containerId: "container",
            imageId: "image",
            imageDigest: "digest",
          },
        },
        output,
      );
      return { backupDir, stdout, stderr };
    } catch (error) {
      return { backupDir, error, stdout, stderr };
    }
  }

  const assetReportSchema = z.object({
    references: z.number(),
    assets: z.number(),
    totalBytes: z.number(),
    orphanUploads: z.number(),
    verified: z.number(),
    failed: z.number(),
    failures: z.array(
      z.object({
        digest: z.string(),
        entities: z.array(z.string()),
        reason: z.string(),
      }),
    ),
    digests: z.array(z.string()),
  });

  it("records the verified asset inventory of the snapshot", async () => {
    const { backupDir, error, stdout } = await capture({ orphan: true });

    expect(error).toBeUndefined();
    const report = assetReportSchema.parse(
      JSON.parse(
        await readFile(join(backupDir, "brain.db.asset-verify.json"), "utf8"),
      ),
    );
    expect(report).toEqual({
      references: 2,
      assets: 1,
      totalBytes: PNG.byteLength,
      orphanUploads: 1,
      verified: 1,
      failed: 0,
      failures: [],
      digests: [digest],
    });
    // The deploy log carries the counts, not only the file beside the snapshot.
    expect(stdout).toEqual([
      "ASSETS_REFERENCED=1",
      "ASSETS_VERIFIED=1",
      "ASSETS_FAILED=0",
    ]);
  });

  it("blocks the backup when a referenced asset's bytes do not match", async () => {
    const { backupDir, error, stdout, stderr } = await capture({
      corrupt: true,
    });

    expect(String(error)).toContain(
      "brain.db: asset verification failed: 1 of 1 referenced assets",
    );
    expect(await Bun.file(join(backupDir, "manifest.json")).exists()).toBe(
      false,
    );
    const report = assetReportSchema.parse(
      JSON.parse(
        await readFile(join(backupDir, "brain.db.asset-verify.json"), "utf8"),
      ),
    );
    expect(report).toMatchObject({
      assets: 1,
      verified: 0,
      failed: 1,
      failures: [
        {
          digest,
          entities: ["image/cover", "image/cover-copy"],
          reason: "chunks hash to a different digest",
        },
      ],
    });
    expect(stdout).toEqual([
      "ASSETS_REFERENCED=1",
      "ASSETS_VERIFIED=0",
      "ASSETS_FAILED=1",
    ]);
    expect(stderr).toEqual([
      `pre-deploy snapshot: asset failed: ${digest} (image/cover, image/cover-copy): chunks hash to a different digest`,
    ]);
  });

  it("reports every failed asset, not only the first", async () => {
    const { error, stderr } = await capture({ corrupt: true, missing: true });

    expect(String(error)).toContain("2 of 2 referenced assets");
    expect(stderr).toEqual([
      `pre-deploy snapshot: asset failed: ${digest} (image/cover, image/cover-copy): chunks hash to a different digest`,
      `pre-deploy snapshot: asset failed: ${MISSING} (image/lost): has no published asset`,
    ]);
  });

  it("passes a database from before staged asset storage", async () => {
    const { backupDir, error } = await capture({ assets: false });

    expect(error).toBeUndefined();
    const report = assetReportSchema.parse(
      JSON.parse(
        await readFile(join(backupDir, "brain.db.asset-verify.json"), "utf8"),
      ),
    );
    expect(report.references).toBe(0);
  });
});
