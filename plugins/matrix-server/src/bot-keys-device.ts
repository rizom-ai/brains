import type { KeysDevice, KeysOutcome, KeysToSetUp } from "./bot-keys";
import {
  confirmationAskedBy,
  makeKeys,
  startKeysClient,
  type KeysClient,
  type UploadIdentity,
} from "./keys-client";

export interface SetUpBotKeysOptions extends KeysToSetUp {
  homeserverUrl: string;
  /** The bot's password, which replacing its keys asks for. */
  password: string;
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
  const { session, isHeld, mayReplace } = options;
  const keys = await startKeysClient(options);
  const { client, crypto } = keys;
  const device: KeysDevice = {
    stop: () => client.stopClient(),
    crossSign: async (deviceId): Promise<void> => {
      // Fetch the account's devices fresh, so the new one is known.
      await crypto.getUserDeviceInfo([session.userId], true);
      await crypto.crossSignDevice(deviceId);
    },
  };
  try {
    const hasKeys = await crypto.userHasCrossSigningKeys(session.userId, true);
    if (hasKeys && (isHeld || (await opensKeys(keys)))) {
      // Reads the cross-signing keys from secret storage and signs this device.
      await crypto.bootstrapCrossSigning({});
      // How far an interrupted set-up came with its backup is not known.
      if (!isHeld) await crypto.resetKeyBackup();
      await crypto.checkKeyBackupAndEnable();
      return { outcome: { status: "restored" }, device };
    }
    if (hasKeys && !mayReplace)
      return { outcome: { status: "elsewhere" }, device };

    await makeKeys(keys, (upload) =>
      withPassword(upload, {
        user: session.userId,
        password: options.password,
      }),
    );
    return { outcome: { status: "created" }, device };
  } catch (error) {
    device.stop();
    throw error;
  }
}

/** Whether the key opens the account's cross-signing keys. */
async function opensKeys({
  client,
  crypto,
  storageKey,
}: KeysClient): Promise<boolean> {
  const [, info] = (await client.secretStorage.getKey()) ?? [];
  // Without a check on it, there is no telling whether a key is the one.
  if (!info?.mac || !(await client.secretStorage.checkKey(storageKey, info)))
    return false;
  return (await crypto.getCrossSigningStatus()).privateKeysInSecretStorage;
}

/**
 * Upload cross-signing keys. The first ones of an account go without
 * confirmation; for those that replace others the homeserver asks for the
 * password.
 */
async function withPassword(
  upload: UploadIdentity,
  { user, password }: { user: string; password: string },
): Promise<void> {
  const session = await confirmationAskedBy(upload(null));
  if (session === undefined) return;
  await upload({
    type: "m.login.password",
    identifier: { type: "m.id.user", user },
    password,
    session,
  });
}
