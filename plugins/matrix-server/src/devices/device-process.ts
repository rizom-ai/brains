import { mkdir } from "node:fs/promises";
import { DeviceHost } from "./device-host";
import { serveDevices, type DeviceServer } from "./device-server";
import { installIndexedDb } from "./store/indexed-db";

export interface DeviceProcessOptions {
  socketPath: string;
  directory: string;
  logger: {
    info(message: string, context?: Record<string, unknown>): void;
    warn(message: string, context?: Record<string, unknown>): void;
  };
  /** How long someone waits at first whose data ended the process. */
  holdBackMs?: number | undefined;
  /** The process cannot go on, and has to start afresh from the disk. */
  onFatal(error: unknown): void;
}

/**
 * Run people's Matrix devices in this process, until it is stopped. Give it a
 * process of its own: the crypto library's memory is shared by every device
 * in it, and a crash of the library ends it.
 */
export async function startDeviceProcess(
  options: DeviceProcessOptions,
): Promise<DeviceServer> {
  await mkdir(options.directory, { recursive: true, mode: 0o700 });
  const host = new DeviceHost({ ...options, factory: installIndexedDb() });
  const server = await serveDevices(options.socketPath, host);
  return {
    stop: async (): Promise<void> => {
      await host.closeAll();
      await server.stop();
    },
  };
}
