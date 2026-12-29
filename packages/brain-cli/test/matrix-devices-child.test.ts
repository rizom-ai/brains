import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectDevices } from "@brains/matrix-server/device-client";
import {
  MATRIX_DEVICES_DIR_ENV,
  MATRIX_DEVICES_SOCKET_ENV,
} from "@brains/matrix-server/device-paths";

const ENTRYPOINT = join(
  import.meta.dir,
  "..",
  "src",
  "matrix-devices-entrypoint.ts",
);

let directory: string;
let children: { kill(signal: "SIGKILL"): void }[];

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "matrix-devices-child-"));
  children = [];
});

afterEach(async () => {
  children.forEach((child) => child.kill("SIGKILL"));
  await rm(directory, { recursive: true, force: true });
});

const socketPath = (): string => join(directory, "devices.sock");

/** The real child, once it says it is ready. */
async function start(): Promise<ReturnType<typeof spawn>> {
  const ready = Promise.withResolvers<unknown>();
  const child = spawn((message) => ready.resolve(message));
  children.push(child);
  expect(await ready.promise).toEqual({ type: "devices-ready" });
  return child;
}

function spawn(onMessage: (message: unknown) => void): Bun.Subprocess {
  return Bun.spawn(["bun", ENTRYPOINT], {
    cwd: directory,
    env: {
      ...process.env,
      [MATRIX_DEVICES_SOCKET_ENV]: socketPath(),
      [MATRIX_DEVICES_DIR_ENV]: join(directory, "stores"),
    },
    stdio: ["ignore", "ignore", "inherit"],
    ipc: onMessage,
  });
}

describe("the child process with people's Matrix devices", () => {
  it("serves on a private socket until it is told to stop", async () => {
    const child = await start();
    expect(await connectDevices(socketPath()).status()).toEqual([]);
    expect((await stat(socketPath())).mode & 0o777).toBe(0o600);
    expect((await stat(join(directory, "stores"))).mode & 0o777).toBe(0o700);
    child.kill("SIGTERM");
    expect(await child.exited).toBe(0);
  });

  it("stops when the brain that started it is gone", async () => {
    const child = await start();
    child.disconnect();
    expect(await child.exited).toBe(0);
  });

  it("takes over a socket a killed one left behind", async () => {
    const child = await start();
    child.kill("SIGKILL");
    await child.exited;
    await start();
    expect(await connectDevices(socketPath()).status()).toEqual([]);
  });

  it("refuses to run by itself", async () => {
    const child = Bun.spawn(["bun", ENTRYPOINT], {
      cwd: directory,
      stderr: "pipe",
    });
    const stderr = await new Response(child.stderr).text();
    expect(await child.exited).toBe(1);
    expect(stderr).toStartWith("[matrix-devices] [");
    expect(stderr).toContain(`${MATRIX_DEVICES_SOCKET_ENV} is unset`);
  });
});
