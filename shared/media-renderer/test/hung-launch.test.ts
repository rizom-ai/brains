import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createChromiumBrowserFactory } from "../src";

const LAUNCH_TIMEOUT_MS = 400;

let directory: string;
let executablePath: string;

/** A Chrome that starts, writes down its process id, and never answers. */
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "hung-chrome-"));
  executablePath = join(directory, "chrome");
  await writeFile(
    executablePath,
    `#!/bin/sh\necho $$ >> "${directory}/started"\nexec sleep 60\n`,
  );
  await chmod(executablePath, 0o755);
});

afterEach(async () => {
  Bun.WebView.closeAll();
  await rm(directory, { recursive: true, force: true });
});

const launch = (): Promise<unknown> =>
  createChromiumBrowserFactory({
    executablePath,
    launchTimeoutMs: LAUNCH_TIMEOUT_MS,
  })
    .launch()
    .catch((error: unknown) => error);

const started = async (): Promise<number[]> =>
  (await readFile(join(directory, "started"), "utf8"))
    .trim()
    .split("\n")
    .map(Number);

const isRunning = (processId: number): boolean => {
  try {
    process.kill(processId, 0);
    return true;
  } catch {
    // No such process.
    return false;
  }
};

describe("a browser that starts and never answers", () => {
  it("fails its launch in time, and is closed", async () => {
    expect(await launch()).toMatchObject({
      code: "browser-launch-failed",
      message: `Failed to launch Bun.WebView for media rendering: Opening the browser timed out after ${LAUNCH_TIMEOUT_MS}ms`,
    });

    await Bun.sleep(100);
    expect((await started()).map(isRunning)).toEqual([false]);
  });

  it("is not joined by a later launch while an earlier one still waits for it", async () => {
    const first = launch();
    await Bun.sleep(LAUNCH_TIMEOUT_MS / 2);
    const second = launch();
    await first;
    expect(await started()).toHaveLength(1);

    const third = launch();
    await Promise.all([second, third]);

    const processes = await started();
    expect(processes).toHaveLength(2);
    await Bun.sleep(100);
    expect(processes.map(isRunning)).toEqual([false, false]);
  });
});
