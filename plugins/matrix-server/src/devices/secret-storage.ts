import decryptItem from "matrix-js-sdk/lib/utils/decryptAESSecretStorageItem.js";
import encryptItem from "matrix-js-sdk/lib/utils/encryptAESSecretStorageItem.js";
import { decodeRecoveryKey } from "matrix-js-sdk/lib/crypto-api/recovery-key.js";
import { z } from "@brains/utils/zod";
import type { HomeserverApi } from "./homeserver-api";

/** The names of the private keys an account keeps there. */
export const ACCOUNT_SECRETS = {
  master: "m.cross_signing.master",
  selfSigning: "m.cross_signing.self_signing",
  userSigning: "m.cross_signing.user_signing",
  backup: "m.megolm_backup.v1",
} as const;

const DEFAULT_KEY = "m.secret_storage.default_key";
const ALGORITHM = "m.secret_storage.v1.aes-hmac-sha2";
/** What a key's description proves the key with: 32 zero bytes, encrypted. */
const PROOF = "\0".repeat(32);

const defaultKeySchema = z.object({ key: z.string().min(1) });
const descriptionSchema = z.object({
  algorithm: z.literal(ALGORITHM),
  iv: z.string(),
  mac: z.string(),
});
const secretSchema = z.object({
  encrypted: z.record(
    z.string(),
    z.object({ iv: z.string(), ciphertext: z.string(), mac: z.string() }),
  ),
});

/** The secrets a Matrix account keeps on its homeserver, under one key. */
export class SecretStorage {
  private readonly accountData: AccountData;
  private readonly keyId: string;
  private readonly key: Uint8Array<ArrayBuffer>;

  private constructor(
    accountData: AccountData,
    keyId: string,
    key: Uint8Array<ArrayBuffer>,
  ) {
    this.accountData = accountData;
    this.keyId = keyId;
    this.key = key;
  }

  /** Whether the account says which key is the one to it, or that none is. */
  static async isKnown(accountData: AccountData): Promise<boolean> {
    return (await accountData.get(DEFAULT_KEY)) !== undefined;
  }

  /** The account's secret storage, if this recovery key is the one to it. */
  static async open(
    accountData: AccountData,
    recoveryKey: string,
  ): Promise<SecretStorage | undefined> {
    const current = defaultKeySchema.safeParse(
      await accountData.get(DEFAULT_KEY),
    );
    if (!current.success) return undefined;
    const description = descriptionSchema.safeParse(
      await accountData.get(keyDescription(current.data.key)),
    );
    if (!description.success) return undefined;
    const key = decodeRecoveryKey(recoveryKey);
    const { iv, mac } = description.data;
    const proof = await encryptItem(PROOF, key, "", iv);
    return withoutPadding(proof.mac) === withoutPadding(mac)
      ? new SecretStorage(accountData, current.data.key, key)
      : undefined;
  }

  /**
   * New secret storage under this recovery key. The account's apps look in it
   * only once `publish` made it the default.
   */
  static async create(
    accountData: AccountData,
    recoveryKey: string,
  ): Promise<SecretStorage> {
    const key = decodeRecoveryKey(recoveryKey);
    const keyId = crypto.randomUUID().replaceAll("-", "");
    const { iv, mac } = await encryptItem(PROOF, key, "");
    await accountData.set(keyDescription(keyId), {
      algorithm: ALGORITHM,
      iv,
      mac,
    });
    return new SecretStorage(accountData, keyId, key);
  }

  async publish(): Promise<void> {
    await this.accountData.set(DEFAULT_KEY, { key: this.keyId });
  }

  async get(name: string): Promise<string | undefined> {
    const secret = secretSchema.safeParse(await this.accountData.get(name));
    const item = secret.data?.encrypted[this.keyId];
    return item && decryptItem(item, this.key, name);
  }

  async set(name: string, value: string): Promise<void> {
    await this.accountData.set(name, {
      encrypted: { [this.keyId]: await encryptItem(value, this.key, name) },
    });
  }
}

/** The account data of the person whose device this is. */
export class AccountData {
  private readonly api: HomeserverApi;
  private readonly matrixUserId: string;

  constructor(api: HomeserverApi, matrixUserId: string) {
    this.api = api;
    this.matrixUserId = matrixUserId;
  }

  get(type: string): Promise<unknown> {
    return this.api.find(this.path(type));
  }

  async set(type: string, content: unknown): Promise<void> {
    await this.api.request("PUT", this.path(type), { body: content });
  }

  private path(type: string): string[] {
    return ["user", this.matrixUserId, "account_data", type];
  }
}

function keyDescription(keyId: string): string {
  return `m.secret_storage.key.${keyId}`;
}

function withoutPadding(base64: string): string {
  return base64.replace(/=+$/, "");
}
