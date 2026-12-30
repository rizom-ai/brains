import { afterEach, describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { spawn, type ChildProcess } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  BrokerConnection,
  GIT_BROKER_SOCKET_ENV,
} from "@brains/directory-sync/broker-runtime";
import {
  getGitRemoteFingerprint,
  gitBrokerSocketPath,
} from "@brains/directory-sync";

/**
 * A brain without a remote whose broker is killed inside a commit: a real
 * broker process, a real Git child holding the index, and a real SIGKILL of
 * the whole group, which is what a supervisor does before it replaces one.
 */

const ENTRY = join(import.meta.dir, "fixtures", "broker-runtime-child.ts");
const running: ChildProcess[] = [];
let root = "";

afterEach(async () => {
  for (const child of running.splice(0)) kill(child);
  await rm(root, { recursive: true, force: true });
});

function kill(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null) return;
  try {
    process.kill(-child.pid, "SIGKILL");
  } catch {
    // The group ended on its own.
  }
}

async function git(...args: string[]): Promise<string> {
  const child = Bun.spawn(["git", ...args], {
    cwd: join(root, "brain-data"),
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = await new Response(child.stdout).text();
  if ((await child.exited) !== 0) throw new Error(`git ${args.join(" ")}`);
  return out.trim();
}

/** Spawn the broker role as a supervisor does, and wait until it is ready. */
async function startBroker(): Promise<{
  child: ChildProcess;
  connection: BrokerConnection;
}> {
  const socketPath = gitBrokerSocketPath(join(root, ".brain-runtime"));
  const child = spawn("bun", [ENTRY, "--child=git-broker"], {
    cwd: root,
    detached: true,
    stdio: ["ignore", "ignore", "ignore", "ipc"],
    env: { ...process.env, [GIT_BROKER_SOCKET_ENV]: socketPath },
  });
  running.push(child);
  await new Promise<void>((resolve, reject) => {
    child.once("message", () => resolve());
    child.once("exit", () => reject(new Error("The broker did not start")));
  });
  const connection = await BrokerConnection.connect(socketPath);
  await connection.registerCheckout({
    checkoutPath: join(root, "brain-data"),
    branch: "main",
    remoteFingerprint: getGitRemoteFingerprint(""),
  });
  return { child, connection };
}

async function untilExists(path: string, tries = 400): Promise<void> {
  if (existsSync(path)) return;
  if (tries === 0) throw new Error(`Never appeared: ${path}`);
  await Bun.sleep(25);
  return untilExists(path, tries - 1);
}

describe.skipIf(process.platform === "win32")(
  "a broker killed inside a local commit",
  () => {
    it("is replaced by one that commits what was lost", async () => {
      root = await mkdtemp(join(tmpdir(), "local-history-crash-"));
      const checkout = join(root, "brain-data");
      await mkdir(checkout);
      await writeFile(join(root, "brain-config.json"), "{}");
      const first = await startBroker();
      await first.connection.execute(checkout, { name: "initialize" });
      await writeFile(join(checkout, "note.md"), "One\n");
      await first.connection.execute(checkout, { name: "commit-and-push" });
      const before = await git("rev-parse", "HEAD");

      // Staging the next edit never finishes, and holds the index lock.
      const entered = join(root, "filter-entered");
      const lock = join(checkout, ".git", "index.lock");
      const filter = join(root, "filter.sh");
      await writeFile(
        filter,
        `#!/bin/sh\nif [ -e "${lock}" ]; then touch "${entered}"; sleep 60; fi\ncat\n`,
      );
      await chmod(filter, 0o755);
      await git("config", "filter.slow.clean", filter);
      const attributes = join(checkout, ".git", "info", "attributes");
      await writeFile(attributes, "note.md filter=slow\n");
      await writeFile(join(checkout, "note.md"), "Two\n");
      const lost = first.connection
        .execute(checkout, { name: "commit-and-push" })
        .then(
          () => "answered",
          () => "lost",
        );
      await untilExists(entered);
      kill(first.child);
      expect(await lost).toBe("lost");
      expect(existsSync(lock)).toBe(true);
      await rm(attributes);

      const second = await startBroker();
      const status = await second.connection.status();
      expect(status.admitsMutations).toBe(false);
      expect(status.ambiguousRequestIds).toHaveLength(1);
      await second.connection.openAdmission(status.doubts);
      await second.connection.execute(checkout, { name: "initialize" });

      expect(await git("show", "HEAD:note.md")).toBe("Two");
      expect(await git("rev-parse", "HEAD^")).toBe(before);
      expect(await git("status", "--porcelain")).toBe("");
      expect(await readFile(join(checkout, "note.md"), "utf8")).toBe("Two\n");
      second.connection.close();
    }, 60_000);
  },
);
