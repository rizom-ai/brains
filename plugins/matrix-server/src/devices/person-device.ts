import {
  DeviceLists,
  type RoomKeyInfo,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { SerialQueue } from "@brains/utils/serial-queue";
import { AccountKeys, publishedKeys } from "./account-keys";
import { userIds, type CryptoMachine } from "./crypto-machine";
import {
  openStore,
  removeStore,
  type DeviceStoreOptions,
} from "./device-store";
import { DeviceVerifications } from "./device-verifications";
import { HomeserverApi, HomeserverError } from "./homeserver-api";
import { ROOM_FACT_TYPES, RoomEncryption } from "./room-encryption";
import type { PendingApproval, RoomPage, RoomUpdate } from "./protocol";
import { decryptionSettings, RoomReader } from "./room-reader";
import { AccountData } from "./secret-storage";
import {
  DeviceProcessError,
  type DeviceDatabase,
} from "./store/device-database";
import { StoreMark } from "./store-mark";
import {
  parsedEvents,
  SYNC_FILTER,
  syncSchema,
  type Sync,
} from "./sync-response";

/** How long the homeserver may hold a sync that has nothing to say. */
const SYNC_WAIT_MS = 30_000;
const SYNC_RETRY_MS = 1_000;
const SYNC_RETRY_CAP_MS = 30_000;

/**
 * How opening a device ended.
 * - `running`: it runs, with the person's keys, until it is closed.
 * - `elsewhere`: another app holds the keys of the account.
 * - `unusable`: its store is gone, damaged or older than the account knows
 *   it; the person needs a new device.
 * - `signed-out`: its session ended.
 */
export type OpenedDevice =
  | { status: "running"; device: PersonDevice }
  | { status: "elsewhere" | "unusable" | "signed-out" };

export interface PersonDeviceOptions extends Omit<DeviceStoreOptions, "api"> {
  homeserverUrl: string;
  accessToken: string;
  recoveryKey: string;
}

interface Parts {
  database: DeviceDatabase;
  machine: CryptoMachine;
  api: HomeserverApi;
  accountKeys: AccountKeys;
  mark: StoreMark;
}

/** The brain's device on one person's Matrix account, while it runs. */
export class PersonDevice {
  readonly deviceId: string;
  private readonly parts: Parts;
  private readonly logger: PersonDeviceOptions["logger"];
  private readonly verifications: DeviceVerifications;
  private readonly rooms: RoomEncryption;
  private readonly reader: RoomReader;
  private readonly watchers = new Map<
    string,
    Set<(update: RoomUpdate) => void>
  >();
  private readonly stopping = new AbortController();
  private readonly stopped = Promise.withResolvers<StoppedDevice>();
  private readonly backups = new SerialQueue();
  /** What the last sync said of the keys the homeserver has left. */
  private keysLeft: string | undefined;
  private syncing = false;

  private constructor(options: PersonDeviceOptions, parts: Parts) {
    this.deviceId = options.deviceId;
    this.parts = parts;
    this.logger = options.logger;
    this.verifications = new DeviceVerifications(parts.machine);
    this.rooms = new RoomEncryption(parts.machine, parts.api);
    this.reader = new RoomReader(parts.machine, parts.api, parts.accountKeys);
  }

  static async open(options: PersonDeviceOptions): Promise<OpenedDevice> {
    const api = new HomeserverApi(options);
    const opened = await openStore({ ...options, api });
    if (!opened) return { status: "unusable" };
    const { database, machine } = opened;
    const { matrixUserId, deviceId, recoveryKey } = options;
    const accountData = new AccountData(api, matrixUserId);
    const device = new PersonDevice(options, {
      database,
      machine,
      api,
      accountKeys: new AccountKeys({ machine, api, accountData, recoveryKey }),
      mark: new StoreMark(database, accountData, deviceId),
    });
    try {
      const status = await device.begin();
      if (status === "running") return { status, device };
      await machine.close();
      await removeStore(options.store.path);
      return { status };
    } catch (error) {
      if (error instanceof DeviceProcessError) throw error;
      await machine.close();
      if (error instanceof HomeserverError && error.signedOut) {
        return { status: "signed-out" };
      }
      throw error;
    }
  }

  /** Resolves when the device stops by itself or is closed, and why. */
  get ended(): Promise<StoppedDevice> {
    return this.stopped.promise;
  }

  /** Whether the last sync with the homeserver worked. */
  get inSync(): boolean {
    return this.syncing;
  }

  pendingApproval(): PendingApproval | undefined {
    return this.verifications.pending();
  }

  answerApproval(id: string, matches: boolean): Promise<boolean> {
    return this.verifications.answer(id, matches);
  }

  /** Send as the person; resolves with the event's id. */
  send(input: {
    roomId: string;
    transactionId: string;
    type: string;
    content: Record<string, unknown>;
  }): Promise<string> {
    return this.rooms.send(input);
  }

  readRoom(input: {
    roomId: string;
    limit: number;
    before?: string | undefined;
  }): Promise<RoomPage> {
    return this.reader.page(input);
  }

  /** Follow a room as it changes, until the returned function is called. */
  watch(roomId: string, listener: (update: RoomUpdate) => void): () => void {
    const listeners = this.watchers.get(roomId) ?? new Set();
    this.watchers.set(roomId, listeners.add(listener));
    return (): void => {
      listeners.delete(listener);
      if (listeners.size === 0) this.watchers.delete(roomId);
    };
  }

  async close(): Promise<void> {
    this.stopping.abort();
    await this.parts.machine.close();
    await this.backups.idle();
    this.stopped.resolve({ reason: "closed" });
  }

  /** What `open` does with a new device; nothing else calls it. */
  async begin(): Promise<"running" | "elsewhere" | "unusable"> {
    const status = await this.prepare();
    if (status === "running") this.start();
    return status;
  }

  /** Check the store against the account, and set the person's keys up. */
  private async prepare(): Promise<"running" | "elsewhere" | "unusable"> {
    const { database, machine, api, accountKeys, mark } = this.parts;
    const published = await publishedKeys(
      api,
      machine.matrixUserId,
      machine.deviceId,
    );
    // The device published keys that are not in this store: that one is gone.
    const { deviceKey } = published;
    if (deviceKey !== undefined && deviceKey !== machine.identityKey) {
      return "unusable";
    }
    if (!(await mark.matches())) return "unusable";
    if (published.accountHasIdentity && !(await accountKeys.held())) {
      return "elsewhere";
    }
    await mark.renew();
    await machine.call((olm) =>
      olm.registerRoomKeyUpdatedCallback((keys) => this.gotRoomKeys(keys)),
    );
    if (database.read("keys") === "ready") {
      await accountKeys.resumeBackup();
      return "running";
    }
    if (published.accountHasIdentity) await accountKeys.restore();
    else await accountKeys.create();
    await database.write({ keys: "ready" });
    return "running";
  }

  private start(): void {
    void this.run().then(
      () => undefined,
      (error: unknown) => {
        this.syncing = false;
        const signedOut = error instanceof HomeserverError;
        this.stopped.resolve(
          signedOut ? { reason: "signed-out" } : { reason: "failed", error },
        );
      },
    );
  }

  private async run(): Promise<void> {
    let retryMs = SYNC_RETRY_MS;
    while (!this.isClosing()) {
      try {
        await this.sync();
        // What came while the homeserver was away may have been passed over.
        if (!this.syncing) this.allChanged();
        this.syncing = true;
        retryMs = SYNC_RETRY_MS;
        if (this.parts.mark.isDue) await this.parts.mark.renew();
      } catch (error) {
        if (this.isClosing()) return;
        if (error instanceof DeviceProcessError) throw error;
        if (error instanceof HomeserverError && error.signedOut) throw error;
        if (this.syncing) {
          this.logger.warn("A person's device lost its homeserver", { error });
        }
        this.syncing = false;
        await this.pause(retryMs);
        retryMs = Math.min(retryMs * 2, SYNC_RETRY_CAP_MS);
      }
    }
  }

  private isClosing(): boolean {
    return this.stopping.signal.aborted;
  }

  /** Wait, or stop waiting when the device closes. */
  private async pause(ms: number): Promise<void> {
    const { signal } = this.stopping;
    if (signal.aborted) return;
    const over = Promise.withResolvers<void>();
    const timer = setTimeout(over.resolve, ms);
    signal.addEventListener("abort", () => over.resolve(), { once: true });
    await over.promise;
    clearTimeout(timer);
  }

  /** One round with the homeserver: keys first, then the place in its feed. */
  private async sync(): Promise<void> {
    const { database, api, machine } = this.parts;
    const since = database.read("position");
    const sync = syncSchema.parse(
      await api.request("GET", ["sync"], {
        query: {
          filter: SYNC_FILTER,
          since,
          // The first round after a start answers at once.
          timeout: String(this.syncing ? SYNC_WAIT_MS : 0),
        },
        signal: this.stopping.signal,
        limitMs: SYNC_WAIT_MS * 2,
      }),
    );
    // The library takes the keys, and they are on disk, before the position
    // moves on: the homeserver then deletes them.
    const news = await this.takeKeys(sync);
    if (sync.next_batch !== since) {
      await database.write({ position: sync.next_batch });
    }
    await this.tellRooms(sync);
    if (news || this.verifications.active) await this.verifications.advance();
    if (!news) return;
    // Also makes new sessions with devices that lost theirs.
    await machine.openSessions([]);
    this.backUp();
  }

  /**
   * Hand the library what arrived for this device. Each call costs it all its
   * one-time keys again, so it is skipped when there is nothing in it.
   */
  private async takeKeys(sync: Sync): Promise<boolean> {
    const { changed, left } = sync.device_lists;
    const keysLeft = JSON.stringify([
      sync.device_one_time_keys_count,
      sync.device_unused_fallback_key_types,
    ]);
    const { events } = sync.to_device;
    const news =
      events.length > 0 ||
      changed.length > 0 ||
      left.length > 0 ||
      keysLeft !== this.keysLeft;
    if (!news) return false;
    const fallback = sync.device_unused_fallback_key_types;
    await this.parts.machine.call((machine) =>
      machine.receiveSyncChanges(
        JSON.stringify(events),
        new DeviceLists(userIds(changed), userIds(left)),
        new Map(Object.entries(sync.device_one_time_keys_count)),
        fallback && new Set(fallback),
        decryptionSettings(),
      ),
    );
    this.keysLeft = keysLeft;
    return true;
  }

  private async tellRooms(sync: Sync): Promise<void> {
    for (const [roomId, room] of Object.entries(sync.rooms.join)) {
      const { events, limited } = room.timeline;
      const timeline = parsedEvents(events);
      const factsChanged = [
        ...parsedEvents(room.state.events),
        ...timeline,
      ].some((event) => ROOM_FACT_TYPES.includes(event.type));
      if (limited || factsChanged) this.rooms.forget(roomId);
      if (!this.watchers.has(roomId)) continue;
      if (limited) {
        this.changed(roomId);
        continue;
      }
      for (const event of timeline) {
        if (event.state_key !== undefined) continue;
        const message = await this.reader.message(roomId, event);
        this.tell(roomId, { type: "message", message });
      }
    }
  }

  /** Messages that came before their keys can be read now. */
  private gotRoomKeys(keys: RoomKeyInfo[]): Promise<void> {
    const rooms = new Set(keys.map((key) => key.roomId.toString()));
    // Told once the keys are on disk, not from inside the library.
    setImmediate(() => {
      rooms.forEach((roomId) => this.changed(roomId));
      this.backUp();
    });
    return Promise.resolve();
  }

  private allChanged(): void {
    for (const roomId of this.watchers.keys()) this.changed(roomId);
  }

  private changed(roomId: string): void {
    this.tell(roomId, { type: "changed" });
  }

  private tell(roomId: string, update: RoomUpdate): void {
    for (const listener of this.watchers.get(roomId) ?? []) listener(update);
  }

  /** Copy new room keys to the account's key backup, one run at a time. */
  private backUp(): void {
    void this.backups.run(async () => {
      try {
        await this.backUpAll();
      } catch (error) {
        if (this.isClosing()) return;
        if (error instanceof DeviceProcessError) {
          this.stopped.resolve({ reason: "failed", error });
          return;
        }
        // Tried again with the next keys, and when the device next starts.
        this.logger.warn("Could not back up a person's room keys", { error });
      }
    });
  }

  private async backUpAll(): Promise<void> {
    const { machine, accountKeys } = this.parts;
    const request = await machine.call((olm) => olm.backupRoomKeys());
    if (!request) return;
    try {
      await machine.send(request);
    } catch (error) {
      if (!(error instanceof HomeserverError)) throw error;
      // The person's app replaced the backup: use the new one if the brain
      // has its key, and otherwise stop copying.
      if (
        !["M_NOT_FOUND", "M_WRONG_ROOM_KEYS_VERSION"].includes(error.code ?? "")
      ) {
        throw error;
      }
      await machine.call((olm) => olm.disableBackup());
      if (!(await accountKeys.useBackup())) return;
    }
    await this.backUpAll();
  }
}

export interface StoppedDevice {
  reason: "closed" | "signed-out" | "failed";
  error?: unknown;
}
