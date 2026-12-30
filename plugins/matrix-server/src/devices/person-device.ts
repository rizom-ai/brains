import {
  DeviceLists,
  type RoomKeyInfo,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { SerialQueue } from "@brains/utils/serial-queue";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { AccountKeys, isBackupReplaced, publishedKeys } from "./account-keys";
import { userIds, type CryptoMachine } from "./crypto-machine";
import {
  openStore,
  removeStore,
  StoreInDoubtError,
  type DeviceStoreOptions,
} from "./device-store";
import { DeviceVerifications } from "./device-verifications";
import { HomeserverApi, HomeserverError } from "./homeserver-api";
import { ROOM_FACT_TYPES, RoomEncryption } from "./room-encryption";
import type {
  PendingApproval,
  RoomMessage,
  RoomPage,
  RoomUpdate,
} from "./protocol";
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
const OLD_KEYS_RETRY_CAP_MS = 5 * 60_000;

/**
 * How opening a device ended.
 * - `running`: it runs, with the person's keys, until it is closed.
 * - `elsewhere`: another app holds the keys of the account.
 * - `unusable`: its store is gone, damaged or older than the account knows
 *   it, or keeps ending the process; the person needs a new device. A store
 *   that may still be the one in use is a `StoreInDoubtError` instead.
 * - `signed-out`: its session ended.
 * - `held-back`: its data ended the process before; it has to wait.
 */
export type OpenedDevice =
  | { status: "running"; device: PersonDevice }
  | { status: "elsewhere" | "unusable" | "signed-out" | "held-back" };

/**
 * How a device that was opened runs. It is `behind` until a sync with the
 * homeserver works and again when one fails, and tries until it is told to
 * close, is signed out or cannot go on.
 */
export type DeviceRunState = "opening" | "behind" | "in-sync" | "over";

export const deviceRunMachine: StateMachine<
  DeviceRunState,
  "start" | "catch-up" | "lose" | "end"
> = defineStateMachine({
  name: "running device",
  initial: ["opening"],
  states: ["opening", "behind", "in-sync", "over"],
  steps: {
    start: { from: ["opening"], to: "behind" },
    "catch-up": { from: ["behind", "in-sync"], to: "in-sync" },
    lose: { from: ["behind", "in-sync"], to: "behind" },
    end: { from: ["opening", "behind", "in-sync", "over"], to: "over" },
  },
});

export interface PersonDeviceOptions extends Omit<DeviceStoreOptions, "api"> {
  homeserverUrl: string;
  accessToken: string;
  recoveryKey: string;
  /** Shared by the devices of a process: one long history at a time. */
  histories?: SerialQueue | undefined;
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
  private readonly histories: SerialQueue;
  private history: Promise<void> = Promise.resolve();
  /** What the last sync said of the keys the homeserver has left. */
  private keysLeft: string | undefined;
  private state: DeviceRunState = "opening";

  private constructor(options: PersonDeviceOptions, parts: Parts) {
    this.deviceId = options.deviceId;
    this.parts = parts;
    this.logger = options.logger;
    this.histories = options.histories ?? new SerialQueue();
    this.verifications = new DeviceVerifications(parts.machine);
    this.rooms = new RoomEncryption(parts.machine, parts.api);
    this.reader = new RoomReader(parts.machine, parts.api, parts.accountKeys);
  }

  static async open(options: PersonDeviceOptions): Promise<OpenedDevice> {
    const { matrixUserId, deviceId, recoveryKey } = options;
    const api = new HomeserverApi(options);
    const opened = await openStore({ ...options, api }).catch(
      async (error: unknown) => {
        if (!(error instanceof StoreInDoubtError)) throw error;
        if (await isSignedOut(api, matrixUserId, deviceId)) {
          return { status: "signed-out" as const };
        }
        throw error;
      },
    );
    if (opened.status !== "open") return { status: opened.status };
    const { database, machine } = opened;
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
    return this.state === "in-sync";
  }

  /** Whether keys of before this device are still coming in. */
  get takingOldKeys(): boolean {
    return this.parts.database.read("old_keys") !== undefined;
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

  findMessage(input: {
    roomId: string;
    eventId: string;
  }): Promise<RoomMessage> {
    return this.reader.find(input.roomId, input.eventId);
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
    await this.history;
    this.end({ reason: "closed" });
  }

  /** Whoever watched a room hears of the end, and of nothing after it. */
  private end(stopped: StoppedDevice): void {
    this.state = deviceRunMachine.take(this.state, "end");
    this.stopped.resolve(stopped);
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
    const found = await mark.compare();
    if (found === "outdated") return "unusable";
    if (found === "in-doubt") {
      throw new StoreInDoubtError(
        "The account does not say which store its device uses",
      );
    }
    if (published.accountHasIdentity && !(await accountKeys.held())) {
      const isSetUp = database.read("keys") === "ready";
      if (isSetUp && !(await accountKeys.tellsOfSecrets())) {
        throw new StoreInDoubtError(
          "The account does not say who holds its keys",
        );
      }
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
    await database.write({
      keys: "ready",
      // None are in yet; they come in while the device runs.
      old_keys: published.accountHasIdentity ? "" : undefined,
    });
    return "running";
  }

  private start(): void {
    this.state = deviceRunMachine.take(this.state, "start");
    if (this.takingOldKeys) {
      this.history = this.takeOldKeys().catch((error: unknown) =>
        this.end({ reason: "failed", error }),
      );
    }
    void this.run().then(
      () => undefined,
      (error: unknown) => {
        const signedOut = error instanceof HomeserverError;
        this.end(
          signedOut ? { reason: "signed-out" } : { reason: "failed", error },
        );
      },
    );
  }

  /**
   * Take in the keys of the account's backup behind the running device, from
   * wherever the last start left off. A page read meanwhile asks the backup
   * for the keys it needs itself.
   */
  private async takeOldKeys(): Promise<void> {
    const { accountKeys, database } = this.parts;
    const { signal } = this.stopping;
    let retryMs = SYNC_RETRY_MS;
    // Closing gives the store up: it cannot be asked any more then.
    while (!this.isClosing() && this.takingOldKeys) {
      try {
        await this.histories.run(
          () =>
            accountKeys.importBackup({
              progress: database.read("old_keys"),
              keepProgress: (old_keys) => database.keep({ old_keys }),
              signal,
            }),
          signal,
        );
        await database.write({ old_keys: undefined });
        this.allChanged();
      } catch (error) {
        if (this.isClosing()) return;
        if (error instanceof DeviceProcessError) throw error;
        this.logger.warn("Could not take in a person's older room keys", {
          error,
        });
        await this.pause(retryMs);
        retryMs = Math.min(retryMs * 2, OLD_KEYS_RETRY_CAP_MS);
      }
    }
  }

  private async run(): Promise<void> {
    let retryMs = SYNC_RETRY_MS;
    while (!this.isClosing()) {
      try {
        await this.sync();
        // What came while the homeserver was away may have been passed over.
        if (!this.inSync) this.allChanged();
        // Nothing brings a device back that is over.
        this.state =
          deviceRunMachine.next(this.state, "catch-up") ?? this.state;
        retryMs = SYNC_RETRY_MS;
        if (this.parts.mark.isDue) await this.parts.mark.renew();
      } catch (error) {
        if (this.isClosing()) return;
        if (error instanceof DeviceProcessError) throw error;
        if (error instanceof HomeserverError && error.signedOut) throw error;
        if (this.inSync) {
          this.logger.warn("A person's device lost its homeserver", { error });
        }
        this.state = deviceRunMachine.next(this.state, "lose") ?? this.state;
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
          timeout: String(this.state === "behind" ? 0 : SYNC_WAIT_MS),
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
    // A page fetches the old keys it needs, and the backup has them already.
    if (this.parts.accountKeys.importing) return Promise.resolve();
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
    if (this.state === "over") return;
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
          this.end({ reason: "failed", error });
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
      // Use the new backup if the brain has its key; otherwise stop copying.
      if (!isBackupReplaced(error)) throw error;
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

async function isSignedOut(
  api: HomeserverApi,
  matrixUserId: string,
  deviceId: string,
): Promise<boolean> {
  try {
    await publishedKeys(api, matrixUserId, deviceId);
    return false;
  } catch (error) {
    return error instanceof HomeserverError && error.signedOut;
  }
}
