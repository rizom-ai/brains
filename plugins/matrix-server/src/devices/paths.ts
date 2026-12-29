import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256Hex } from "@brains/utils/hash";

// What the supervisor needs to hand each process its part: the names of the
// handoff and where things are. Nothing here loads the devices themselves.

/** Where the device process listens; the brain connects to it. */
export const MATRIX_DEVICES_SOCKET_ENV = "BRAIN_MATRIX_DEVICES_SOCKET";
/** Where the device process keeps its stores. */
export const MATRIX_DEVICES_DIR_ENV = "BRAIN_MATRIX_DEVICES_DIR";

/** Linux allows 108 bytes with the closing zero, and cuts off what is longer. */
const MAX_UNIX_SOCKET_PATH = 107;

/** One socket per brain, named by the brain where its own path is too long. */
export function matrixDevicesSocketPath(runtimeDir: string): string {
  const own = join(runtimeDir, "matrix-devices.sock");
  if (Buffer.byteLength(own) <= MAX_UNIX_SOCKET_PATH) return own;
  const instance = sha256Hex(resolve(runtimeDir)).slice(0, 24);
  return join(tmpdir(), `brain-matrix-devices-${instance}.sock`);
}

/** The stores live beside the brain's own databases, on the same volume. */
export function matrixDevicesDir(stateRoot: string): string {
  return join(stateRoot, "matrix-devices");
}
