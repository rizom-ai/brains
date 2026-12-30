import {
  BackupDecryptionKey,
  DeviceId,
  RoomId,
  UserId,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { z } from "@brains/utils/zod";
import type { CryptoMachine } from "./crypto-machine";
import { HomeserverError, type HomeserverApi } from "./homeserver-api";
import { JsonReader } from "./json-reader";
import { SecretStorage, type AccountData } from "./secret-storage";

const SECRETS = {
  master: "m.cross_signing.master",
  selfSigning: "m.cross_signing.self_signing",
  userSigning: "m.cross_signing.user_signing",
  backup: "m.megolm_backup.v1",
};
const BACKUP_ALGORITHM = "m.megolm_backup.v1.curve25519-aes-sha2";

const queriedKeysSchema = z.object({
  master_keys: z.record(z.string(), z.unknown()).default({}),
  device_keys: z
    .record(
      z.string(),
      z.record(
        z.string(),
        z.object({ keys: z.record(z.string(), z.string()) }),
      ),
    )
    .default({}),
});

const backupVersionSchema = z.object({
  version: z.string(),
  auth_data: z.object({ public_key: z.string() }),
});
const createdVersionSchema = z.object({ version: z.string() });

const backedUpSessionSchema = z.object({
  session_data: z.object({
    ephemeral: z.string(),
    mac: z.string(),
    ciphertext: z.string(),
  }),
});

/** One room key as the backup has it, sealed. */
interface BackedUpKey {
  roomId: string;
  sessionId: string;
  session: unknown;
}

/** How far a device is with the keys of a backup. */
const progressSchema = z.object({ version: z.string(), done: z.number() });

/** Few enough to be a moment's work on a slow server. */
const KEYS_AT_ONCE = 50;
/** A homeserver may need a while to put a long history together. */
const HISTORY_LIMIT_MS = 10 * 60_000;

/** What the homeserver knows of the account's and this device's keys. */
export interface PublishedKeys {
  accountHasIdentity: boolean;
  /** The device's own identity key, once it published one. */
  deviceKey?: string | undefined;
}

export async function publishedKeys(
  api: HomeserverApi,
  matrixUserId: string,
  deviceId: string,
): Promise<PublishedKeys> {
  const { master_keys, device_keys } = queriedKeysSchema.parse(
    await api.request("POST", ["keys", "query"], {
      body: { device_keys: { [matrixUserId]: [] } },
    }),
  );
  return {
    accountHasIdentity: master_keys[matrixUserId] !== undefined,
    deviceKey:
      device_keys[matrixUserId]?.[deviceId]?.keys[`ed25519:${deviceId}`],
  };
}

/** A person's cross-signing identity and key backup, as their device has them. */
export class AccountKeys {
  private readonly machine: CryptoMachine;
  private readonly api: HomeserverApi;
  private readonly accountData: AccountData;
  private readonly recoveryKey: string;
  private takingBatch = false;

  constructor(options: {
    machine: CryptoMachine;
    api: HomeserverApi;
    accountData: AccountData;
    recoveryKey: string;
  }) {
    this.machine = options.machine;
    this.api = options.api;
    this.accountData = options.accountData;
    this.recoveryKey = options.recoveryKey;
  }

  /** Whether the room keys the library tells of now are the backup's own. */
  get importing(): boolean {
    return this.takingBatch;
  }

  /** Whether the recovery key still opens the account's secrets. */
  async held(): Promise<boolean> {
    return (await this.secrets()) !== undefined;
  }

  /** Whether the account says where its secrets are, or that it has none. */
  tellsOfSecrets(): Promise<boolean> {
    return SecretStorage.isKnown(this.accountData);
  }

  /**
   * The account's first keys. What the recovery key opens is stored before
   * the identity is published, so an interrupted start is done over, and an
   * account never has an identity that the held key does not open.
   */
  async create(): Promise<void> {
    await this.machine.sendOutgoing();
    const requests = await this.machine.call((machine) =>
      machine.bootstrapCrossSigning(true),
    );
    const keys = await this.machine.call((machine) =>
      machine.exportCrossSigningKeys(),
    );
    if (!keys?.masterKey || !keys.self_signing_key || !keys.userSigningKey) {
      throw new Error("The crypto library made no cross-signing keys");
    }
    const storage = await SecretStorage.create(
      this.accountData,
      this.recoveryKey,
    );
    await storage.set(SECRETS.master, keys.masterKey);
    await storage.set(SECRETS.selfSigning, keys.self_signing_key);
    await storage.set(SECRETS.userSigning, keys.userSigningKey);
    await storage.publish();
    // A first identity needs no confirmation from the person.
    await this.api.request("POST", ["keys", "device_signing", "upload"], {
      body: requests.uploadSigningKeysRequest.body,
    });
    await this.machine.send(requests.uploadSignaturesRequest);
    await this.useBackup();
  }

  /**
   * Take the account's identity from its secret storage and sign this device
   * with it, so the person's other devices trust it without being asked.
   */
  async restore(): Promise<void> {
    const storage = await this.secrets();
    const [master, selfSigning, userSigning] = await Promise.all(
      [SECRETS.master, SECRETS.selfSigning, SECRETS.userSigning].map(
        async (name) => storage?.get(name),
      ),
    );
    const { matrixUserId, deviceId } = this.machine;
    await this.machine.call((machine) =>
      machine.updateTrackedUsers([new UserId(matrixUserId)]),
    );
    await this.machine.sendOutgoing();
    const taken = await this.machine.call((machine) =>
      machine.importCrossSigningKeys(master, selfSigning, userSigning),
    );
    if (!taken.hasMaster || !taken.hasSelfSigning || !taken.hasUserSigning) {
      throw new Error("The account's cross-signing keys could not be read");
    }
    const signature = await this.machine.call(async (machine) => {
      const device = await machine.getDevice(
        new UserId(matrixUserId),
        new DeviceId(deviceId),
      );
      if (!device) throw new Error("The device's own keys are not known yet");
      return device.verify();
    });
    await this.machine.send(signature);
    await this.useBackup();
  }

  /**
   * Back room keys up to the account's key backup, making one if there is
   * none. A backup whose key the brain does not have is left alone.
   */
  async useBackup(): Promise<boolean> {
    const storage = await this.secrets();
    if (!storage) return false;
    const stored = await storage.get(SECRETS.backup);
    const current = backupVersionSchema.safeParse(
      await this.api.find(["room_keys", "version"]),
    ).data;
    const key = stored
      ? BackupDecryptionKey.fromBase64(stored)
      : BackupDecryptionKey.createRandomKey();
    const publicKey = key.megolmV1PublicKey.publicKeyBase64;
    if (current && current.auth_data.public_key !== publicKey) return false;
    if (!stored) await storage.set(SECRETS.backup, key.toBase64());
    const version = current?.version ?? (await this.createBackup(publicKey));
    await this.machine.call(async (machine) => {
      await machine.saveBackupDecryptionKey(key, version);
      await machine.enableBackupV1(publicKey, version);
    });
    return true;
  }

  /** Go on with the backup the device used before it stopped. */
  async resumeBackup(): Promise<void> {
    await this.machine.call(async (machine) => {
      const { decryptionKey, backupVersion } = await machine.getBackupKeys();
      if (!decryptionKey || !backupVersion) return;
      await machine.enableBackupV1(
        decryptionKey.megolmV1PublicKey.publicKeyBase64,
        backupVersion,
      );
    });
  }

  /**
   * Every room key in the backup, so older messages can be read. They come in
   * a few at a time, with as long a rest after each as it took, and what
   * `keepProgress` gets is on disk together with the keys before it. Called
   * again with that, it goes on from there. The homeserver lists keys in a
   * fixed order; one that is added meanwhile makes some come in twice, which
   * does no harm.
   */
  async importBackup(options: {
    progress: string | undefined;
    keepProgress: (progress: string) => void;
    signal: AbortSignal;
  }): Promise<void> {
    const { keepProgress, signal } = options;
    const backup = await this.backup();
    if (!backup) return;
    const { version } = backup;
    const answer = await this.api
      .findText(["room_keys", "keys"], {
        query: { version },
        signal,
        limitMs: HISTORY_LIMIT_MS,
      })
      .catch((error: unknown) => {
        if (isBackupReplaced(error)) return undefined;
        throw error;
      });
    if (answer === undefined) return;
    const before = parsedProgress(options.progress);
    let done = before?.version === version ? before.done : 0;
    for (const keys of batches(keysIn(answer, done), KEYS_AT_ONCE)) {
      signal.throwIfAborted();
      const startedAt = performance.now();
      done += keys.length;
      await this.importKeys(backup, keys, () =>
        keepProgress(JSON.stringify({ version, done })),
      );
      await Bun.sleep(performance.now() - startedAt);
    }
  }

  /** One session's key; false when the backup has none this device can use. */
  async importSession(roomId: string, sessionId: string): Promise<boolean> {
    const backup = await this.backup();
    if (!backup) return false;
    const session = await this.api.find(
      ["room_keys", "keys", roomId, sessionId],
      { version: backup.version },
    );
    if (session === undefined) return false;
    return this.importKeys(backup, [{ roomId, sessionId, session }]);
  }

  private secrets(): Promise<SecretStorage | undefined> {
    return SecretStorage.open(this.accountData, this.recoveryKey);
  }

  private async createBackup(publicKey: string): Promise<string> {
    const signatures: unknown = JSON.parse(
      await this.machine.call(async (machine) =>
        (
          await machine.sign(JSON.stringify({ public_key: publicKey }))
        ).asJSON(),
      ),
    );
    const created = await this.api.request("POST", ["room_keys", "version"], {
      body: {
        algorithm: BACKUP_ALGORITHM,
        auth_data: { public_key: publicKey, signatures },
      },
    });
    return createdVersionSchema.parse(created).version;
  }

  /** The backup the device uses, with the key that opens it. */
  private backup(): Promise<Backup | undefined> {
    return this.machine.call(async (machine) => {
      const { decryptionKey, backupVersion } = await machine.getBackupKeys();
      return decryptionKey && backupVersion
        ? { key: decryptionKey, version: backupVersion }
        : undefined;
    });
  }

  /** `also` is written in the same unit. Whether any key could be used. */
  private async importKeys(
    { key, version }: Backup,
    keys: BackedUpKey[],
    also?: () => void,
  ): Promise<boolean> {
    return this.machine.call(async (machine) => {
      this.takingBatch = also !== undefined;
      try {
        const { totalCount } = await machine.importBackedUpRoomKeys(
          openedByRoom(key, keys),
          () => undefined,
          version,
        );
        also?.();
        return totalCount > 0;
      } finally {
        this.takingBatch = false;
      }
    });
  }
}

/** The person's app made a new backup, in place of the one asked for. */
export function isBackupReplaced(error: unknown): boolean {
  return (
    error instanceof HomeserverError &&
    ["M_NOT_FOUND", "M_WRONG_ROOM_KEYS_VERSION"].includes(error.code ?? "")
  );
}

interface Backup {
  key: BackupDecryptionKey;
  version: string;
}

function parsedProgress(
  progress: string | undefined,
): z.output<typeof progressSchema> | undefined {
  return progress ? progressSchema.parse(JSON.parse(progress)) : undefined;
}

/** The keys in the homeserver's answer, one by one, after the first `skip`. */
function* keysIn(
  answer: string,
  skip: number,
): Generator<BackedUpKey, void, undefined> {
  const reader = new JsonReader(answer);
  let passed = 0;
  for (const part of reader.members()) {
    if (part !== "rooms") {
      reader.skip();
      continue;
    }
    for (const roomId of reader.members()) {
      for (const field of reader.members()) {
        if (field !== "sessions") {
          reader.skip();
          continue;
        }
        for (const sessionId of reader.members()) {
          if (passed < skip) reader.skip();
          else yield { roomId, sessionId, session: reader.value() };
          passed += 1;
        }
      }
    }
  }
}

function* batches<T>(
  items: Iterable<T>,
  size: number,
): Generator<T[], void, undefined> {
  let batch: T[] = [];
  for (const item of items) {
    batch.push(item);
    if (batch.length < size) continue;
    yield batch;
    batch = [];
  }
  if (batch.length > 0) yield batch;
}

function openedByRoom(
  key: BackupDecryptionKey,
  keys: BackedUpKey[],
): Map<RoomId, Map<string, Record<string, unknown>>> {
  const roomIds = new Set(keys.map(({ roomId }) => roomId));
  return new Map(
    [...roomIds].flatMap((roomId) => {
      const id = readRoomId(roomId);
      const inRoom = keys.filter((one) => one.roomId === roomId);
      return id
        ? [[id, new Map(inRoom.flatMap((one) => opened(key, one)))]]
        : [];
    }),
  );
}

function readRoomId(roomId: string): RoomId | undefined {
  try {
    return new RoomId(roomId);
  } catch {
    return undefined;
  }
}

/**
 * A backed-up key, opened. Whoever writes to the backup can put anything
 * there: one entry that does not open must not keep the others from coming in.
 */
function opened(
  key: BackupDecryptionKey,
  { roomId, sessionId, session }: BackedUpKey,
): [string, Record<string, unknown>][] {
  const sealed = backedUpSessionSchema.safeParse(session).data?.session_data;
  if (!sealed) return [];
  try {
    const content = z
      .record(z.string(), z.unknown())
      .parse(
        JSON.parse(
          key.decryptV1(sealed.ephemeral, sealed.mac, sealed.ciphertext),
        ),
      );
    return [
      [sessionId, { ...content, session_id: sessionId, room_id: roomId }],
    ];
  } catch (error) {
    // A crash of the library is no matter of this one entry.
    if (error instanceof WebAssembly.RuntimeError) throw error;
    return [];
  }
}
