import { OlmMachine } from "@matrix-org/matrix-sdk-crypto-wasm";
import { startDeviceProcess } from "../../src/devices/device-process";

/**
 * The process with people's devices, with one person whose data the crypto
 * library cannot take: it crashes on it, or never comes back.
 */
export const CRASHES = "@crashes:test";
export const BLOCKS = "@blocks:test";

if (import.meta.main) {
  const [socketPath = "", directory = "", holdBackMs = ""] =
    process.argv.slice(2);
  const receive = OlmMachine.prototype.receiveSyncChanges;
  OlmMachine.prototype.receiveSyncChanges = function (
    ...changes
  ): ReturnType<typeof receive> {
    const person = this.userId.toString();
    if (person === CRASHES) throw new WebAssembly.RuntimeError("unreachable");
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
