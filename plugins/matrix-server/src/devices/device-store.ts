import { rm } from "node:fs/promises";
import { CryptoMachine, type CryptoMachineOptions } from "./crypto-machine";
import {
  DeviceDatabase,
  DeviceProcessError,
  StoreDamagedError,
  type DeviceDatabaseOptions,
} from "./store/device-database";
import { admission, TROUBLE } from "./store/hold-back";
import { WORK_MARK_SUFFIX } from "./store/work-mark";

export interface DeviceStoreOptions extends Omit<
  CryptoMachineOptions,
  "database"
> {
  store: DeviceDatabaseOptions;
  /** How long someone waits at first whose data ended the process. */
  holdBackMs?: number | undefined;
  logger: {
    warn(message: string, context?: Record<string, unknown>): void;
  };
}

/**
 * Whether a store is still the one its device uses cannot be told, so it is
 * neither used nor deleted. Ending the device's session settles it: the
 * person then gets a new device.
 */
export class StoreInDoubtError extends Error {
  constructor(reason: string, options?: ErrorOptions) {
    super(
      `${reason}; the device's store is left as it is. End the session of the brain's device to have it replaced`,
      options,
    );
  }
}

export type OpenedStore =
  | { status: "open"; database: DeviceDatabase; machine: CryptoMachine }
  /** What is there cannot be used, or its owner has to wait. */
  | { status: "unusable" | "held-back" };

/** Open the device's own store. */
export async function openStore(
  options: DeviceStoreOptions,
): Promise<OpenedStore> {
  const database = await openDatabase(options.store);
  if (!database) return { status: "unusable" };
  const admitted = await admission(
    database,
    options.deviceId,
    options.holdBackMs,
  );
  if (admitted !== "welcome") {
    await database.close();
    return { status: admitted };
  }
  try {
    // A store of an earlier device of the person makes room for this one.
    const owner = database.read("device");
    if (owner !== undefined && owner !== options.deviceId) {
      await database.wipe(TROUBLE);
    }
    await database.write({ device: options.deviceId });
    const machine = await CryptoMachine.open({ ...options, database });
    return { status: "open", database, machine };
  } catch (error) {
    if (error instanceof DeviceProcessError) throw error;
    await database.close();
    throw new StoreInDoubtError("The crypto library could not open the store", {
      cause: error,
    });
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
    ["", "-wal", "-shm", "-journal", WORK_MARK_SUFFIX].map((suffix) =>
      rm(`${path}${suffix}`, { force: true }),
    ),
  );
}
