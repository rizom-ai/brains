import { beforeEach, describe, expect, test } from "bun:test";
import { createTempDirSync } from "@brains/test-utils";
import { runProcess } from "@brains/utils/run-process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { renderPredeployBackupRemoteScript } from "../src/deploy-scripts/create-predeploy-backup";
import {
  placeRestoredBrain,
  renderPlaceRestoredBrainScript,
} from "../src/deploy-scripts/place-restored-brain";

let root: string;
let restored: string;
let server: string;
let instance: string;

const write = (path: string, text: string): void => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
};
const point = "1b4e28ba-2fa1-11d2-883f-0016d3cca427";
const manifest = (version: string): string =>
  JSON.stringify({ dependencies: { "@rizom/brain": version } });
const command = (name: string, body: string): void =>
  writeFileSync(join(root, "bin", name), `#!/usr/bin/env bash\n${body}\n`, {
    mode: 0o755,
  });

/** A brain as `brain restore` and `brain recovery approve` leave it. */
beforeEach(() => {
  root = createTempDirSync("place-restored-brain-");
  restored = join(root, "restored");
  server = join(root, "opt");
  instance = join(root, "instance");
  mkdirSync(join(root, "bin"));
  mkdirSync(server);
  // The "server" is this machine, as root and without containers.
  command("ssh", 'exec bash -c "${!#}"');
  command("id", "echo 0");
  command("docker", "exit 0");
  write(join(instance, "package.json"), manifest("1.2.3"));
  write(join(restored, "package.json"), manifest("1.2.3"));
  write(join(restored, "brain.yaml"), "brain: brain\n");
  write(
    join(restored, "recovery-point.json"),
    JSON.stringify({ snapshotId: point }),
  );
  write(join(restored, "data/brain.db"), "entities");
  write(join(restored, "data/runtime-state.db"), "state");
  write(join(restored, "data/auth/auth.db"), "passkeys");
  write(join(restored, "brain-data/a note.md"), "# Note\n");
  write(join(restored, "brain-data/.git/HEAD"), "ref: refs/heads/main\n");
  mkdirSync(join(restored, "brain-data/.git/refs/tags"), { recursive: true });
});

const place = (): Promise<void> =>
  placeRestoredBrain({
    env: {
      ...process.env,
      PATH: `${join(root, "bin")}:${process.env["PATH"] ?? ""}`,
      RESTORED_BRAIN: restored,
      BRAIN_SSH_CONFIG: join(root, "ssh_config"),
      SERVER_IP: "192.0.2.1",
    },
    instanceDir: instance,
    hostRoot: server,
  });
const files = (directory: string): string[] =>
  readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      join(entry.parentPath, entry.name).slice(directory.length + 1),
    )
    .sort();

test.each([0o755, 0o750])(
  "places only the mounted files and preserves the directory mode (%i)",
  async (mode) => {
    // A volume prepared before: the directories exist, brain.yaml is a link.
    const state = join(server, "brain-state");
    mkdirSync(state);
    // mkdir applies the runner's umask; set the mode the restore must preserve.
    chmodSync(state, mode);
    symlinkSync(join(root, "nowhere/brain.yaml"), join(server, "brain.yaml"));
    await place();
    expect(files(server)).toEqual([
      "brain-data/.git/HEAD",
      "brain-data/a note.md",
      "brain-runtime/auth/auth.db",
      "brain-state/backups/restored.sha256",
      "brain-state/brain.db",
      "brain-state/runtime-state.db",
    ]);
    expect(
      readFileSync(join(server, "brain-runtime/auth/auth.db"), "utf8"),
    ).toBe("passkeys");
    // Git refuses a checkout without its empty directories.
    expect(existsSync(join(server, "brain-data/.git/refs/tags"))).toBe(true);
    expect(statSync(state).mode & 0o777).toBe(mode);
  },
);

test("places the homeserver where it is mounted, its secrets readable by root alone", async () => {
  write(join(restored, "matrix/tuwunel.toml"), "secrets");
  chmodSync(join(restored, "matrix/tuwunel.toml"), 0o600);
  write(join(restored, "matrix/db/CURRENT"), "MANIFEST-000005\n");
  write(join(restored, "matrix/db/media/AbC_1-"), "photo");
  await place();
  expect(files(join(server, "brain-matrix"))).toEqual([
    "db/CURRENT",
    "db/media/AbC_1-",
    "tuwunel.toml",
  ]);
  const placed = join(server, "brain-matrix/tuwunel.toml");
  expect(statSync(placed).mode & 0o777).toBe(0o600);
});

describe("the predeploy backup on a restored server", () => {
  const predeploy = (): ReturnType<typeof runProcess> =>
    runProcess(["bash", "-s", "--", "mybrain", "v2", "brain", "5"], {
      stdin: renderPredeployBackupRemoteScript({ hostRoot: server }),
      env: { PATH: `${join(root, "bin")}:${process.env["PATH"] ?? ""}` },
    });
  /** The file as the copy this run makes holds it. */
  const copied = async (path: string): Promise<string> => {
    const result = await predeploy();
    const backup = /^BACKUP=(.+)$/m.exec(result.stdout)?.[1] ?? "none";
    const held = await runProcess([
      "tar",
      "-xOf",
      join(backup, "state.tar"),
      path,
    ]);
    rmSync(backup, { recursive: true, force: true });
    return held.stdout;
  };

  test("has nothing to capture before the first deploy, however often it is tried", async () => {
    write(join(restored, "matrix/db/CURRENT"), "MANIFEST-000005\n");
    await place();
    // An earlier deploy that failed before the brain started got this far,
    // and its homeserver, which starts first, wrote to its own database.
    write(join(server, "brain-matrix/db/000006.log"), "started");
    write(join(server, "brain-matrix/db/CURRENT"), "MANIFEST-000007\n");
    write(join(server, "brain.yaml"), "brain: brain\n");
    mkdirSync(join(server, "brain-dist"));
    const [first, second] = [await predeploy(), await predeploy()];
    expect([first.exitCode, second.exitCode]).toEqual([0, 0]);
    expect(first.stdout).toBe(
      `pre-deploy snapshot: not applicable (restored from ${point})\n`,
    );
  });

  test("knows notes whose names hold a colon or a backslash for what was placed", async () => {
    const names = ["2026: Q1 plan.md", "a\\b.md", "\\start.md"];
    for (const name of names) write(join(restored, "brain-data", name), name);
    await place();
    for (const name of names)
      expect(readFileSync(join(server, "brain-data", name), "utf8")).toBe(name);
    mkdirSync(join(server, "brain-dist"));
    expect((await predeploy()).stdout).toBe(
      `pre-deploy snapshot: not applicable (restored from ${point})\n`,
    );
  });

  test("copies placed content that holds a link, which stays one", async () => {
    symlinkSync("brain-data/a note.md", join(restored, "brain-data/alias.md"));
    await place();
    expect(readlinkSync(join(server, "brain-data/alias.md"))).toBe(
      "brain-data/a note.md",
    );
    expect(await copied("brain-state/brain.db")).toBe("entities");
  });

  test.each([
    ["a changed file", "brain-state/brain.db", "entities, and more"],
    ["an added file", "brain-data/written since.md", "new"],
    ["a database in use", "brain-state/brain.db-wal", "wal"],
  ])(
    "copies data that is not what was placed: %s",
    async (_name, path, text) => {
      await place();
      write(join(server, path), text);
      expect(await copied(path)).toBe(text);
    },
  );

  test("copies data a brain ran on, data with a file missing, and data no restore recorded", async () => {
    await place();
    write(join(server, "brain-dist/index.html"), "built");
    expect(await copied("brain-state/brain.db")).toBe("entities");
    rmSync(join(server, "brain-dist"), { recursive: true });
    rmSync(join(server, "brain-data/a note.md"));
    expect(await copied("brain-state/brain.db")).toBe("entities");
    rmSync(join(server, "brain-state/backups/restored.sha256"));
    expect(await copied("brain-state/brain.db")).toBe("entities");
  });

  test("forgets the record once a brain runs", async () => {
    await place();
    command(
      "docker",
      `case "$*" in
  ps*) echo runtime ;;
  *State.Status*) echo running ;;
  *State.Health*) echo healthy ;;
  *) exit 1 ;;
esac`,
    );
    // It stops at the capture, which this fake runtime does not answer.
    expect((await predeploy()).exitCode).toBe(1);
    expect(
      existsSync(join(server, "brain-state/backups/restored.sha256")),
    ).toBe(false);
  });
});

test("refuses a restored brain still on recovery hold", async () => {
  write(join(restored, "data/restore-hold.json"), "{}");
  await expect(place()).rejects.toThrow("brain recovery approve");
  expect(files(server)).toEqual([]);
});

test("refuses a repository that deploys another version", async () => {
  write(join(instance, "package.json"), manifest("1.3.0"));
  await expect(place()).rejects.toThrow("1.2.3");
});

test("refuses a directory that is not a whole restored brain", async () => {
  rmSync(join(restored, "data/auth"), { recursive: true });
  await expect(place()).rejects.toThrow("data/auth/auth.db");
});

test("refuses a server that already holds a brain", async () => {
  write(join(server, "brain-data/kept.md"), "kept");
  await expect(place()).rejects.toThrow("exit 1");
  expect(files(server)).toEqual(["brain-data/kept.md"]);

  rmSync(join(server, "brain-data"), { recursive: true });
  command("docker", "echo a1b2c3");
  await expect(place()).rejects.toThrow("exit 1");
  expect(files(server)).toEqual([]);
});

test("leaves nothing behind when a file did not arrive whole", async () => {
  // The transfer loses the end of one file.
  command(
    "tar",
    `if [ "$1" = --extract ]; then
  /usr/bin/env -S PATH="\${PATH#*:}" tar "$@" && printf broken > '${server}/brain-state/brain.db'
else
  exec /usr/bin/env -S PATH="\${PATH#*:}" tar "$@"
fi`,
  );
  await expect(place()).rejects.toThrow("exit 1");
  expect(files(server)).toEqual([]);
});

test("renders a script bash accepts", async () => {
  const result = await runProcess(["bash", "-n"], {
    stdin: renderPlaceRestoredBrainScript(),
  });
  expect(result.exitCode).toBe(0);
});
