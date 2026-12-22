import {
  Curve25519PublicKey,
  initAsync,
  PkEncryption,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { z } from "@brains/utils/zod";
import { DeviceDatabase } from "../../src/devices/store/device-database";
import type { FakeHomeserver } from "./fake-homeserver";

const unpadded = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString("base64").replace(/=+$/, "");

/** A public key, in the form Matrix writes it. */
function publicKey(kind: "ed25519" | "x25519"): Buffer {
  const pair =
    kind === "ed25519"
      ? generateKeyPairSync("ed25519")
      : generateKeyPairSync("x25519");
  return pair.publicKey.export({ format: "der", type: "spki" }).subarray(-32);
}

/** One room key as another device exports it, sealed for the key backup. */
function backedUpKey(backup: PkEncryption, sender: string): [string, unknown] {
  const signing = publicKey("ed25519");
  const sealed = backup.encryptString(
    JSON.stringify({
      algorithm: "m.megolm.v1.aes-sha2",
      sender_key: sender,
      sender_claimed_keys: { ed25519: unpadded(signing) },
      forwarding_curve25519_key_chain: [],
      session_key: unpadded(
        Buffer.concat([
          Buffer.from([1, 0, 0, 0, 0]),
          randomBytes(128),
          signing,
        ]),
      ),
    }),
  );
  return [
    unpadded(signing),
    {
      first_message_index: 0,
      forwarded_count: 0,
      is_verified: false,
      session_data: {
        ephemeral: sealed.ephemeralKey().toBase64(),
        mac: unpadded(sealed.mac()),
        ciphertext: unpadded(sealed.ciphertext()),
      },
    },
  ];
}

/** Fill the account's key backup as years of conversations would. */
export async function addOldKeys(
  homeserver: FakeHomeserver,
  matrixUserId: string,
  count: number,
  rooms = 4,
): Promise<void> {
  await initAsync();
  const { public_key: key } = homeserver.backupAuth(matrixUserId);
  if (typeof key !== "string") throw new Error("There is no key backup");
  const backup = PkEncryption.fromKey(new Curve25519PublicKey(key));
  const sender = unpadded(publicKey("x25519"));
  for (const room of Array(rooms).keys()) {
    homeserver.addToBackup(
      matrixUserId,
      `!old${room}:test`,
      Object.fromEntries(
        Array.from({ length: Math.ceil(count / rooms) }, () =>
          backedUpKey(backup, sender),
        ),
      ),
    );
  }
}

/** How many room keys are in the store of a device that is closed. */
export async function keysInStore(path: string): Promise<number> {
  const store = new DeviceDatabase({ path });
  const keys = store.all(
    "SELECT count(*) AS count FROM idb_record WHERE store LIKE '%inbound_group_sessions%'",
  )[0];
  await store.close();
  return z.object({ count: z.number() }).parse(keys).count;
}
