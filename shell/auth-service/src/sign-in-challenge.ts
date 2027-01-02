import {
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import type { AuthKeyStore } from "./key-store";

const LIFE_MS = 10 * 60 * 1000;
const EXPIRY_BYTES = 8;
const RANDOM_BYTES = 16;
const MARK_BYTES = 32;

/**
 * The challenges people sign in on with a passkey. Anybody may ask for one,
 * as often as they like, so nothing is kept of them: a challenge says itself
 * when it is over, under a mark only this brain can make. No limit on asking
 * is needed, and none can keep the owner out. One that somebody signed in on
 * is written down then, so that it works once.
 */
export class SignInChallenges {
  private readonly keys: Pick<AuthKeyStore, "getPrivateJwk">;

  constructor(keys: Pick<AuthKeyStore, "getPrivateJwk">) {
    this.keys = keys;
  }

  async issue(): Promise<Uint8Array<ArrayBuffer>> {
    const body = Buffer.alloc(EXPIRY_BYTES + RANDOM_BYTES);
    body.writeBigUInt64BE(BigInt(Date.now() + LIFE_MS));
    randomBytes(RANDOM_BYTES).copy(body, EXPIRY_BYTES);
    return Uint8Array.from([...body, ...(await this.mark(body))]);
  }

  /** When a challenge is over; undefined for one that is, or is not this brain's. */
  async expiresAt(challenge: string): Promise<number | undefined> {
    const bytes = Buffer.from(challenge, "base64url");
    if (bytes.length !== EXPIRY_BYTES + RANDOM_BYTES + MARK_BYTES)
      return undefined;
    const body = bytes.subarray(0, EXPIRY_BYTES + RANDOM_BYTES);
    const mark = bytes.subarray(EXPIRY_BYTES + RANDOM_BYTES);
    if (!timingSafeEqual(mark, await this.mark(body))) return undefined;
    const expiresAt = Number(body.readBigUInt64BE());
    return expiresAt > Date.now() ? expiresAt : undefined;
  }

  /** Under a key of its own, drawn from the brain's signing key: it outlives a restart, and ends with a restore. */
  private async mark(body: Uint8Array): Promise<Buffer> {
    const { d } = await this.keys.getPrivateJwk();
    const key = hkdfSync("sha256", d, "", "rizom passkey sign-in", MARK_BYTES);
    return createHmac("sha256", Buffer.from(key)).update(body).digest();
  }
}
