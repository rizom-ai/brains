import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import type { ISealingNamespace, Sealer } from "../contracts/sealing";

/** Marks a sealed value; a value without it is refused. */
const SEALED_PREFIX = "sealed.v1.";
const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * The shell's sealing, from the deployment's encryption key. Each purpose
 * gets its own AES-256-GCM key, derived by HKDF-SHA256, so purposes cannot
 * open each other's values.
 */
export function createSealing(secret: string | undefined): ISealingNamespace {
  return {
    forPurpose: (purpose): Sealer | undefined =>
      secret ? sealerFor(secret, purpose) : undefined,
  };
}

function sealerFor(secret: string, purpose: string): Sealer {
  const key = Buffer.from(
    hkdfSync("sha256", secret, Buffer.alloc(0), `rizom ${purpose}`, 32),
  );
  return {
    seal: (plaintext, context): string => {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      if (context !== undefined) cipher.setAAD(Buffer.from(context, "utf8"));
      const body = Buffer.concat([
        cipher.update(plaintext, "utf8"),
        cipher.final(),
      ]);
      return `${SEALED_PREFIX}${Buffer.concat([iv, body, cipher.getAuthTag()]).toString("base64url")}`;
    },
    isSealed: (stored): boolean => stored.startsWith(SEALED_PREFIX),
    open: (stored, context): string => {
      if (!stored.startsWith(SEALED_PREFIX)) {
        throw new Error(`A value for "${purpose}" is not sealed`);
      }
      const bytes = Buffer.from(
        stored.slice(SEALED_PREFIX.length),
        "base64url",
      );
      const decipher = createDecipheriv(
        "aes-256-gcm",
        key,
        bytes.subarray(0, IV_BYTES),
      );
      if (context !== undefined) decipher.setAAD(Buffer.from(context, "utf8"));
      decipher.setAuthTag(bytes.subarray(bytes.length - TAG_BYTES));
      return Buffer.concat([
        decipher.update(bytes.subarray(IV_BYTES, bytes.length - TAG_BYTES)),
        decipher.final(),
      ]).toString("utf8");
    },
  };
}
