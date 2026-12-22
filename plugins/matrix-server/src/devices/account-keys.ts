import {
  BackupDecryptionKey,
  DeviceId,
  RoomId,
  UserId,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { z } from "@brains/utils/zod";
import type { CryptoMachine } from "./crypto-machine";
import type { HomeserverApi } from "./homeserver-api";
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
const backedUpRoomsSchema = z.object({
  rooms: z
    .record(
      z.string(),
      z.object({ sessions: z.record(z.string(), backedUpSessionSchema) }),
    )
    .default({}),
});
type BackedUpSession = z.output<typeof backedUpSessionSchema>;
type RoomSessions = Record<string, Record<string, BackedUpSession>>;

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

  /** Whether the recovery key still opens the account's secrets. */
  async held(): Promise<boolean> {
    return (await this.secrets()) !== undefined;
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
    await this.importBackup();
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

  /** Every room key in the backup, so older messages can be read. */
  async importBackup(): Promise<void> {
    await this.importFrom([], (answer) =>
      Object.fromEntries(
        Object.entries(backedUpRoomsSchema.parse(answer).rooms).map(
          ([roomId, { sessions }]) => [roomId, sessions],
        ),
      ),
    );
  }

  /** One session's key; false when the backup has none this device can use. */
  importSession(roomId: string, sessionId: string): Promise<boolean> {
    return this.importFrom([roomId, sessionId], (answer) => ({
      [roomId]: { [sessionId]: backedUpSessionSchema.parse(answer) },
    }));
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

  private async importFrom(
    path: string[],
    sessionsIn: (answer: unknown) => RoomSessions,
  ): Promise<boolean> {
    const { key, version } = await this.machine.call(async (machine) => {
      const keys = await machine.getBackupKeys();
      return { key: keys.decryptionKey, version: keys.backupVersion };
    });
    if (!key || !version) return false;
    const answer = await this.api.find(["room_keys", "keys", ...path], {
      version,
    });
    if (answer === undefined) return false;
    const rooms = new Map(
      Object.entries(sessionsIn(answer)).map(([roomId, sessions]) => [
        new RoomId(roomId),
        new Map(
          Object.entries(sessions).flatMap(([sessionId, session]) => {
            const opened = openSession(key, session);
            return opened
              ? [
                  [
                    sessionId,
                    { ...opened, session_id: sessionId, room_id: roomId },
                  ] as const,
                ]
              : [];
          }),
        ),
      ]),
    );
    const result = await this.machine.call((machine) =>
      machine.importBackedUpRoomKeys(rooms, () => undefined, version),
    );
    return result.importedCount > 0;
  }
}

/** A backed-up session's key; one written for another backup key is skipped. */
function openSession(
  key: BackupDecryptionKey,
  { session_data }: BackedUpSession,
): Record<string, unknown> | undefined {
  try {
    return z
      .record(z.string(), z.unknown())
      .parse(
        JSON.parse(
          key.decryptV1(
            session_data.ephemeral,
            session_data.mac,
            session_data.ciphertext,
          ),
        ),
      );
  } catch {
    // Whoever writes to the backup can put anything there. One entry that
    // does not open must not keep the person's other keys from coming in.
    return undefined;
  }
}
