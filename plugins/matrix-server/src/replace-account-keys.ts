import { generateKeyPairSync } from "node:crypto";
import { Method, type AuthDict } from "matrix-js-sdk";
import { confirmationAskedBy, makeKeys, startKeysClient } from "./keys-client";
import type { PersonSession } from "./person-sign-in";

export interface ReplaceAccountKeysOptions {
  homeserverUrl: string;
  /** A device made for this, which is to be signed out afterwards. */
  session: PersonSession;
  /** What will open the new keys. */
  recoveryKey: string;
  /** Confirm, as the person, what the homeserver asks about in this session. */
  confirm(uiaSession: string): Promise<AuthDict>;
}

/**
 * Put new keys in the place of those another app made for a person's account.
 * The old ones are gone for good, so nothing is changed before the homeserver
 * has the person's confirmation: it is asked for with an identity that is
 * not meant, and the answer is used for the one that is.
 */
export async function replaceAccountKeys(
  options: ReplaceAccountKeysOptions,
): Promise<void> {
  const { session, confirm } = options;
  const keys = await startKeysClient(options);
  try {
    const asked = await confirmationAskedBy(
      keys.client.http.authedRequest(
        Method.Post,
        "/keys/device_signing/upload",
        undefined,
        { master_key: throwawayIdentity(session.userId) },
      ),
    );
    const confirmed = asked === undefined ? null : await confirm(asked);
    await makeKeys(keys, async (upload) => {
      const again = await confirmationAskedBy(upload(confirmed));
      if (again !== undefined) await upload(await confirm(again));
    });
  } finally {
    keys.client.stopClient();
  }
}

function throwawayIdentity(userId: string): {
  user_id: string;
  usage: string[];
  keys: Record<string, string>;
} {
  const { x = "" } = generateKeyPairSync("ed25519").publicKey.export({
    format: "jwk",
  });
  const key = Buffer.from(x, "base64url").toString("base64").replace(/=+$/, "");
  return {
    user_id: userId,
    usage: ["master"],
    keys: { [`ed25519:${key}`]: key },
  };
}
