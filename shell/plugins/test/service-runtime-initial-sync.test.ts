import { describe, expect, it } from "bun:test";
import { createMockShell, type MockShell } from "../src/test/mock-shell";
import { SYSTEM_CHANNELS } from "../src";
import { probeService } from "../src/test/probe-service-runtime";

/**
 * A first-party service declared as importing startup content
 * (`withStartupImport`) starts that import once every plugin has
 * registered; the shell waits for the initialSyncCompleted it sends. In the
 * main process only, once per package.
 */

/** The shell announcing that every plugin has registered. */
async function announceRegistered(shell: MockShell): Promise<void> {
  await shell.getMessageBus().collect({
    type: SYSTEM_CHANNELS.pluginsRegistered,
    payload: {},
    sender: "shell",
  });
}

describe("a first-party service's initial sync", () => {
  it("starts the import when every plugin has registered", async () => {
    const shell = createMockShell();
    const { runtime } = await probeService(shell);
    let starts = 0;
    runtime.initialSync(async () => {
      starts += 1;
    });
    await announceRegistered(shell);
    expect(starts).toBe(1);
  });

  it("starts nothing from a worker", async () => {
    const shell = createMockShell();
    const { runtime } = await probeService(shell, { executionOnly: true });
    let starts = 0;
    runtime.initialSync(async () => {
      starts += 1;
    });
    await announceRegistered(shell);
    expect(starts).toBe(0);
  });

  it("is declared once per package, and released when it shuts down", async () => {
    const shell = createMockShell();
    const { runtime, plugin } = await probeService(shell);
    let starts = 0;
    runtime.initialSync(async () => {
      starts += 1;
    });
    expect(() => runtime.initialSync(async () => undefined)).toThrow(
      'Service "probe" answers its initial sync more than once',
    );
    await plugin.shutdown?.();
    await announceRegistered(shell);
    expect(starts).toBe(0);
  });
});
