import { beforeEach, describe, expect, it } from "bun:test";
import { createTempDirSync } from "@brains/test-utils";
import { runProcess } from "@brains/utils/run-process";
import { z } from "@brains/utils/zod";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { renderPredeployBackupRemoteScript } from "../src/deploy-scripts/create-predeploy-backup";
import { healthWatchdogScript } from "../src/deploy-scripts/install-health-watchdog";
import { BRAIN_VOLUME_DIRECTORIES } from "../src/deploy-scripts/prepare-brain-volume";
import { parsePredeployBackupOutput } from "../src/deploy-scripts/predeploy-backup-report";
import { startHomeserverProcess } from "./homeserver-process";

// The copy is compared with GNU tar, and runs only on the Linux deploy host.
const LINUX = process.platform === "linux";

let root: string;
let server: string;
let containers: string;

const write = (path: string, text: string): void => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
};

const command = (name: string, body: string): void =>
  writeFileSync(join(root, "bin", name), `#!/usr/bin/env bash\n${body}\n`, {
    mode: 0o755,
  });

/** A container on the server: its status and what its health check says. */
function container(id: string, status: string, health = "none"): void {
  write(join(containers, id, "status"), status);
  write(join(containers, id, "health"), health);
  write(join(containers, id, "finished"), `2027-01-01T10:00:00Z ${id}\n`);
}

/** A homeserver that runs, and what it does when asked for a backup. */
async function homeserver(onBackup: string): Promise<void> {
  container("brain-matrix", "running");
  const pid = await startHomeserverProcess(onBackup);
  write(join(containers, "brain-matrix/pid"), String(pid));
}

const statusOf = (id: string): string =>
  readFileSync(join(containers, id, "status"), "utf8").trim();

/** What a brain that ran for a moment leaves, with a write still in the WAL. */
function brainFiles(): void {
  write(join(server, "brain.yaml"), "brain: brain\nmodel: no-key\n");
  write(join(server, "brain-state/brain.db"), "entities");
  write(join(server, "brain-state/brain.db-wal"), "the last note");
  write(join(server, "brain-runtime/auth/auth.db"), "passkeys");
  write(join(server, "brain-data/a note.md"), "# Note\n");
}

/** `docker` for containers that are directories, named by their ID. */
const FAKE_DOCKER = `#!/usr/bin/env bash
cd "$CONTAINERS"
echo "$*" | tr '\\n' ' ' | cut -c1-60 >>"$CALLS"
last="\${!#}"
case "$1" in
  ps)
    [ -z "\${DOCKER_DOWN:-}" ] || exit 1
    for id in *; do
      [ -d "$id" ] || continue
      case "$*" in
        *role=web*) [[ "$id" == web-* ]] || continue ;;
        *name=*) [[ "$*" == *"name=^$id\\$"* ]] || continue ;;
      esac
      case "$* $(cat "$id/status")" in
        *--all*|*running|*restarting) echo "$id" ;;
      esac
    done ;;
  inspect)
    for id in "$@"; do [ ! -d "$id" ] || break; done
    [ -d "$id" ] || exit 1
    case "$*" in
      *FinishedAt*) for id in *; do [ ! -f "$id/finished" ] || cat "$id/finished"; done ;;
      *State.Status*) cat "$id/status" ;;
      *State.Pid*) cat "$id/pid" ;;
      *State.Health*) cat "$id/health" ;;
      *json*) echo '{}' ;;
      *.Name*) echo "/brain-$id" ;;
      *) echo sha256:image ;;
    esac ;;
  image) echo image@sha256:digest ;;
  stop)
    echo exited >"$last/status"
    [ -z "\${COMES_BACK:-}" ] || echo running >"$last/status" ;;
  start) echo running >"$last/status" ;;
  cp)
    mkdir -p "$SCRATCH/package"
    id="\${2%%:*}"
    version="$(cat "$id/version" 2>/dev/null || echo 1.2.3)"
    printf '{ "version": "%s" }' "$version" >"$SCRATCH/package/package.json"
    tar -C "$SCRATCH/package" -cf - package.json ;;
  exec)
    if [ "$2" = kamal-proxy ]; then cat "$CONTAINERS/../proxy"; exit; fi
    if [ "$2" != -i ]; then
      case "$*" in *pkg.version*) printf 1.2.3; exit 0 ;; esac
      exit "\${READINESS:-0}"
    fi
    cat >/dev/null
    for arg in "$@"; do
      case "$arg" in BACKUP_DIR=*) dir="$BACKUPS/\${arg##*/}" ;; esac
    done
    printf '{\\n  "outcome": "verified"\\n}\\n' >"$dir/manifest.json" ;;
esac
`;

beforeEach(() => {
  root = createTempDirSync("predeploy-broken-");
  server = join(root, "opt");
  containers = join(root, "containers");
  mkdirSync(server);
  mkdirSync(containers);
  mkdirSync(join(root, "bin"));
  writeFileSync(join(root, "bin/docker"), FAKE_DOCKER, { mode: 0o755 });
  command("df", "echo Avail; echo 1000000000000000");
  // Two rounds of every wait: a hundred take longer than a test may.
  command("seq", "echo 1; echo 2");
});

async function backup(env: Record<string, string> = {}): Promise<{
  exitCode: number;
  stdout: string;
  stderr: string;
  /** Files of the snapshot this run made. */
  snapshot: string;
}> {
  const result = await runProcess(
    ["bash", "-s", "--", "mybrain", "abcdef0123456789", "brain", "3"],
    {
      stdin: renderPredeployBackupRemoteScript({ hostRoot: server }),
      env: {
        PATH: `${join(root, "bin")}:${process.env["PATH"] ?? ""}`,
        CONTAINERS: containers,
        CALLS: join(root, "calls"),
        SCRATCH: root,
        BACKUPS: join(server, "brain-state/backups"),
        BRAIN_WATCHDOG_LOCK_PATH: join(root, "watchdog.lock"),
        ...env,
      },
    },
  );
  const id = /^SNAPSHOT_ID=(.+)$/m.exec(result.stdout)?.[1] ?? "none";
  return {
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
    snapshot: join(server, "brain-state/backups", id),
  };
}

const calls = (): string[] =>
  readFileSync(join(root, "calls"), "utf8").split("\n");

const snapshots = (): string[] => {
  const directory = join(server, "brain-state/backups");
  return existsSync(directory)
    ? readdirSync(directory)
        .filter((name) => name.startsWith("predeploy-"))
        .sort()
    : [];
};

/** The brain's files as the snapshot holds them, by path. */
async function copied(snapshot: string): Promise<Record<string, string>> {
  const to = createTempDirSync("predeploy-copied-");
  const { exitCode } = await runProcess([
    "tar",
    "-C",
    to,
    "-xf",
    join(snapshot, "state.tar"),
  ]);
  expect(exitCode).toBe(0);
  return Object.fromEntries(
    readdirSync(to, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .map((path) => [path.slice(to.length + 1), readFileSync(path, "utf8")]),
  );
}

const files = {
  "brain-state/brain.db": "entities",
  "brain-state/brain.db-wal": "the last note",
  "brain-runtime/auth/auth.db": "passkeys",
  "brain-data/a note.md": "# Note\n",
};

describe.skipIf(!LINUX)("the predeploy backup of a brain that is down", () => {
  it("calls a server with only brain.yaml new: nothing ever started there", async () => {
    write(join(server, "brain.yaml"), "brain: brain\n");
    // Docker makes the mounted directories when it creates the container.
    mkdirSync(join(server, "brain-state"));
    container("web-first", "exited");

    expect(await backup()).toMatchObject({
      exitCode: 0,
      stdout: "pre-deploy snapshot: not applicable (new server)\n",
    });
  });

  it("copies what a failed first deploy left", async () => {
    brainFiles();
    container("web-first", "exited");

    const result = await backup();

    expect(result).toMatchObject({ exitCode: 0 });
    expect(parsePredeployBackupOutput(result.stdout)).toMatchObject({
      applicable: true,
      sourceVersion: "1.2.3",
      verification: "passed",
    });
    expect(await copied(result.snapshot)).toEqual(files);
    expect(readFileSync(join(result.snapshot, "brain.yaml"), "utf8")).toContain(
      "no-key",
    );
    expect(result.stderr).toContain(
      "pre-deploy snapshot: no brain runs here; its files were copied as they are",
    );
    // Kamal stopped it, so it stays stopped.
    expect(statusOf("web-first")).toBe("exited");
    const check = await runProcess(
      ["sha256sum", "--check", "--strict", "manifest.sha256"],
      { cwd: result.snapshot },
    );
    expect(check.exitCode).toBe(0);
    const manifest = z
      .looseObject({ outcome: z.string(), method: z.string() })
      .parse(
        JSON.parse(
          readFileSync(join(result.snapshot, "manifest.json"), "utf8"),
        ),
      );
    expect(manifest).toMatchObject({
      outcome: "verified",
      method: "cold",
      stateArchive: "state.tar",
      directories: ["brain-data", "brain-runtime", "brain-state"],
    });
  });

  it("names the version that ran last, not a newer one that did not start", async () => {
    brainFiles();
    const stoppedAt = (id: string, time: string, version: string): void => {
      container(id, "exited");
      write(join(containers, id, "finished"), `${time} ${id}\n`);
      write(join(containers, id, "version"), version);
    };
    stoppedAt("web-a-newer", "2027-01-01T10:06:20.5Z", "2.0.0");
    stoppedAt("web-old", "2027-01-01T10:06:50.1Z", "1.9.0");

    const result = await backup();

    expect(parsePredeployBackupOutput(result.stdout)).toMatchObject({
      sourceVersion: "1.9.0",
    });
    expect(
      readFileSync(join(result.snapshot, "container-id.txt"), "utf8"),
    ).toBe("web-old\n");
  });

  it("copies files whose container is gone", async () => {
    brainFiles();

    const result = await backup();

    expect(result).toMatchObject({ exitCode: 0 });
    expect(parsePredeployBackupOutput(result.stdout)).toMatchObject({
      sourceVersion: "unknown",
    });
    expect(await copied(result.snapshot)).toEqual(files);
  });

  it.each([
    ["running", "unhealthy"],
    ["restarting", "unhealthy"],
  ])(
    "stops a brain that is %s and %s, copies its files and starts it again",
    async (status, health) => {
      brainFiles();
      container("web-brain", status, health);

      const result = await backup();

      expect(result).toMatchObject({ exitCode: 0 });
      expect(await copied(result.snapshot)).toEqual(files);
      expect(result.stderr).toContain(
        `pre-deploy snapshot: the brain here is ${status} and ${health}; it was stopped while its files were copied as they are`,
      );
      const steps = calls().filter((call) => /^(stop|start) /.test(call));
      expect(steps.map((call) => call.trim())).toEqual([
        "stop --time 30 web-brain",
        "start web-brain",
      ]);
      expect(statusOf("web-brain")).toBe("running");
    },
  );

  it("does the same for a brain that runs but is not ready", async () => {
    brainFiles();
    container("web-brain", "running", "healthy");

    const result = await backup({ READINESS: "3" });

    expect(result).toMatchObject({ exitCode: 0 });
    expect(await copied(result.snapshot)).toEqual(files);
    expect(statusOf("web-brain")).toBe("running");
  });

  it("waits for a brain that is starting, and stops one that never gets there", async () => {
    brainFiles();
    container("web-brain", "running", "starting");
    command("sleep", `echo unhealthy >"${containers}/web-brain/health"`);
    const first = await backup();
    expect(first.stderr).toContain("running and unhealthy");
    rmSync(first.snapshot, { recursive: true });

    container("web-brain", "running", "starting");
    command("sleep", "exit 0");
    expect((await backup()).stderr).toContain("running and starting");
  });

  it("still refuses a healthy brain with work in its queue, and leaves it running", async () => {
    brainFiles();
    container("web-brain", "running", "healthy");

    expect((await backup({ READINESS: "1" })).exitCode).toBe(1);
    expect(snapshots()).toEqual([]);
    expect(calls().some((call) => call.startsWith("stop"))).toBe(false);
  });

  it("keeps a brain that could not be copied: refuses, and starts it again", async () => {
    brainFiles();
    container("web-brain", "running", "unhealthy");
    command("tar", "exit 2");

    expect((await backup()).exitCode).not.toBe(0);
    expect(statusOf("web-brain")).toBe("running");
    expect(snapshots()).toEqual([]);
  });

  it("refuses before it stops anything when the copy does not fit", async () => {
    brainFiles();
    container("web-brain", "running", "unhealthy");
    command("df", "echo Avail; echo 1000");

    expect(await backup()).toMatchObject({
      exitCode: 1,
      stderr: "pre-deploy snapshot: insufficient disk\n",
    });
    expect(calls().some((call) => call.startsWith("stop"))).toBe(false);
  });

  it("refuses files a brain wrote to while they were copied", async () => {
    brainFiles();
    container("web-brain", "running", "unhealthy");

    const result = await backup({ COMES_BACK: "1" });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      "pre-deploy snapshot: a brain started while its files were copied",
    );
    expect(snapshots()).toEqual([]);
  });

  describe("with two brains running, as after a deploy that was cut off", () => {
    beforeEach(() => {
      brainFiles();
      container("web-1aaaaaaa", "running", "healthy");
      container("web-2bbbbbbb", "running", "healthy");
    });

    /** What `kamal-proxy list` prints, colors and all. */
    const proxySendsTo = (id: string): void =>
      write(
        join(root, "proxy"),
        `\u001B[1;34mbrain-web\u001B[0m  \u001B[mexample.com\u001B[0m  \u001B[m${id}:8080\u001B[0m  \u001B[mrunning\u001B[0m\n`,
      );

    it.each([
      ["web-1aaaaaaa", "web-2bbbbbbb"],
      ["web-2bbbbbbb", "web-1aaaaaaa"],
    ])(
      "names the one to stop: with visitors on %s, it is %s",
      async (visited, idle) => {
        proxySendsTo(visited);

        const { exitCode, stderr } = await backup();

        expect(exitCode).toBe(1);
        expect(stderr).toBe(
          `pre-deploy snapshot: 2 brains run on this server, as after a deploy that was cut off
Visitors reach brain-${visited}. Nothing sends them to brain-${idle}.
If no other deploy is running, stop that one on the server and deploy again: docker stop --time 30 brain-${idle}
`,
        );
        expect(snapshots()).toEqual([]);
        expect(calls().some((call) => call.startsWith("stop"))).toBe(false);
      },
    );

    it("does not guess when the proxy names neither", async () => {
      const { exitCode, stderr } = await backup();

      expect(exitCode).toBe(1);
      expect(stderr).toBe(
        `pre-deploy snapshot: 2 brains run on this server, as after a deploy that was cut off
The proxy does not say which of them visitors reach: brain-web-1aaaaaaa, brain-web-2bbbbbbb.
If no other deploy is running, stop one of them on the server with docker stop --time 30 <name>, and deploy again: that replaces the other.
`,
      );
    });
  });

  it("refuses when Docker does not say whether a brain runs", async () => {
    brainFiles();

    expect(await backup({ DOCKER_DOWN: "1" })).toMatchObject({ exitCode: 1 });
    expect(snapshots()).toEqual([]);
  });

  it("keeps the last snapshot of a healthy brain, however often a repair is tried", async () => {
    brainFiles();
    container("web-brain", "running", "unhealthy");
    const earlier = (day: string, manifest: string): string => {
      const name = `predeploy-mybrain-aaaaaaaaaaaa-202001${day}T000000Z`;
      const directory = join(server, "brain-state/backups", name);
      write(join(directory, "manifest.json"), manifest);
      write(join(directory, "manifest.sha256"), "");
      return name;
    };
    const live = '{\n  "outcome": "verified"\n}\n';
    const cold = '{\n  "outcome": "verified",\n  "method": "cold"\n}\n';
    earlier("01", live);
    const healthy = earlier("02", live);
    earlier("03", cold);
    const latest = earlier("04", cold);

    const result = await backup();

    expect(snapshots()).toEqual(
      [healthy, latest, String(result.snapshot.split("/").at(-1))].sort(),
    );
  });
});

describe.skipIf(!LINUX)("its homeserver, when the brain is down", () => {
  beforeEach(() => {
    brainFiles();
    container("web-first", "exited");
  });

  it("is not waited for before the brain wrote it a configuration", async () => {
    // It starts first, and restarts until the configuration is there.
    mkdirSync(join(server, "brain-matrix"));
    container("brain-matrix", "restarting");

    const result = await backup();

    expect(result).toMatchObject({ exitCode: 0 });
    expect(await copied(result.snapshot)).toEqual(files);
  });

  it("is copied with the brain when it does not run either", async () => {
    write(join(server, "brain-matrix/db/CURRENT"), "MANIFEST-000005\n");
    write(join(server, "brain-matrix/backup/meta/1"), "older");
    container("brain-matrix", "restarting");

    const result = await backup();

    expect(result).toMatchObject({ exitCode: 0 });
    expect(await copied(result.snapshot)).toEqual({
      ...files,
      "brain-matrix/db/CURRENT": "MANIFEST-000005\n",
    });
    expect(statusOf("brain-matrix")).toBe("running");
  });

  it("is copied with the brain when it runs but makes no backup", async () => {
    write(join(server, "brain-matrix/db/CURRENT"), "MANIFEST-000005\n");
    await homeserver("true");
    command("sleep", "");

    const result = await backup();

    expect(result).toMatchObject({ exitCode: 0 });
    expect(await copied(result.snapshot)).toEqual({
      ...files,
      "brain-matrix/db/CURRENT": "MANIFEST-000005\n",
    });
    expect(statusOf("brain-matrix")).toBe("running");
  });

  it("backs itself up, and is never stopped, while it runs", async () => {
    write(join(server, "brain-matrix/db/CURRENT"), "MANIFEST-000005\n");
    write(join(server, "brain-matrix/backup/meta/1"), "older");
    await homeserver(`touch "${server}/brain-matrix/backup/meta/2"`);
    // Every round, with a moment for each second: the backup comes.
    command("seq", `exec ${Bun.which("seq")} "$@"`);
    command("sleep", `exec ${Bun.which("sleep")} 0.02`);

    const result = await backup();

    expect(result).toMatchObject({ exitCode: 0 });
    expect(await copied(result.snapshot)).toEqual(files);
    expect(existsSync(join(server, "brain-matrix/backup/meta/2"))).toBe(true);
    expect(calls().some((call) => call.startsWith("stop"))).toBe(false);
  });
});

it("copies what a volume move moves, and waits on the lock the watchdog takes", () => {
  const script = renderPredeployBackupRemoteScript();
  expect(script).toContain(`(${BRAIN_VOLUME_DIRECTORIES.join(" ")})`);
  const lock = /BRAIN_WATCHDOG_LOCK_PATH:-[^}]+/;
  expect(lock.exec(script)?.[0]).toBe(
    lock.exec(healthWatchdogScript)?.[0] ?? "no lock",
  );
});

it.skipIf(!LINUX)("takes no cold copy of a healthy brain", async () => {
  brainFiles();
  [
    "brain-jobs.db",
    "conversations.db",
    "embeddings.db",
    "runtime-state.db",
  ].forEach((name) => write(join(server, "brain-state", name), "db"));
  container("web-brain", "running", "healthy");

  const result = await backup();

  expect(result).toMatchObject({ exitCode: 0 });
  expect(existsSync(join(result.snapshot, "state.tar"))).toBe(false);
  expect(calls().some((call) => call.startsWith("stop"))).toBe(false);
  rmSync(result.snapshot, { recursive: true });
});
