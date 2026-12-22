#!/usr/bin/env bun
import {
  MATRIX_DEVICES_DIR_ENV,
  MATRIX_DEVICES_SOCKET_ENV,
} from "@brains/matrix-server/device-paths";
import { startDeviceProcess } from "@brains/matrix-server/device-process";
import { getErrorMessage } from "@brains/utils/error";
import { ConsoleLogger } from "@brains/utils/logger";
import { holdMessage, onRecoveryHold } from "./lib/recovery-hold";

// The process with people's Matrix devices, and nothing else of the brain.
// The brain's supervisor starts it, watches it and starts it again.

const HEARTBEAT_MS = 5_000;
/** Within the supervisor's own patience, so the stores close in order. */
const STOP_LIMIT_MS = 12_000;

// Every file here is a store or a socket: for this user only.
process.umask(0o077);
ConsoleLogger.setProcessRole("matrix-devices");
const logger = ConsoleLogger.getInstance();

function fail(message: string): never {
  logger.error(message);
  process.exit(1);
}

const socketPath = process.env[MATRIX_DEVICES_SOCKET_ENV];
const directory = process.env[MATRIX_DEVICES_DIR_ENV];
if (!socketPath || !directory) {
  fail(
    `${MATRIX_DEVICES_SOCKET_ENV} is unset; the Matrix devices are started by the brain's supervisor, not directly`,
  );
}
if (onRecoveryHold(process.cwd())) fail(holdMessage);

const server = await startDeviceProcess({
  socketPath,
  directory,
  logger,
  // What is on disk is whole; the supervisor starts again from there.
  onFatal: (error) =>
    fail(`The Matrix devices have to start again: ${getErrorMessage(error)}`),
}).catch((error: unknown) =>
  fail(`The Matrix devices did not start: ${getErrorMessage(error)}`),
);

let stopping = false;
const stop = async (): Promise<void> => {
  if (stopping) return;
  stopping = true;
  setTimeout(
    () => fail("The Matrix devices did not stop in time"),
    STOP_LIMIT_MS,
  ).unref();
  await server
    .stop()
    .catch((error: unknown) =>
      fail(`The Matrix devices did not stop: ${getErrorMessage(error)}`),
    );
  process.exit(0);
};
process.on("SIGTERM", () => void stop());
process.on("SIGINT", () => void stop());
// The supervisor is gone, killed perhaps: nothing would stop this one later.
process.on("disconnect", () => void stop());

process.send?.({ type: "devices-ready" });
setInterval(() => process.send?.({ type: "devices-heartbeat" }), HEARTBEAT_MS);
