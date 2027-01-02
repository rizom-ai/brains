import { createTempDir } from "@brains/test-utils";
import { runProcess, type ProcessResult } from "@brains/utils/run-process";
import { describe, expect, it, setDefaultTimeout } from "bun:test";
import { existsSync } from "node:fs";
import {
  chmod,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { renderMoveBrainVolumeScript } from "../src/deploy-scripts/move-brain-volume";
import { BRAIN_VOLUME_DIRECTORIES } from "../src/deploy-scripts/prepare-brain-volume";

// Nothing here waits, but each move starts a few hundred processes, and a busy
// runner took three seconds for one.
setDefaultTimeout(20_000);

/** Killed as if the server lost power, when the command names this. */
const killedAt = (what: string): string =>
  `if [ -e "$ROOT/kill" ] && [[ "$0 $*" == *"$(cat "$ROOT/kill")"* ]]; then rm "$ROOT/kill"; kill -9 "$(cat "$ROOT/pid")"; sleep 1; fi\n${what}`;

/** Stand-ins for what the script asks of a server; everything is under ROOT. */
const COMMANDS: Record<string, string> = {
  id: "echo 0",
  sleep: "exit 0",
  // Two rounds of every wait: ninety take longer than a test may.
  seq: "echo 1; echo 2",
  sync: "exit 0",
  fallocate: 'touch "${@: -1}"',
  "mkfs.btrfs": "exit 0",
  btrfs: 'mkdir -p "${@: -1}"',
  df: "echo Avail; echo 9999999",
  findmnt: '[ ! -e "$ROOT/mounted" ] || echo btrfs',
  mountpoint:
    '[ -L "${@: -1}" ] || { [ "${@: -1}" = "$ROOT/opt/brain-volume" ] && [ -e "$ROOT/mounted" ]; }',
  mount: `if [ "$#" -gt 1 ]; then touch "$ROOT/mounted"; exit 0; fi
rmdir "$1"; ln -s "$ROOT/opt/brain-volume/brain/$(basename "$1")" "$1"`,
  umount: `if [ -L "$1" ]; then rm "$1"; mkdir "$1"; exit 0; fi
rm "$ROOT/mounted"; rm -rf "$ROOT/opt/brain-volume"; mkdir "$ROOT/opt/brain-volume"`,
  rsync:
    'args=("${@: -2}"); mkdir -p "${args[1]}"; cp -a "${args[0]}." "${args[1]}"',
  systemctl: killedAt('echo "$*" >>"$ROOT/systemctl"'),
  docker: `${killedAt("")}
case "$*" in
  ps*label*service*) echo brain ;;
  ps*) [ -e "$ROOT/not-ready" ] || echo abc ;;
  start*) [ ! -e "$ROOT/breaks" ] || touch "$ROOT/not-ready" ;;
  inspect*) echo "$ROOT/opt/brain-data" ;;
esac`,
};

interface Server {
  root: string;
  lock: string;
  run(kill?: string): Promise<ProcessResult>;
}

async function server(): Promise<Server> {
  const root = await createTempDir("move-brain-volume-");
  const bin = join(root, "bin");
  await mkdir(bin);
  for (const [name, body] of Object.entries(COMMANDS)) {
    await writeFile(join(bin, name), `#!/usr/bin/env bash\n${body}\n`);
    await chmod(join(bin, name), 0o755);
  }
  await mkdir(join(root, "etc/systemd/system"), { recursive: true });
  await writeFile(join(root, "etc/fstab"), "");
  for (const name of BRAIN_VOLUME_DIRECTORIES) {
    await mkdir(join(root, "opt", name), { recursive: true });
  }
  await writeFile(join(root, "opt/brain-data/brain.db"), "notes");
  await writeFile(join(root, "opt/brain.yaml"), "brain: rover\n");
  const script = renderMoveBrainVolumeScript().replaceAll(
    /(?<![\w}])\/(opt|etc)\//g,
    `${root}/$1/`,
  );
  await writeFile(
    join(root, "move"),
    script.replace("\n", () => `\necho $$ >"${root}/pid"\n`),
  );
  return {
    root,
    lock: join(root, ".kamal/lock-brain"),
    run: async (kill): Promise<ProcessResult> => {
      if (kill !== undefined) await writeFile(join(root, "kill"), kill);
      return runProcess(["bash", join(root, "move"), "5"], {
        env: {
          PATH: `${bin}:${process.env["PATH"] ?? ""}`,
          HOME: root,
          ROOT: root,
        },
      });
    },
  };
}

const JUST_BEFORE_CLEANUP = "start brains-health-watchdog.timer";

describe("a move that was killed", () => {
  it("moves the brain and releases the deploy lock when it is not", async () => {
    const { root, lock, run } = await server();
    const result = await run();
    expect(result.stderr).toBe("");
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("moved");
    expect(existsSync(lock)).toBe(false);
    expect(
      await readFile(join(root, "opt/brain-volume/brain/brain-data/brain.db"), {
        encoding: "utf8",
      }),
    ).toBe("notes");
  });

  it("just before its cleanup, leaves no deploy lock held after the next run", async () => {
    const { root, lock, run } = await server();
    await run(JUST_BEFORE_CLEANUP);
    expect(existsSync(lock)).toBe(true);

    const again = await run();
    expect(again.stdout).toContain("already in place");
    expect(existsSync(lock)).toBe(false);
    expect(await readFile(join(root, "systemctl"), "utf8")).toContain(
      JUST_BEFORE_CLEANUP,
    );
  });

  it("just before its cleanup, leaves a lock a deploy has taken since", async () => {
    const { lock, run } = await server();
    await run(JUST_BEFORE_CLEANUP);
    await rm(lock, { recursive: true });
    await mkdir(lock);
    await writeFile(join(lock, "details"), "ZGVwbG95\n");

    await run();
    expect(existsSync(lock)).toBe(true);
  });

  /** Killed once the brain runs on the new volume, which it then wrote to. */
  async function killedOnceStarted(): Promise<Server & { notes: string }> {
    const moving = await server();
    await moving.run("docker start");
    const notes = join(
      moving.root,
      "opt/brain-volume/brain/brain-data/brain.db",
    );
    await writeFile(notes, "notes written since");
    return { ...moving, notes };
  }

  it("once the brain started on the new volume, is finished with what it wrote since", async () => {
    const { lock, run, notes } = await killedOnceStarted();

    const again = await run();
    expect(again.stderr).toBe("");
    expect(again.exitCode).toBe(0);
    expect(again.stdout).toContain("finished the interrupted move");
    expect(await readFile(notes, "utf8")).toBe("notes written since");
    expect(existsSync(lock)).toBe(false);
    expect((await run()).stdout).toContain("already in place");
  });

  it("once the brain started on the new volume, changes nothing when it is not ready", async () => {
    const { root, lock, run, notes } = await killedOnceStarted();
    await writeFile(join(root, "not-ready"), "");

    const again = await run();
    expect(again.exitCode).not.toBe(0);
    expect(again.stderr).toContain("nothing was changed");
    expect(await readFile(notes, "utf8")).toBe("notes written since");
    expect(existsSync(lock)).toBe(true);

    await rm(join(root, "not-ready"));
    expect((await run()).stdout).toContain("finished the interrupted move");
  });

  it("while it was undone because the brain never got ready, is undone by the next run", async () => {
    const { root, lock, run } = await server();
    await writeFile(join(root, "breaks"), "");
    await run("start docker.socket");
    expect(existsSync(lock)).toBe(true);
    await rm(join(root, "breaks"));
    await rm(join(root, "not-ready"));

    expect((await run()).stderr).toContain("undid an interrupted move");
    expect(existsSync(lock)).toBe(false);
    expect(await readFile(join(root, "opt/brain-data/brain.db"), "utf8")).toBe(
      "notes",
    );
  });

  it("before the brain runs from the new volume, is undone by the next run", async () => {
    const { root, lock, run } = await server();
    await run("daemon-reload");
    expect(existsSync(lock)).toBe(true);

    const again = await run();
    expect(again.exitCode).not.toBe(0);
    expect(again.stderr).toContain("undid an interrupted move");
    expect(existsSync(lock)).toBe(false);
    expect(await readdir(join(root, "opt"))).not.toContain(
      "brain-before-volume",
    );
    expect(await readFile(join(root, "opt/brain-data/brain.db"), "utf8")).toBe(
      "notes",
    );
  });
});
