import { encodeRecoveryKey } from "matrix-js-sdk/lib/crypto-api/recovery-key.js";
import type { OpenDevice } from "../../src/devices/protocol";
import type { FakeHomeserver } from "./fake-homeserver";

export function newRecoveryKey(): string {
  const key = encodeRecoveryKey(crypto.getRandomValues(new Uint8Array(32)));
  if (!key) throw new Error("No recovery key");
  return key;
}

/** What it takes to open a new device on this person's account. */
export function newDevice(
  homeserver: FakeHomeserver,
  matrixUserId: string,
  recoveryKey: string = newRecoveryKey(),
): OpenDevice {
  return {
    ...homeserver.signIn(matrixUserId),
    homeserverUrl: homeserver.url,
    recoveryKey,
    storeKey: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
      "base64",
    ),
  };
}

type NotYet = false | undefined;

/** Ask until the answer is a yes of some kind, for five seconds at most. */
export async function until<T>(
  check: () => Promise<T | NotYet> | T | NotYet,
  deadline: number = Date.now() + 5_000,
): Promise<T | NotYet> {
  const answer = await check();
  if (answer || Date.now() > deadline) return answer;
  await Bun.sleep(20);
  return until(check, deadline);
}
