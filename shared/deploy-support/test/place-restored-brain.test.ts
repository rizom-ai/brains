import { beforeEach, expect, test } from "bun:test";
import { createTempDirSync } from "@brains/test-utils";
import { runProcess } from "@brains/utils/run-process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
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

test("puts every file where the deploy mounts it, and nothing else", async () => {
  // A volume prepared before: the directories exist, brain.yaml is a link.
  mkdirSync(join(server, "brain-state"), { mode: 0o755 });
  symlinkSync(join(root, "nowhere/brain.yaml"), join(server, "brain.yaml"));
  await place();
  expect(files(server)).toEqual([
    "brain-data/.git/HEAD",
    "brain-data/a note.md",
    "brain-runtime/auth/auth.db",
    "brain-state/brain.db",
    "brain-state/runtime-state.db",
  ]);
  expect(readFileSync(join(server, "brain-runtime/auth/auth.db"), "utf8")).toBe(
    "passkeys",
  );
  // Git refuses a checkout without its empty directories.
  expect(existsSync(join(server, "brain-data/.git/refs/tags"))).toBe(true);
  expect(statSync(join(server, "brain-state")).mode & 0o777).toBe(0o755);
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
