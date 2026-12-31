import { createPrivateKey, createPublicKey } from "node:crypto";
import { z } from "@brains/utils/zod";
import { HomeserverApi } from "./devices/homeserver-api";
import {
  ACCOUNT_SECRETS,
  AccountData,
  SecretStorage,
} from "./devices/secret-storage";
import type { PersonSession } from "./person-sign-in";

const publicKeySchema = z.object({ keys: z.record(z.string(), z.string()) });
const identitySchema = z.object({
  master_keys: z.record(z.string(), publicKeySchema).default({}),
  self_signing_keys: z.record(z.string(), publicKeySchema).default({}),
  user_signing_keys: z.record(z.string(), publicKeySchema).default({}),
});
const backupSchema = z.object({
  auth_data: z.object({ public_key: z.string() }),
});

/** What of an account a recovery key opens. */
export interface OpenedSecrets {
  /** Its identity, which signs the person's devices. */
  identity: boolean;
  /** The backup of its room keys, which older messages are read with. */
  backup: boolean;
}

/**
 * Whether a recovery key opens the keys an account has now. What is in its
 * secret storage is held against what it published: an app that made new keys
 * may have left the old ones there.
 */
export async function openedSecrets(input: {
  homeserverUrl: string;
  session: PersonSession;
  recoveryKey: string;
}): Promise<OpenedSecrets> {
  const { homeserverUrl, session, recoveryKey } = input;
  const { userId, accessToken } = session;
  const api = new HomeserverApi({ homeserverUrl, accessToken });
  const storage = await SecretStorage.open(
    new AccountData(api, userId),
    recoveryKey,
  );
  if (!storage) return { identity: false, backup: false };
  const [answer, version] = await Promise.all([
    api.request("POST", ["keys", "query"], {
      body: { device_keys: { [userId]: [] } },
    }),
    api.find(["room_keys", "version"]),
  ]);
  const { master_keys, self_signing_keys, user_signing_keys } =
    identitySchema.parse(answer);
  const matches = async (
    kind: KeyKind,
    name: string,
    published: string | undefined,
  ): Promise<boolean> => {
    const secret = await storage.get(name);
    return (
      secret !== undefined &&
      published !== undefined &&
      publicKeyOf(kind, secret) === withoutPadding(published)
    );
  };
  const first = (
    of: Record<string, z.output<typeof publicKeySchema>>,
  ): string | undefined => Object.values(of[userId]?.keys ?? {})[0];
  const identity = await Promise.all([
    matches("ed25519", ACCOUNT_SECRETS.master, first(master_keys)),
    matches("ed25519", ACCOUNT_SECRETS.selfSigning, first(self_signing_keys)),
    matches("ed25519", ACCOUNT_SECRETS.userSigning, first(user_signing_keys)),
  ]);
  return {
    identity: identity.every(Boolean),
    backup: await matches(
      "x25519",
      ACCOUNT_SECRETS.backup,
      backupSchema.safeParse(version).data?.auth_data.public_key,
    ),
  };
}

type KeyKind = "ed25519" | "x25519";

/** What stands before the 32 bytes of a private key in its PKCS #8 form. */
const PKCS8_HEAD: Record<KeyKind, string> = {
  ed25519: "302e020100300506032b657004220420",
  x25519: "302e020100300506032b656e04220420",
};
const KEY_BYTES = 32;

/** The public half of a private key, both in base64 as Matrix writes them. */
function publicKeyOf(kind: KeyKind, privateKey: string): string | undefined {
  const bytes = Buffer.from(privateKey, "base64");
  if (bytes.length !== KEY_BYTES) return undefined;
  const { x } = createPublicKey(
    createPrivateKey({
      key: Buffer.concat([Buffer.from(PKCS8_HEAD[kind], "hex"), bytes]),
      format: "der",
      type: "pkcs8",
    }),
  ).export({ format: "jwk" });
  return x && withoutPadding(Buffer.from(x, "base64url").toString("base64"));
}

function withoutPadding(base64: string): string {
  return base64.replace(/=+$/, "");
}
