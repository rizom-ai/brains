import { rm } from "node:fs/promises";
import { CryptoMachine, type CryptoMachineOptions } from "./crypto-machine";
import {
  DeviceDatabase,
  DeviceProcessError,
  StoreDamagedError,
  type DeviceDatabaseOptions,
} from "./store/device-database";

export interface DeviceStoreOptions extends Omit<
  CryptoMachineOptions,
  "database"
> {
  store: DeviceDatabaseOptions;
  logger: {
    warn(message: string, context?: Record<string, unknown>): void;
  };
}

/** Open the device's own store; nothing when what is there cannot be used. */
export async function openStore(
  options: DeviceStoreOptions,
): Promise<{ database: DeviceDatabase; machine: CryptoMachine } | undefined> {
  const database = await openDatabase(options.store);
  if (!database) return undefined;
  try {
    // A store of an earlier device of the person makes room for this one.
    const owner = database.read("device");
    if (owner !== undefined && owner !== options.deviceId) {
      await database.wipe();
    }
    await database.write({ device: options.deviceId });
    const machine = await CryptoMachine.open({ ...options, database });
    return { database, machine };
  } catch (error) {
    if (error instanceof DeviceProcessError) throw error;
    await database.close();
    options.logger.warn("A person's device store could not be opened", {
      error,
    });
    await removeStore(options.store.path);
    return undefined;
  }
}

async function openDatabase(
  options: DeviceDatabaseOptions,
): Promise<DeviceDatabase | undefined> {
  try {
    return new DeviceDatabase(options);
  } catch (error) {
    if (!(error instanceof StoreDamagedError)) throw error;
    await removeStore(options.path);
    return undefined;
  }
}

/** Delete a store's file with what SQLite keeps beside it. */
export async function removeStore(path: string): Promise<void> {
  await Promise.all(
    ["", "-wal", "-shm", "-journal"].map((suffix) =>
      rm(`${path}${suffix}`, { force: true }),
    ),
  );
}
