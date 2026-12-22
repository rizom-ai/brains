import { OlmMachine } from "@matrix-org/matrix-sdk-crypto-wasm";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { startDeviceProcess } from "../../src/devices/device-process";

/**
 * The process with people's devices, with one person whose data the crypto
 * library cannot take: it crashes on it, or never comes back. A device
 * named in the file `BROKEN` crashes it from then on, and the person's next
 * one does not.
 */
export const CRASHES = "@crashes:test";
export const BLOCKS = "@blocks:test";
export const BROKEN = "broken-device";

if (import.meta.main) {
  const [socketPath = "", directory = "", holdBackMs = ""] =
    process.argv.slice(2);
  const isBroken = (deviceId: string): boolean => {
    const file = join(directory, BROKEN);
    return existsSync(file) && readFileSync(file, "utf8") === deviceId;
  };
  const receive = OlmMachine.prototype.receiveSyncChanges;
  OlmMachine.prototype.receiveSyncChanges = function (
    ...changes
  ): ReturnType<typeof receive> {
    const person = this.userId.toString();
    if (person === CRASHES || isBroken(this.deviceId.toString()))
      throw new WebAssembly.RuntimeError("unreachable");
    while (person === BLOCKS) Bun.sleepSync(1_000);
    return receive.apply(this, changes);
  };
  await startDeviceProcess({
    socketPath,
    directory,
    holdBackMs: Number(holdBackMs),
    logger: { info: (): void => undefined, warn: (): void => undefined },
    onFatal: () => process.exit(1),
  });
}
