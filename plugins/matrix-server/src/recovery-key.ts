import {
  decodeRecoveryKey,
  encodeRecoveryKey,
} from "matrix-js-sdk/lib/crypto-api/recovery-key.js";

/** A recovery key as people write it down, and as every device takes it. */
export function writtenRecoveryKey(
  bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(32)),
): string {
  const key = encodeRecoveryKey(new Uint8Array(bytes));
  if (!key) throw new Error("No recovery key was made");
  return key;
}

/** A recovery key as someone pasted it, written like the others; nothing if it is none. */
export function readRecoveryKey(text: string): string | undefined {
  try {
    return writtenRecoveryKey(decodeRecoveryKey(text.replace(/\s+/g, "")));
  } catch {
    // Too short, too long, or a character in it is wrong.
    return undefined;
  }
}
