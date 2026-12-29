import {
  ClientEvent,
  createClient,
  MatrixError,
  type AuthDict,
  type MatrixClient,
} from "matrix-js-sdk";
import { decodeRecoveryKey } from "matrix-js-sdk/lib/crypto-api";
import { logger as matrixSDKLogger } from "matrix-js-sdk/lib/logger";
import { z } from "@brains/utils/zod";
import type { KeysDevice, KeysOutcome, KeysToSetUp } from "./bot-keys";

export interface SetUpBotKeysOptions extends KeysToSetUp {
  homeserverUrl: string;
  /** The bot's password, which replacing its keys asks for. */
  password: string;
}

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

/**
 * Start the bot's keys device and make sure its account's keys are set up,
 * by the brain when no one has yet. It keeps nothing on disk: each start of
 * the brain gives the bot a fresh one.
 *
 * What the recovery key opens is stored before the account's identity is
 * published, so a set-up that is interrupted before that is done over, and
 * one interrupted after it is gone on with.
 */
export async function setUpBotKeys(
  options: SetUpBotKeysOptions,
): Promise<{ outcome: KeysOutcome; device: KeysDevice }> {
  quietMatrixSdk();
  const { session, isHeld, mayReplace } = options;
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
  const device: KeysDevice = {
    stop: () => client.stopClient(),
    crossSign: async (deviceId): Promise<void> => {
      const crypto = client.getCrypto();
      if (!crypto) throw new Error("Matrix encryption did not start");
      // Fetch the account's devices fresh, so the new one is known.
      await crypto.getUserDeviceInfo([session.userId], true);
      await crypto.crossSignDevice(deviceId);
    },
  };
  try {
    await client.initRustCrypto({ useIndexedDB: false });
    await startSync(client);
    const crypto = client.getCrypto();
    if (!crypto) throw new Error("Matrix encryption did not start");

    const hasKeys = await crypto.userHasCrossSigningKeys(session.userId, true);
    if (hasKeys && (isHeld || (await opensKeys(client, storageKey)))) {
      // Reads the cross-signing keys from secret storage and signs this device.
      await crypto.bootstrapCrossSigning({});
      // How far an interrupted set-up came with its backup is not known.
      if (!isHeld) await crypto.resetKeyBackup();
      await crypto.checkKeyBackupAndEnable();
      return { outcome: { status: "restored" }, device };
    }
    if (hasKeys && !mayReplace)
      return { outcome: { status: "elsewhere" }, device };

    await crypto.bootstrapSecretStorage({
      createSecretStorageKey: async () => ({ privateKey: storageKey }),
      setupNewSecretStorage: true,
    });
    // Secret storage is there, so the private keys go into it first.
    await crypto.bootstrapCrossSigning({
      setupNewCrossSigning: true,
      authUploadDeviceSigningKeys: (makeRequest) =>
        withPassword(makeRequest, {
          user: session.userId,
          password: options.password,
        }),
    });
    await crypto.resetKeyBackup();
    await crypto.checkKeyBackupAndEnable();
    return { outcome: { status: "created" }, device };
  } catch (error) {
    device.stop();
    throw error;
  }
}

/** Whether the key opens the account's cross-signing keys. */
async function opensKeys(
  client: MatrixClient,
  storageKey: Uint8Array<ArrayBuffer>,
): Promise<boolean> {
  const [, info] = (await client.secretStorage.getKey()) ?? [];
  // Without a check on it, there is no telling whether a key is the one.
  if (!info?.mac || !(await client.secretStorage.checkKey(storageKey, info)))
    return false;
  const status = await client.getCrypto()?.getCrossSigningStatus();
  return status?.privateKeysInSecretStorage ?? false;
}

/**
 * Upload cross-signing keys. The first ones of an account go without
 * confirmation; for those that replace others the homeserver asks for the
 * password.
 */
async function withPassword(
  upload: (auth: AuthDict | null) => Promise<void>,
  { user, password }: { user: string; password: string },
): Promise<void> {
  try {
    await upload(null);
  } catch (error) {
    const asked = interactiveAuthSchema.safeParse(
      error instanceof MatrixError ? error.data : undefined,
    );
    if (!asked.success) throw error;
    await upload({
      type: "m.login.password",
      identifier: { type: "m.id.user", user },
      password,
      session: asked.data.session,
    });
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
