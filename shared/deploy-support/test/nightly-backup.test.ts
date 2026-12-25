import { beforeEach, expect, test } from "bun:test";
import { createTempDirSync } from "@brains/test-utils";
import { runProcess } from "@brains/utils/run-process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  buildNightlyBackupInstallScript,
  nightlyBackupScript,
  nightlyBackupServiceUnit,
  nightlyBackupTimerUnit,
} from "../src/deploy-scripts/install-nightly-backup";

const settings = {
  BRAIN_DOMAIN: "brain.example.org",
  BRAIN_BACKUP_KEY: "backup-key-value",
  BRAIN_ENCRYPTION_KEY: "encryption-key-value",
  BRAIN_BACKUP_S3_ENDPOINT: "https://account.eu.r2.cloudflarestorage.com",
  BRAIN_BACKUP_S3_BUCKET: "bucket",
  BRAIN_BACKUP_S3_ACCESS_KEY_ID: "access-id",
  BRAIN_BACKUP_S3_SECRET_ACCESS_KEY: "secret-value",
};
let root: string;
let store: string;

/** Docker as the script sees it; a capture writes a point into the store. */
const docker = `#!/usr/bin/env bash
printf '%s\\n' "$*" >>"$FAKE/calls"
case "$1" in
  ps) [ -e "$FAKE/no-brain" ] || printf 'new\\nold\\n' ;;
  inspect) echo "sha256:image-of-\${!#}" ;;
  run)
    case "$*" in
      *" backup --live "*)
        [ ! -e "$FAKE/capture-fails" ] || exit 1
        [ ! -e "$FAKE/no-new-point" ] || exit 0
        if [ -e "$FAKE/reorder" ]; then
          touch "$BRAIN_BACKUP_VOLUME/points/$(cat "$FAKE/reorder")"
          exit 0
        fi
        id="$(printf '%08x-0000-4000-8000-000000000000' "$((RANDOM + 65536))")"
        mkdir "$BRAIN_BACKUP_VOLUME/points/$id" ;;
      *" backup upload "*) [ ! -e "$FAKE/upload-fails" ] || exit 1 ;;
    esac ;;
esac
`;

beforeEach(() => {
  root = createTempDirSync("brain-nightly-test-");
  store = join(root, "volume/points");
  mkdirSync(join(root, "bin"));
  mkdirSync(join(root, "volume/brain"), { recursive: true });
  mkdirSync(join(root, "config"));
  writeFileSync(join(root, "config/domain"), "brain.example.org\n");
  writeFileSync(join(root, "bin/docker"), docker, { mode: 0o755 });
  // macOS has no flock(1), and no test here holds the lock.
  writeFileSync(join(root, "bin/flock"), "#!/usr/bin/env bash\n", {
    mode: 0o755,
  });
});

const run = async (): Promise<{ exitCode: number; output: string }> => {
  const result = await runProcess(["bash"], {
    stdin: nightlyBackupScript,
    env: {
      ...process.env,
      PATH: `${join(root, "bin")}:${process.env["PATH"] ?? ""}`,
      FAKE: root,
      BRAIN_BACKUP_VOLUME: join(root, "volume"),
      BRAIN_BACKUP_CONFIG: join(root, "config"),
      BRAIN_BACKUP_STATE: join(root, "state"),
      BRAIN_BACKUP_LOCK: join(root, "lock"),
    },
  });
  return {
    exitCode: result.exitCode,
    output: result.stdout + result.stderr,
  };
};
const calls = (text: string): string[] =>
  existsSync(join(root, "calls"))
    ? readFileSync(join(root, "calls"), "utf8")
        .split("\n")
        .filter((line) => line.includes(text))
    : [];
const flag = (name: string): void => writeFileSync(join(root, name), "");
const age = (path: string, hours: number): void => {
  const then = Date.now() / 1000 - hours * 3600;
  utimesSync(path, then, then);
};
const point = (id: string, hours: number): void => {
  mkdirSync(join(store, id), { recursive: true });
  age(join(store, id), hours);
};
const old = (n: number): string => `0000000${n}-0000-4000-8000-000000000000`;

test("captures without a network, then uploads that point", async () => {
  expect((await run()).exitCode).toBe(0);
  const [id] = readdirSync(store);
  const [capture = ""] = calls(" backup --live ");
  const [upload = ""] = calls(" backup upload ");
  expect(capture).toContain("--network none");
  expect(capture).toContain("--domain brain.example.org");
  expect(capture).not.toContain("bucket.env");
  expect(upload).toContain(`backup upload ${id} `);
  expect(upload).toContain("bucket.env");
  // The newest container's image: during a deploy two are running.
  expect(capture).toContain("sha256:image-of-new");
});

const markerPath = (): string =>
  join(root, "volume/brain/brain-state/backups/nightly-backup.json");

test("tells the brain when the newest uploaded point was captured", async () => {
  expect((await run()).exitCode).toBe(0);
  const [id = ""] = readdirSync(store);
  const marker = JSON.parse(readFileSync(markerPath(), "utf8"));
  const captured = Math.floor(statSync(join(store, id)).mtimeMs / 1000) * 1000;
  expect(Date.parse(marker.capturedAt)).toBe(captured);
});

test("a failed night leaves the brain with the last point that was stored", async () => {
  mkdirSync(join(root, "volume/brain/brain-state/backups"), {
    recursive: true,
  });
  const before = '{"capturedAt":"2026-12-01T01:00:00Z"}\n';
  writeFileSync(markerPath(), before);
  flag("upload-fails");
  expect((await run()).exitCode).toBe(1);
  expect(readFileSync(markerPath(), "utf8")).toBe(before);
});

test("the watchdog cannot take a long upload for a stuck brain", async () => {
  await run();
  const runs = calls("run ");
  expect(runs).toHaveLength(2);
  for (const call of runs) expect(call).toContain("--no-healthcheck");
});

test("a retry uploads the captured point, without a second capture", async () => {
  flag("upload-fails");
  const failed = await run();
  expect(failed.exitCode).toBe(1);
  expect(failed.output).toContain("the upload failed");
  const kept = readdirSync(store);
  writeFileSync(
    join(root, "bin/docker"),
    docker.replace('[ ! -e "$FAKE/upload-fails" ] || exit 1', "true"),
  );
  expect((await run()).exitCode).toBe(0);
  expect(readdirSync(store)).toEqual(kept);
  expect(calls(" backup --live ")).toHaveLength(1);
  // Uploaded already: a third run has nothing to do.
  expect((await run()).exitCode).toBe(0);
  expect(calls(" backup upload ")).toHaveLength(2);
});

test("keeps the newest point after an upload", async () => {
  point(old(1), 48);
  point(old(2), 24);
  expect((await run()).exitCode).toBe(0);
  expect(readdirSync(store)).toHaveLength(1);
  expect(readdirSync(store)).not.toContain(old(2));
});

test("keeps at most three points while uploads fail", async () => {
  for (const n of [1, 2, 3, 4]) point(old(n), 24 * (6 - n));
  flag("upload-fails");
  expect((await run()).exitCode).toBe(1);
  const kept = readdirSync(store);
  expect(kept).toHaveLength(3);
  expect(kept).toContain(old(4));
  expect(kept).not.toContain(old(1));
});

test("a failed capture deletes nothing and uploads nothing", async () => {
  point(old(1), 24);
  flag("capture-fails");
  const result = await run();
  expect(result.exitCode).toBe(1);
  expect(result.output).toContain("the capture failed");
  expect(readdirSync(store)).toEqual([old(1)]);
  expect(calls(" backup upload ")).toEqual([]);
});

test("a capture that left no new recovery point cannot claim yesterday's upload", async () => {
  point(old(1), 48);
  point(old(2), 24);
  mkdirSync(join(root, "state"));
  writeFileSync(join(root, "state/uploaded"), old(2));
  flag("no-new-point");
  const result = await run();
  expect(result.exitCode).toBe(1);
  expect(result.output).not.toContain("stored off this server");
  expect(calls(" backup upload ")).toEqual([]);
  expect(readdirSync(store).sort()).toEqual([old(1), old(2)]);
});

test("reordering old points is not a capture and does not trigger retention", async () => {
  // More than the three points retained after a successful capture.
  const existing = [old(1), old(2), old(3), old(4)];
  for (const [index, id] of existing.entries()) point(id, 24 * (4 - index));
  writeFileSync(join(root, "reorder"), old(1));
  const result = await run();
  expect(result.exitCode).toBe(1);
  expect(result.output).toContain("no new recovery point");
  const retry = await run();
  expect(retry.exitCode).toBe(1);
  expect(retry.output).not.toContain("stored off this server");
  expect(calls(" backup --live ")).toHaveLength(2);
  expect(calls(" backup upload ")).toEqual([]);
  expect(readdirSync(store).sort()).toEqual(existing);
});

test("recaptures after interruption, then retries only the verified point's upload", async () => {
  point(old(1), 1);
  mkdirSync(join(root, "state"));
  flag("state/capturing");
  flag("upload-fails");
  expect((await run()).exitCode).toBe(1);
  expect(existsSync(join(root, "state/capturing"))).toBe(false);
  const first = calls(" backup upload ");
  expect(first).toHaveLength(1);
  expect(first[0]).not.toContain(old(1));
  expect((await run()).exitCode).toBe(1);
  expect(calls(" backup --live ")).toHaveLength(1);
  expect(calls(" backup upload ")).toEqual([...first, ...first]);
});

test("cannot rely on a partial pre-capture listing", async () => {
  point(old(1), 24);
  writeFileSync(
    join(root, "bin/ls"),
    `#!/usr/bin/env bash\necho '${old(1)}'\nexit 2\n`,
    { mode: 0o755 },
  );
  expect((await run()).exitCode).not.toBe(0);
  expect(calls("run ")).toEqual([]);
  expect(readdirSync(store)).toEqual([old(1)]);
});

test("cannot skip a capture if the latest point's age is unknown", async () => {
  point(old(1), 24);
  writeFileSync(
    join(root, "bin/find"),
    `#!/usr/bin/env bash
case "$1" in */points/*) exit 1 ;; esac
`,
    { mode: 0o755 },
  );
  const result = await run();
  expect(result.exitCode).not.toBe(0);
  expect(calls("run ")).toEqual([]);
  expect(readdirSync(store)).toEqual([old(1)]);
});

test("a lock error fails the job rather than reporting a competing backup", async () => {
  writeFileSync(join(root, "bin/flock"), "#!/usr/bin/env bash\nexit 74\n");
  const result = await run();
  expect(result.exitCode).not.toBe(0);
  expect(result.output).not.toContain("another one is running");
  expect(calls("run ")).toEqual([]);
});

test("a competing backup still skips this run", async () => {
  writeFileSync(
    join(root, "bin/flock"),
    `#!/usr/bin/env bash
while [ "$#" -gt 0 ]; do
  if [ "$1" = -E ]; then exit "$2"; fi
  shift
done
exit 1
`,
  );
  const result = await run();
  expect(result.exitCode).toBe(0);
  expect(result.output).toContain("another one is running");
  expect(calls("run ")).toEqual([]);
});

test("stops when no brain is running", async () => {
  flag("no-brain");
  expect((await run()).output).toContain("no running brain");
  expect(calls("run ")).toEqual([]);
});

test("removes unencrypted leftovers of a killed run, not a fresh one", async () => {
  const stale = join(root, "volume/.brain-stage-old");
  const fresh = join(root, "volume/.brain-stage-new");
  mkdirSync(stale);
  mkdirSync(fresh);
  age(stale, 48);
  await run();
  expect(existsSync(stale)).toBe(false);
  expect(existsSync(fresh)).toBe(true);
});

test("installs valid shell and keeps keys out of the units", async () => {
  const script = buildNightlyBackupInstallScript(settings);
  for (const shell of [script, nightlyBackupScript])
    expect((await runProcess(["bash", "-n"], { stdin: shell })).exitCode).toBe(
      0,
    );
  const visible =
    nightlyBackupScript + nightlyBackupServiceUnit + nightlyBackupTimerUnit;
  expect(visible).not.toContain("secret-value");
  expect(script).toContain(
    "chmod 0600 '/etc/brains-nightly-backup/keys.env.new'",
  );
  expect(script).toContain("enable --now brains-nightly-backup.timer");
});

test("refuses a brain with Matrix, which no capture supports", async () => {
  expect(() =>
    buildNightlyBackupInstallScript({ ...settings, MATRIX_ENABLED: "true" }),
  ).toThrow("Matrix");
  // Run by hand there is no MATRIX_ENABLED: the server's own files decide,
  // before anything is written.
  const script = buildNightlyBackupInstallScript(settings);
  const refusal = script.indexOf(
    "ls -A '/opt/brain-volume/brain/brain-matrix'",
  );
  expect(refusal).toBeGreaterThan(-1);
  expect(refusal).toBeLessThan(script.indexOf("mkdir -p"));
});

test("passes the optional S3 region only to the uploader and leaves R2 on its default", () => {
  const files = (region?: string): string[] => {
    const script = buildNightlyBackupInstallScript({
      ...settings,
      BRAIN_BACKUP_S3_REGION: region,
    });
    return Array.from(
      script.matchAll(/'([A-Za-z0-9+/=]+)' \| base64 --decode/g),
      (match) => Buffer.from(match[1] ?? "", "base64").toString(),
    );
  };
  expect(files().some((file) => file.includes("BRAIN_BACKUP_S3_REGION="))).toBe(
    false,
  );
  const regional = files("eu-west-1").filter((file) =>
    file.includes("BRAIN_BACKUP_S3_REGION="),
  );
  expect(regional).toHaveLength(1);
  expect(regional[0]).toContain("BRAIN_BACKUP_S3_REGION=eu-west-1\n");
  expect(regional[0]).toContain("BRAIN_BACKUP_S3_BUCKET=bucket\n");
  expect(() => files("eu-west-1\nEXTRA=1")).toThrow(
    "BRAIN_BACKUP_S3_REGION must be one line",
  );
});

test("names a missing or broken setting, never its value", () => {
  for (const name of Object.keys(settings))
    expect(() =>
      buildNightlyBackupInstallScript({ ...settings, [name]: "" }),
    ).toThrow(name);
  expect(() =>
    buildNightlyBackupInstallScript({
      ...settings,
      BRAIN_BACKUP_KEY: "do-not-print\nX=1",
    }),
  ).toThrow("BRAIN_BACKUP_KEY must be one line");
});
