import {
  ClientEvent,
  createClient,
  MatrixError,
  type AuthDict,
  type MatrixClient,
} from "matrix-js-sdk";
import {
  decodeRecoveryKey,
  type CryptoApi,
} from "matrix-js-sdk/lib/crypto-api";
import { logger as matrixSDKLogger } from "matrix-js-sdk/lib/logger";
import { z } from "@brains/utils/zod";
import type { PersonSession } from "./person-sign-in";

const interactiveAuthSchema = z.object({ session: z.string() });

let quieted = false;
function quietMatrixSdk(): void {
  if (quieted) return;
  quieted = true;
  // The setter is untyped on the exported logger; the chat adapter sets it the same way.
  const setLevel: unknown = Reflect.get(matrixSDKLogger, "setLevel");
  if (typeof setLevel === "function")
    setLevel.call(matrixSDKLogger, "error", false);
}

/** A device that sees to an account's keys, and keeps nothing on disk. */
export interface KeysClient {
  client: MatrixClient;
  crypto: CryptoApi;
  storageKey: Uint8Array<ArrayBuffer>;
}

export async function startKeysClient(options: {
  homeserverUrl: string;
  session: PersonSession;
  /** Opens the account's secret storage, or will once keys are made. */
  recoveryKey: string;
}): Promise<KeysClient> {
  quietMatrixSdk();
  const { session } = options;
  const storageKey = decodeRecoveryKey(options.recoveryKey);
  const client = createClient({
    baseUrl: options.homeserverUrl,
    userId: session.userId,
    accessToken: session.accessToken,
    deviceId: session.deviceId,
    cryptoCallbacks: {
      // matrix-js-sdk asks for it whenever it reads or writes secrets.
      getSecretStorageKey: async ({ keys }) => {
        const keyId = Object.keys(keys)[0];
        return keyId ? [keyId, storageKey] : null;
      },
    },
  });
  try {
    await client.initRustCrypto({ useIndexedDB: false });
    await startSync(client);
    const crypto = client.getCrypto();
    if (!crypto) throw new Error("Matrix encryption did not start");
    return { client, crypto, storageKey };
  } catch (error) {
    client.stopClient();
    throw error;
  }
}

/** Uploads an identity, with what the homeserver asked to confirm it. */
export type UploadIdentity = (auth: AuthDict | null) => Promise<void>;

/**
 * Make an account's keys anew: secret storage, the identity and the backup of
 * room keys. What opens the identity is stored before it is published.
 */
export async function makeKeys(
  { crypto, storageKey }: KeysClient,
  uploadIdentity: (upload: UploadIdentity) => Promise<void>,
): Promise<void> {
  await crypto.bootstrapSecretStorage({
    createSecretStorageKey: async () => ({ privateKey: storageKey }),
    setupNewSecretStorage: true,
  });
  // Secret storage is there, so the private keys go into it first.
  await crypto.bootstrapCrossSigning({
    setupNewCrossSigning: true,
    authUploadDeviceSigningKeys: uploadIdentity,
  });
  await crypto.resetKeyBackup();
  await crypto.checkKeyBackupAndEnable();
}

/** The confirmation the homeserver asks for before it does this, if it does. */
export async function confirmationAskedBy(
  request: Promise<unknown>,
): Promise<string | undefined> {
  try {
    await request;
    return undefined;
  } catch (error) {
    const asked = interactiveAuthSchema.safeParse(
      error instanceof MatrixError ? error.data : undefined,
    );
    if (!asked.success) throw error;
    return asked.data.session;
  }
}

/** Start syncing; secret storage writes wait for their echo in a sync. */
async function startSync(client: MatrixClient): Promise<void> {
  const prepared = new Promise<void>((resolve) => {
    client.once(ClientEvent.Sync, () => resolve());
  });
  await client.startClient({ initialSyncLimit: 1 });
  await prepared;
}
