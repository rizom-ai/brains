import { dirname, join, resolve } from "node:path";
import { existsSync } from "node:fs";
import { gitBrokerRuntimeDir } from "@brains/directory-sync/broker-paths";
import {
  matrixDevicesDir,
  matrixDevicesSocketPath,
} from "@brains/matrix-server/device-paths";
import { matrixServerConfigFromEnv } from "@brains/matrix-server/env-schema";
import type { BrainYamlConfig } from "./brain-yaml";
import type { MatrixDevicesSpec } from "./matrix-devices-supervisor";

const ENTRYPOINTS = ["matrix-devices.js", "matrix-devices-entrypoint.ts"];

/**
 * Whether this brain has Matrix devices on its people's accounts, and where
 * they are. It has when it runs a homeserver and can seal the keys it holds.
 */
export function resolveMatrixDevicesSpec(
  cwd: string,
  config: Pick<BrainYamlConfig, "bundles">,
  brainEntrypointPath: string,
  env: NodeJS.ProcessEnv,
): MatrixDevicesSpec | undefined {
  const runsHomeserver =
    config.bundles?.includes("matrix") &&
    "homeserverUrl" in matrixServerConfigFromEnv(env);
  if (!runsHomeserver || !env["BRAIN_ENCRYPTION_KEY"]) return undefined;
  const entrypointPath = ENTRYPOINTS.map((name) =>
    join(dirname(brainEntrypointPath), name),
  ).find((candidate) => existsSync(candidate));
  if (!entrypointPath) {
    throw new Error("The Matrix devices' program is missing from this install");
  }
  return {
    entrypointPath,
    socketPath: matrixDevicesSocketPath(gitBrokerRuntimeDir(cwd)),
    directory: matrixDevicesDir(resolve(cwd, env["XDG_DATA_HOME"] ?? "data")),
  };
}
