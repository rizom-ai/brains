import { join } from "node:path";
import { KeyedSerialQueue, SerialQueue } from "@brains/utils/serial-queue";
import { sha256Hex } from "@brains/utils/hash";
import { removeStore } from "./device-store";
import { PersonDevice } from "./person-device";
import type {
  OpenDevice,
  OpenedStatus,
  RoomUpdate,
  RunningDeviceStatus,
} from "./protocol";
import { DeviceProcessError, StoreBusyError } from "./store/device-database";
import type { StoreFactory } from "./store/indexed-db";
import { LibraryTurns } from "./store/library-turns";

export interface DeviceHostOptions {
  /** The private directory of the stores. */
  directory: string;
  factory: StoreFactory;
  logger: {
    info(message: string, context?: Record<string, unknown>): void;
    warn(message: string, context?: Record<string, unknown>): void;
  };
  holdBackMs?: number | undefined;
  /** The process cannot go on, and has to start afresh from the disk. */
  onFatal(error: unknown): void;
}

/** The devices of the brain's people, each with its own store. */
export class DeviceHost {
  private readonly options: DeviceHostOptions;
  private readonly devices = new Map<string, PersonDevice>();
  /** Opening, closing and removing one person's device never overlap. */
  private readonly changes = new KeyedSerialQueue();
  /** Everyone whose device was opened here, so closing waits for them all. */
  private readonly opened = new Set<string>();
  private readonly turns = new LibraryTurns();
  private readonly histories = new SerialQueue();
  private closing = false;

  constructor(options: DeviceHostOptions) {
    this.options = options;
  }

  status(): RunningDeviceStatus[] {
    return [...this.devices].map(([matrixUserId, device]) => ({
      matrixUserId,
      deviceId: device.deviceId,
      inSync: device.inSync,
      pending: device.pendingApproval(),
    }));
  }

  /** Make sure this device runs; one that does already is left alone. */
  open(input: OpenDevice): Promise<OpenedStatus> {
    const { matrixUserId, deviceId } = input;
    this.opened.add(matrixUserId);
    return this.changes.run(matrixUserId, async () => {
      if (this.closing) return "busy";
      const running = this.devices.get(matrixUserId);
      if (running?.deviceId === deviceId) return "running";
      await this.stop(matrixUserId);
      return this.guarded(async () => {
        try {
          const opened = await PersonDevice.open({
            ...input,
            storeKey: new Uint8Array(Buffer.from(input.storeKey, "base64")),
            store: {
              path: this.storePath(matrixUserId),
              turns: this.turns,
            },
            histories: this.histories,
            holdBackMs: this.options.holdBackMs,
            factory: this.options.factory,
            logger: this.options.logger,
          });
          if (opened.status !== "running") return opened.status;
          this.keep(matrixUserId, opened.device);
          return "running";
        } catch (error) {
          if (error instanceof StoreBusyError) return "busy";
          throw error;
        }
      });
    });
  }

  close(matrixUserId: string): Promise<void> {
    return this.changes.run(matrixUserId, () => this.stop(matrixUserId));
  }

  remove(matrixUserId: string): Promise<void> {
    return this.changes.run(matrixUserId, async () => {
      await this.stop(matrixUserId);
      await removeStore(this.storePath(matrixUserId));
    });
  }

  /** Work with a running device; a failure of the process itself ends it. */
  use<T>(
    matrixUserId: string,
    work: (device: PersonDevice) => Promise<T>,
  ): Promise<T> {
    return this.guarded(() => work(this.require(matrixUserId)));
  }

  watch(
    matrixUserId: string,
    roomId: string,
    listener: (update: RoomUpdate) => void,
  ): { stop: () => void; ended: Promise<unknown> } {
    const device = this.require(matrixUserId);
    return { stop: device.watch(roomId, listener), ended: device.ended };
  }

  /** Stop every device, so another process can take the stores over. */
  async closeAll(): Promise<void> {
    this.closing = true;
    await Promise.all(
      [...this.opened].map((matrixUserId) => this.close(matrixUserId)),
    );
  }

  private keep(matrixUserId: string, device: PersonDevice): void {
    this.devices.set(matrixUserId, device);
    void device.ended.then(({ reason, error }) => {
      if (reason === "failed") return this.options.onFatal(error);
      if (reason === "closed") return undefined;
      this.options.logger.info("A person's device was signed out", {
        matrixUserId,
      });
      return this.changes.run(matrixUserId, async () => {
        if (this.devices.get(matrixUserId) === device) {
          await this.stop(matrixUserId);
        }
      });
    });
  }

  private async stop(matrixUserId: string): Promise<void> {
    const device = this.devices.get(matrixUserId);
    this.devices.delete(matrixUserId);
    await device?.close();
  }

  private require(matrixUserId: string): PersonDevice {
    const device = this.devices.get(matrixUserId);
    if (!device) throw new Error("The person's device does not run");
    return device;
  }

  private async guarded<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof DeviceProcessError) this.options.onFatal(error);
      throw error;
    }
  }

  private storePath(matrixUserId: string): string {
    return join(this.options.directory, `${sha256Hex(matrixUserId)}.sqlite`);
  }
}
