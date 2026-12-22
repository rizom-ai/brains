import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FetchLike } from "../src/fetch-like";
import { createSafePublicFetch } from "../src/safe-public-fetch";

/**
 * The connection made with Bun's own fetch and TLS, to a local server whose
 * certificate names `peer.test`. The guard sends each request to the address
 * it checked (a public one, here), so the test's fetch carries that request
 * on to the local server: the only thing it changes is the address, which
 * this machine cannot otherwise reach as a public one.
 */
const openssl = Bun.which("openssl");
const CHECKED_ADDRESS = "93.184.216.34";

let dir = "";
let ca = "";
let server: ReturnType<typeof Bun.serve> | undefined;

beforeAll(async () => {
  if (!openssl) return;
  dir = await mkdtemp(join(tmpdir(), "safe-public-fetch-tls-"));
  const made = Bun.spawnSync([
    openssl,
    "req",
    "-x509",
    "-newkey",
    "ec",
    "-pkeyopt",
    "ec_paramgen_curve:prime256v1",
    "-nodes",
    "-days",
    "1",
    "-subj",
    "/CN=peer.test",
    "-addext",
    "subjectAltName=DNS:peer.test",
    "-keyout",
    join(dir, "key.pem"),
    "-out",
    join(dir, "cert.pem"),
  ]);
  if (made.exitCode !== 0) throw new Error(made.stderr.toString());
  ca = await readFile(join(dir, "cert.pem"), "utf8");
  server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    tls: { cert: ca, key: await readFile(join(dir, "key.pem"), "utf8") },
    fetch: (request) => new Response(request.headers.get("host") ?? ""),
  });
});

afterAll(async () => {
  await server?.stop(true);
  if (dir) await rm(dir, { recursive: true, force: true });
});

/** Bun's fetch, carrying a request sent to the checked address to the local server. */
const toLocalServer: FetchLike = (input, init) => {
  const url = new URL(String(input));
  if (url.hostname !== CHECKED_ADDRESS) {
    return Promise.reject(new Error(`sent to ${url.hostname}`));
  }
  url.hostname = "127.0.0.1";
  const tls = init && "tls" in init ? init.tls : undefined;
  const carried: BunFetchRequestInit = {
    ...init,
    tls: { ...(typeof tls === "object" ? tls : {}), ca },
  };
  return fetch(url, carried);
};

const guarded = createSafePublicFetch({
  fetchFn: toLocalServer,
  resolveHostname: async () => [CHECKED_ADDRESS],
  timeoutMs: 5000,
  maxResponseBytes: 1024,
  maxRedirects: 0,
});

describe.skipIf(!openssl)("createSafePublicFetch over TLS", () => {
  it("verifies the certificate against the name and sends the name as Host", async () => {
    const port = String(server?.port);
    const response = await guarded(`https://peer.test:${port}/card`);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(`peer.test:${port}`);
  });

  it("refuses a server whose certificate does not name the host", async () => {
    await expect(
      guarded(`https://other.test:${String(server?.port)}/card`),
    ).rejects.toThrow(/CERT|certificate/i);
  });
});
