import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { BackupDecryptionKey } from "@matrix-org/matrix-sdk-crypto-wasm";
import type { KeysOutcome, KeysToSetUp } from "../src/bot-keys";
import { setUpBotKeys } from "../src/bot-keys-device";
import { HomeserverApi } from "../src/devices/homeserver-api";
import { AccountData, SecretStorage } from "../src/devices/secret-storage";
import { writtenRecoveryKey } from "../src/recovery-key";
import { FakeHomeserver } from "./devices/fake-homeserver";

const BOT = "@_brain:test";
const PASSWORD = "the bot's password";
const RECOVERY_KEY = writtenRecoveryKey();

let homeserver: FakeHomeserver;
const freshHomeserver = (): void => {
  homeserver = new FakeHomeserver();
  homeserver.setPassword(BOT, PASSWORD);
};
beforeEach(freshHomeserver);
afterEach(() => homeserver.stop());

/** One start of the brain sees to the bot's keys; how that ended. */
async function setUp(
  options: Partial<KeysToSetUp> & { deviceId?: string } = {},
  signedIn: (accessToken: string) => void = () => undefined,
): Promise<KeysOutcome["status"]> {
  const { deviceId, ...keys } = options;
  const { matrixUserId: userId, ...session } = homeserver.signIn(BOT, deviceId);
  signedIn(session.accessToken);
  const { outcome, device } = await setUpBotKeys({
    homeserverUrl: homeserver.url,
    password: PASSWORD,
    recoveryKey: RECOVERY_KEY,
    isHeld: false,
    mayReplace: false,
    ...keys,
    session: { userId, ...session },
  });
  try {
    if (outcome.status !== "elsewhere") {
      // It holds the cross-signing keys, so it signs the bot's devices.
      await device.crossSign(session.deviceId);
      expect(homeserver.isCrossSigned(BOT, session.deviceId)).toBe(true);
    }
    return outcome.status;
  } finally {
    device.stop();
  }
}

/** Whether the recovery key leads to the key of the account's backup. */
async function opensBackup(recoveryKey: string): Promise<boolean> {
  const api = new HomeserverApi({
    homeserverUrl: homeserver.url,
    accessToken: homeserver.signIn(BOT).accessToken,
  });
  const storage = await SecretStorage.open(
    new AccountData(api, BOT),
    recoveryKey,
  );
  const key = await storage?.get("m.megolm_backup.v1");
  return (
    key !== undefined &&
    BackupDecryptionKey.fromBase64(key).megolmV1PublicKey.publicKeyBase64 ===
      homeserver.backupAuth(BOT)["public_key"]
  );
}

/** Stop the brain at the nth thing it changes; whether it came that far. */
async function stopAt(count: number): Promise<boolean> {
  let changes = 0;
  let token = "";
  const stopped = Promise.withResolvers<true>();
  homeserver.failing = (request): boolean => {
    const isChange =
      !request.startsWith("GET") && !/\/(query|filter)$/.test(request);
    if (isChange) changes += 1;
    if (isChange && changes === count) {
      // Nothing that it asks from now on arrives.
      homeserver.signOut(token);
      stopped.resolve(true);
    }
    return false;
  };
  const finished = setUp({}, (accessToken) => {
    token = accessToken;
  }).then(
    () => false,
    // Whoever is stopped fails too, sooner or later.
    () => stopped.promise,
  );
  const isStopped = await Promise.race([finished, stopped.promise]);
  homeserver.failing = undefined;
  return isStopped;
}

describe("the keys of the bot's account", () => {
  it("are made once, with the recovery key the brain kept, and restored with it", async () => {
    expect(await setUp({ deviceId: "brain-keys-1" })).toBe("created");
    const identity = homeserver.identityOf(BOT);
    expect(homeserver.identitySigners(BOT)).toContain("brain-keys-1");
    expect(await opensBackup(RECOVERY_KEY)).toBe(true);

    expect(await setUp({ isHeld: true })).toBe("restored");
    expect(homeserver.identityOf(BOT)).toBe(identity);
  }, 60_000);

  it("are gone on with by the next start, wherever the one that made them stopped", async () => {
    const sweep = async (count: number): Promise<number> => {
      if (!(await stopAt(count))) return count;
      const identity = homeserver.identityOf(BOT);
      const outcome = await setUp();
      expect([count, outcome]).toEqual([
        count,
        identity ? "restored" : "created",
      ]);
      if (identity) expect(homeserver.identityOf(BOT)).toBe(identity);
      expect([count, await opensBackup(RECOVERY_KEY)]).toEqual([count, true]);
      expect(await setUp({ isHeld: true })).toBe("restored");
      await homeserver.stop();
      freshHomeserver();
      return sweep(count + 1);
    };
    // As many steps as a set-up has, so that none is passed over unseen.
    expect(await sweep(1)).toBeGreaterThan(8);
  }, 60_000);

  it("are left alone when another app made them", async () => {
    await setUp({ recoveryKey: writtenRecoveryKey(), deviceId: "PHONE" });
    const identity = homeserver.identityOf(BOT);

    expect(await setUp()).toBe("elsewhere");
    expect(homeserver.identityOf(BOT)).toBe(identity);
  }, 60_000);

  it("are replaced when the brain made them and lost what opens them", async () => {
    await setUp({ recoveryKey: writtenRecoveryKey() });
    const identity = homeserver.identityOf(BOT);

    expect(await setUp({ mayReplace: true })).toBe("created");
    expect(homeserver.identityOf(BOT)).not.toBe(identity);
    expect(await opensBackup(RECOVERY_KEY)).toBe(true);
    expect(await setUp({ isHeld: true })).toBe("restored");
  }, 60_000);
});
