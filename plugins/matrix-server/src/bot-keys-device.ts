import { ClientEvent, createClient, type MatrixClient } from "matrix-js-sdk";
import { decodeRecoveryKey } from "matrix-js-sdk/lib/crypto-api";
import { logger as matrixSDKLogger } from "matrix-js-sdk/lib/logger";
import type { KeysDevice, KeysOutcome } from "./bot-keys";
import type { PersonSession } from "./person-sign-in";

export interface SetUpBotKeysOptions {
  homeserverUrl: string;
  session: PersonSession;
  /** The recovery key the brain holds for its bot, if any. */
  recoveryKey?: string | undefined;
}

let quieted = false;
function quietMatrixSdk(): void {
  if (quieted) return;
  quieted = true;
  // The setter is untyped on the exported logger; the chat adapter sets it the same way.
  const setLevel: unknown = Reflect.get(matrixSDKLogger, "setLevel");
  if (typeof setLevel === "function")
    setLevel.call(matrixSDKLogger, "error", false);
}

/**
 * Start the bot's keys device and make sure its account's keys are set up,
 * by the brain when no one has yet. It keeps nothing on disk: each start of
 * the brain gives the bot a fresh one.
 */
export async function setUpBotKeys(
  options: SetUpBotKeysOptions,
): Promise<{ outcome: KeysOutcome; device: KeysDevice }> {
  quietMatrixSdk();
  // The secret storage key in use: the held recovery key, or one the brain
  // creates below. matrix-js-sdk asks for it whenever it reads secrets.
  let storageKey: Uint8Array<ArrayBuffer> | undefined = options.recoveryKey
    ? decodeRecoveryKey(options.recoveryKey)
    : undefined;
  const client = createClient({
    baseUrl: options.homeserverUrl,
    userId: options.session.userId,
    accessToken: options.session.accessToken,
    deviceId: options.session.deviceId,
    cryptoCallbacks: {
      getSecretStorageKey: async ({ keys }) => {
        const keyId = Object.keys(keys)[0];
        return keyId && storageKey ? [keyId, storageKey] : null;
      },
    },
  });
  const device: KeysDevice = {
    stop: () => client.stopClient(),
    crossSign: async (deviceId): Promise<void> => {
      const crypto = client.getCrypto();
      if (!crypto) throw new Error("Matrix encryption did not start");
      // Fetch the account's devices fresh, so the new one is known.
      await crypto.getUserDeviceInfo([options.session.userId], true);
      await crypto.crossSignDevice(deviceId);
    },
  };
  try {
    await client.initRustCrypto({ useIndexedDB: false });
    await startSync(client);
    const crypto = client.getCrypto();
    if (!crypto) throw new Error("Matrix encryption did not start");

    const hasKeys = await crypto.userHasCrossSigningKeys(
      options.session.userId,
      true,
    );
    if (!hasKeys) {
      let recoveryKey: string | undefined;
      // A first upload of cross-signing keys needs no re-authentication.
      await crypto.bootstrapCrossSigning({
        authUploadDeviceSigningKeys: async (makeRequest) => {
          await makeRequest(null);
        },
      });
      await crypto.bootstrapSecretStorage({
        createSecretStorageKey: async () => {
          const key = await crypto.createRecoveryKeyFromPassphrase();
          storageKey = key.privateKey;
          recoveryKey = key.encodedPrivateKey;
          return key;
        },
        setupNewKeyBackup: true,
      });
      await crypto.checkKeyBackupAndEnable();
      if (!recoveryKey) throw new Error("No recovery key was created");
      return { outcome: { status: "created", recoveryKey }, device };
    }
    if (!storageKey) return { outcome: { status: "elsewhere" }, device };

    // Reads the cross-signing keys from secret storage and signs this device.
    await crypto.bootstrapCrossSigning({});
    await crypto.checkKeyBackupAndEnable();
    return { outcome: { status: "restored" }, device };
  } catch (error) {
    device.stop();
    throw error;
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
