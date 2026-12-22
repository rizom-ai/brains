import type { RoomMessageRequest } from "@matrix-org/matrix-sdk-crypto-wasm";
import {
  DeviceId,
  initAsync,
  KeysBackupRequest,
  KeysClaimRequest,
  KeysQueryRequest,
  KeysUploadRequest,
  OlmMachine,
  SignatureUploadRequest,
  StoreHandle,
  ToDeviceRequest,
  UserId,
  type RequestType,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { SerialQueue } from "@brains/utils/serial-queue";
import type { HomeserverApi } from "./homeserver-api";
import {
  DeviceProcessError,
  type DeviceDatabase,
} from "./store/device-database";
import type { StoreFactory } from "./store/indexed-db";

/** A request the crypto library asks to have sent. */
export type CryptoRequest =
  | KeysBackupRequest
  | KeysClaimRequest
  | KeysQueryRequest
  | KeysUploadRequest
  | RoomMessageRequest
  | SignatureUploadRequest
  | ToDeviceRequest;

export interface CryptoMachineOptions {
  matrixUserId: string;
  deviceId: string;
  storeKey: Uint8Array;
  database: DeviceDatabase;
  factory: StoreFactory;
  api: HomeserverApi;
}

/**
 * The crypto library's machine for one device. Each call is one unit of the
 * device's store: calls run one at a time, and a result is given back only
 * once everything the call wrote is on disk, so nothing the homeserver hears
 * can be ahead of it.
 */
export class CryptoMachine {
  readonly matrixUserId: string;
  readonly deviceId: string;
  private readonly machine: OlmMachine;
  private readonly database: DeviceDatabase;
  private readonly api: HomeserverApi;
  private readonly detach: () => void;
  /**
   * Requests go out one after the other. The library waits for key queries
   * still under way when it is asked for new sessions, so the two never
   * overlap.
   */
  private readonly outgoing = new SerialQueue();

  private constructor(
    options: CryptoMachineOptions,
    machine: OlmMachine,
    detach: () => void,
  ) {
    this.matrixUserId = options.matrixUserId;
    this.deviceId = options.deviceId;
    this.database = options.database;
    this.api = options.api;
    this.machine = machine;
    this.detach = detach;
  }

  static async open(options: CryptoMachineOptions): Promise<CryptoMachine> {
    await initAsync();
    // The database holds one device, so the name only finds it in the process.
    const name = crypto.randomUUID();
    options.factory.attach(name, options.database);
    const detach = (): void => options.factory.detach(name);
    try {
      const machine = await inUnit(options.database, async () =>
        OlmMachine.initFromStore(
          new UserId(options.matrixUserId),
          new DeviceId(options.deviceId),
          await StoreHandle.openWithKey(name, options.storeKey),
        ),
      );
      return new CryptoMachine(options, machine, detach);
    } catch (error) {
      detach();
      throw error;
    }
  }

  /** What the device is known by to others. */
  get identityKey(): string {
    return this.machine.identityKeys.ed25519.toBase64();
  }

  /** One call, or a few that belong together; no network inside. */
  call<T>(work: (machine: OlmMachine) => Promise<T> | T): Promise<T> {
    return inUnit(this.database, () => work(this.machine));
  }

  /** Send what the library has waiting: keys, signatures, answers to others. */
  sendOutgoing(): Promise<void> {
    return this.outgoing.run(() => this.sendWaiting());
  }

  /**
   * Make sure this device can write to each device of these people. Without
   * people, only the sessions that broke are made anew.
   */
  openSessions(users: readonly string[]): Promise<void> {
    return this.outgoing.run(async () => {
      await this.sendWaiting();
      const claim = await this.call((machine) =>
        machine.getMissingSessions(userIds(users)),
      );
      if (claim) await this.send(claim);
    });
  }

  /** Send one request and tell the library what came back. */
  send(request: CryptoRequest): Promise<void> {
    return deliver(this.api, request, (id, type, answer) =>
      this.call((machine) => machine.markRequestAsSent(id, type, answer)),
    );
  }

  /**
   * Give the machine up once the calls under way have ended. Freeing it under
   * a running call would corrupt the memory of every device in the process.
   */
  async close(): Promise<void> {
    await this.database.close(() => this.machine.close());
    this.detach();
  }

  private async sendWaiting(): Promise<void> {
    const requests = await this.call((machine) => machine.outgoingRequests());
    for (const request of requests) await this.send(request);
  }
}

async function inUnit<T>(
  database: DeviceDatabase,
  work: () => Promise<T> | T,
): Promise<T> {
  try {
    return await database.unit(work);
  } catch (error) {
    if (error instanceof WebAssembly.RuntimeError) {
      throw new DeviceProcessError("The crypto library crashed", {
        cause: error,
      });
    }
    throw error;
  }
}

/** Send a request of the library's, and hand it the answer if it wants one. */
export async function deliver(
  api: HomeserverApi,
  request: CryptoRequest,
  sent: (id: string, type: RequestType, answer: string) => Promise<unknown>,
): Promise<void> {
  const { method, path, query } = route(request);
  const answer = await api.request(method, path, { query, body: request.body });
  if (request.id === undefined) return;
  await sent(request.id, request.type, JSON.stringify(answer));
}

/** The ids the library accepts; one it cannot read has no devices for it. */
export function userIds(users: readonly string[]): UserId[] {
  return users.flatMap((user) => {
    try {
      return [new UserId(user)];
    } catch {
      return [];
    }
  });
}

function route(request: CryptoRequest): {
  method: "POST" | "PUT";
  path: string[];
  query?: Record<string, string>;
} {
  if (request instanceof KeysUploadRequest) {
    return { method: "POST", path: ["keys", "upload"] };
  }
  if (request instanceof KeysQueryRequest) {
    return { method: "POST", path: ["keys", "query"] };
  }
  if (request instanceof KeysClaimRequest) {
    return { method: "POST", path: ["keys", "claim"] };
  }
  if (request instanceof SignatureUploadRequest) {
    return { method: "POST", path: ["keys", "signatures", "upload"] };
  }
  if (request instanceof KeysBackupRequest) {
    return {
      method: "PUT",
      path: ["room_keys", "keys"],
      query: { version: request.version },
    };
  }
  if (request instanceof ToDeviceRequest) {
    return {
      method: "PUT",
      path: ["sendToDevice", request.event_type, request.txn_id],
    };
  }
  return {
    method: "PUT",
    path: [
      "rooms",
      request.room_id,
      "send",
      request.event_type,
      request.txn_id,
    ],
  };
}
