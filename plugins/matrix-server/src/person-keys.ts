import { ClientEvent, createClient, type MatrixClient } from "matrix-js-sdk";
import {
  CryptoEvent,
  decodeRecoveryKey,
  VerifierEvent,
  type VerificationRequest,
} from "matrix-js-sdk/lib/crypto-api";
import { logger as matrixSDKLogger } from "matrix-js-sdk/lib/logger";
import type { SasLike, VerificationRequestLike } from "./device-approvals";
import type { PersonSession } from "./person-sign-in";

/**
 * What the brain found and did on a person's account:
 * - `created`: the account had no keys; the brain set up cross-signing,
 *   secret storage and key backup, and returns the new recovery key.
 * - `restored`: the keys exist and the brain holds their recovery key; its
 *   device took the cross-signing keys from secret storage.
 * - `elsewhere`: another app set the keys up; the brain holds nothing.
 */
export type PersonKeysOutcome =
  | { status: "created"; recoveryKey: string }
  | { status: "restored" }
  | { status: "elsewhere" };

/** The brain's device on a person's account, while it runs. */
export interface PersonDevice {
  readonly client: MatrixClient;
  stop(): void;
  /** Sign another device of the account with its cross-signing key. */
  crossSign(deviceId: string): Promise<void>;
}

export interface SetUpPersonKeysOptions {
  homeserverUrl: string;
  session: PersonSession;
  /** The recovery key the brain holds for the person, if any. */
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
 * Start the brain's device on a person's account and make sure the
 * account's keys are set up, by the brain when no one has yet.
 */
export async function setUpPersonKeys(
  options: SetUpPersonKeysOptions,
): Promise<{ outcome: PersonKeysOutcome; device: PersonDevice }> {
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
  const device: PersonDevice = {
    client,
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

/**
 * Hand each verification request that reaches the brain's device to
 * `onRequest`, in the shape the brain's approvals use.
 */
export function watchVerificationRequests(
  device: PersonDevice,
  onRequest: (request: VerificationRequestLike) => void,
): void {
  device.client.on(CryptoEvent.VerificationRequestReceived, (request) =>
    onRequest(verificationRequest(request)),
  );
}

function verificationRequest(
  request: VerificationRequest,
): VerificationRequestLike {
  return {
    isSelfVerification: request.isSelfVerification,
    otherDeviceId: request.otherDeviceId,
    get verifier(): VerificationRequestLike["verifier"] {
      const verifier = request.verifier;
      return verifier
        ? {
            on: (_event: "show_sas", handler: (sas: SasLike) => void): void => {
              verifier.on(VerifierEvent.ShowSas, (sas) => handler(sas));
            },
            verify: (): Promise<void> => verifier.verify(),
          }
        : undefined;
    },
    accept: (): Promise<void> => request.accept(),
    cancel: (): Promise<void> => request.cancel(),
  };
}
