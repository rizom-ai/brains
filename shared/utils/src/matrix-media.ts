import type { FetchLike } from "./fetch-like";
import { z } from "./zod";

const DOWNLOAD_TIMEOUT_MS = 60_000;

/** A server name and a media id, neither able to leave the media path. */
const MXC = /^mxc:\/\/([A-Za-z0-9[][A-Za-z0-9.:[\]-]*)\/([A-Za-z0-9_-]+)$/;

/** The key of an encrypted file, as its message carries it. */
const encryptedFileSchema = z.object({
  v: z.literal("v2"),
  key: z.object({
    kty: z.literal("oct"),
    alg: z.literal("A256CTR"),
    k: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  }),
  iv: z.string().min(1),
  hashes: z.object({ sha256: z.string().min(1) }),
});

/** What a message needs besides the address to let its readers open a file. */
export interface EncryptedMatrixFile {
  v: "v2";
  key: {
    kty: "oct";
    alg: "A256CTR";
    key_ops: ["encrypt", "decrypt"];
    ext: true;
    k: string;
  };
  iv: string;
  hashes: { sha256: string };
}

export interface MatrixMediaSource {
  /** The file's `mxc://` address, as the sender's message gives it. */
  url: string;
  /** Its key, when it was sent in an encrypted room. */
  file?: unknown;
}

export interface MatrixMediaSession {
  baseUrl: string;
  accessToken: string | undefined;
}

/**
 * Download a file someone sent, from the reader's own homeserver, which
 * fetches it from the sender's. The address comes from the sender, so it names a file
 * and nothing else: the access token never goes anywhere it chooses. An
 * encrypted file is checked against its hash before it is opened.
 */
export async function downloadMatrixMedia(
  source: MatrixMediaSource,
  options: MatrixMediaSession & {
    fetch?: FetchLike | undefined;
    maxBytes: number;
  },
): Promise<Buffer> {
  const [, server, mediaId] = MXC.exec(source.url) ?? [];
  if (!server || !mediaId) throw new Error("Not a Matrix media address");
  // Read first: a file nobody could open is not worth fetching.
  const key =
    source.file === undefined
      ? undefined
      : encryptedFileSchema.parse(source.file);

  const response = await (options.fetch ?? fetch)(
    `${options.baseUrl.replace(/\/+$/, "")}/_matrix/client/v1/media/download/${server}/${mediaId}`,
    {
      headers: { authorization: `Bearer ${options.accessToken ?? ""}` },
      redirect: "error",
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    },
  );
  if (!response.ok) {
    throw new Error(
      `Matrix media download failed with status ${response.status}`,
    );
  }
  const data = await readUpTo(response, options.maxBytes);
  return Buffer.from(key ? await decrypt(data, key) : data);
}

/** Give the homeserver a file to keep. Returns its `mxc://` address. */
export async function uploadMatrixMedia(
  data: Uint8Array<ArrayBuffer>,
  options: MatrixMediaSession & { fetch?: FetchLike | undefined },
): Promise<string> {
  const response = await (options.fetch ?? fetch)(
    `${options.baseUrl.replace(/\/+$/, "")}/_matrix/media/v3/upload`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${options.accessToken ?? ""}`,
        // What is in it is for the room to know.
        "content-type": "application/octet-stream",
      },
      body: data,
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    },
  );
  if (!response.ok) {
    throw new Error(
      `Matrix media upload failed with status ${response.status}`,
    );
  }
  return z
    .object({ content_uri: z.string().regex(MXC) })
    .parse(await response.json()).content_uri;
}

/** Encrypt a file for an encrypted room, under a key of its own. */
export async function encryptMatrixMedia(
  data: Uint8Array,
): Promise<{ data: Uint8Array<ArrayBuffer>; file: EncryptedMatrixFile }> {
  const secret = crypto.getRandomValues(new Uint8Array(32));
  // The other half counts blocks, so it starts at zero.
  const iv = new Uint8Array(16);
  crypto.getRandomValues(iv.subarray(0, 8));
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-CTR", counter: iv, length: 64 },
      await importKey(secret, "encrypt"),
      Uint8Array.from(data),
    ),
  );
  return {
    data: sealed,
    file: {
      v: "v2",
      key: {
        kty: "oct",
        alg: "A256CTR",
        key_ops: ["encrypt", "decrypt"],
        ext: true,
        k: Buffer.from(secret).toString("base64url"),
      },
      iv: unpadded(iv),
      hashes: { sha256: await sha256(sealed) },
    },
  };
}

async function decrypt(
  data: Uint8Array<ArrayBuffer>,
  file: z.output<typeof encryptedFileSchema>,
): Promise<Uint8Array> {
  if ((await sha256(data)) !== file.hashes.sha256.replace(/=+$/, "")) {
    throw new Error("Encrypted Matrix media does not match its hash");
  }
  return new Uint8Array(
    await crypto.subtle.decrypt(
      {
        name: "AES-CTR",
        counter: Uint8Array.from(Buffer.from(file.iv, "base64")),
        length: 64,
      },
      await importKey(
        Uint8Array.from(Buffer.from(file.key.k, "base64url")),
        "decrypt",
      ),
      data,
    ),
  );
}

function importKey(
  secret: Uint8Array<ArrayBuffer>,
  use: "encrypt" | "decrypt",
): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", secret, "AES-CTR", false, [use]);
}

async function sha256(data: Uint8Array<ArrayBuffer>): Promise<string> {
  return unpadded(new Uint8Array(await crypto.subtle.digest("SHA-256", data)));
}

function unpadded(data: Uint8Array): string {
  return Buffer.from(data).toString("base64").replace(/=+$/, "");
}

/** A response's bytes, given up on once there are more than allowed. */
async function readUpTo(
  response: Response,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > maxBytes) {
      throw new Error("Matrix media is larger than an upload may be");
    }
    chunks.push(chunk);
  }
  return Uint8Array.from(Buffer.concat(chunks));
}
