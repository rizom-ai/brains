import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import type { ZodType } from "@brains/utils/zod";

/** Marks a sealed value; anything else was stored before encryption. */
const SEALED_PREFIX = "sealed.v1.";
const IV_BYTES = 12;
const TAG_BYTES = 16;

export interface Sealer {
  seal(plaintext: string): string;
  open(stored: string): string;
}

/**
 * Encrypts the Matrix secrets the brain holds, with a key derived from the
 * deployment's secret (`ACCOUNT_SETTINGS_ENCRYPTION_KEY`), so a copy of the
 * runtime database alone does not reveal anyone's recovery key. The key is
 * derived for this use only, so the secret's other use never shares it.
 */
export function createSealer(secret: string): Sealer {
  const key = Buffer.from(
    hkdfSync(
      "sha256",
      secret,
      Buffer.alloc(0),
      "rizom matrix-server held keys",
      32,
    ),
  );
  return {
    seal: (plaintext): string => {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const body = Buffer.concat([
        cipher.update(plaintext, "utf8"),
        cipher.final(),
      ]);
      return `${SEALED_PREFIX}${Buffer.concat([iv, body, cipher.getAuthTag()]).toString("base64url")}`;
    },
    open: (stored): string => {
      if (!stored.startsWith(SEALED_PREFIX)) return stored;
      const bytes = Buffer.from(
        stored.slice(SEALED_PREFIX.length),
        "base64url",
      );
      const decipher = createDecipheriv(
        "aes-256-gcm",
        key,
        bytes.subarray(0, IV_BYTES),
      );
      decipher.setAuthTag(bytes.subarray(bytes.length - TAG_BYTES));
      return Buffer.concat([
        decipher.update(bytes.subarray(IV_BYTES, bytes.length - TAG_BYTES)),
        decipher.final(),
      ]).toString("utf8");
    },
  };
}

interface KeyedStore<T> {
  get(key: string): Promise<T | null>;
  set(key: string, value: T): Promise<void>;
}

/**
 * A store that keeps the named string fields sealed. A value stored before
 * encryption reads as it is and is sealed the next time it is saved, which
 * the brain does on every start.
 */
export function sealedFields<T extends object>(
  store: KeyedStore<T>,
  sealer: Sealer,
  fields: readonly string[],
  schema: ZodType<T>,
): KeyedStore<T> {
  const mapFields = (value: T, map: (field: string) => string): T =>
    schema.parse(
      Object.fromEntries(
        Object.entries(value).map(([name, field]) => [
          name,
          fields.includes(name) && typeof field === "string"
            ? map(field)
            : field,
        ]),
      ),
    );
  return {
    get: async (key): Promise<T | null> => {
      const value = await store.get(key);
      return value === null ? null : mapFields(value, sealer.open);
    },
    set: (key, value): Promise<void> =>
      store.set(key, mapFields(value, sealer.seal)),
  };
}
