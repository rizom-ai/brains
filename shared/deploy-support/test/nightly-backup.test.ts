import { beforeEach, expect, test } from "bun:test";
import { createTempDirSync } from "@brains/test-utils";
import { runProcess } from "@brains/utils/run-process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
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
