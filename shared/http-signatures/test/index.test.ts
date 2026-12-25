import { describe, expect, it } from "bun:test";
import { generateKeyPairSync, type JsonWebKey } from "node:crypto";
import {
  HttpSignatureVerificationError,
  JwksResolver,
  keyFingerprint,
  SignatureReplayGuard,
  signRequest,
  signStatement,
  verifyRequest,
  verifyStatement,
  type HttpSignatureRequest,
} from "../src/index";
import { requestedUrl } from "@brains/utils/safe-public-fetch";

function createKeys(): {
  privateJwk: JsonWebKey;
  publicJwk: JsonWebKey;
  keyId: string;
} {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const privateJwk = privateKey.export({ format: "jwk" });
  const publicJwk = publicKey.export({ format: "jwk" });
  publicJwk["kid"] = "test-key";
  publicJwk["use"] = "sig";
  publicJwk["alg"] = "EdDSA";
  return {
    privateJwk,
    publicJwk,
    keyId: "https://peer.example/.well-known/jwks.json#test-key",
  };
}

// Returns the concrete Headers instance it builds, so tests can read headers
// back after signing without narrowing the interface.s HeaderBag union.
function request(
  body = JSON.stringify({ hello: "world" }),
): HttpSignatureRequest & { headers: Headers } {
  return {
    method: "POST",
    url: "https://receiver.example/a2a",
    headers: new Headers({ host: "receiver.example" }),
    body,
  };
}

/** Test hosts are not in DNS; each resolves to a public address. */
const publicHost = async (): Promise<string[]> => ["93.184.216.34"];

function resolverFor(publicJwk: JsonWebKey): JwksResolver {
  return new JwksResolver({
    resolveHostname: publicHost,
    fetch: async (): Promise<Response> =>
      new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { "cache-control": "max-age=60" },
      }),
  });
}

async function expectVerificationError(
  promise: Promise<unknown>,
  message?: string,
): Promise<void> {
  // Settle explicitly rather than try/catch: a `throw` inside the try to mark
  // "should have failed" lands in its own catch, where it is checked against
  // the same assertions as a real failure.
  const settled = await promise.then(
    () => ({ rejected: false as const }),
    (error: unknown) => ({ rejected: true as const, error }),
  );
  if (!settled.rejected) {
    throw new Error("Expected verification to fail, but it resolved");
  }
  if (!(settled.error instanceof HttpSignatureVerificationError)) {
    throw new Error(
      `Expected an HttpSignatureVerificationError, got ${String(settled.error)}`,
    );
  }
  if (message !== undefined) {
    expect(settled.error.message).toContain(message);
  }
}

describe("HTTP message signatures", () => {
  it("signs and verifies an Ed25519 request", async () => {
    const { privateJwk, publicJwk, keyId } = createKeys();
    const req = request();
    const now = new Date("2026-07-07T00:00:00Z");

    await signRequest(req, privateJwk, keyId, { now });
    const verified = await verifyRequest(req, resolverFor(publicJwk), { now });

    expect(verified).toEqual({
      keyId,
      domain: "peer.example",
      keyFingerprint: keyFingerprint(publicJwk),
    });
    expect(req.headers).toHaveProperty("get");
    expect(req.headers.get("signature-input")).toContain(
      'keyid="https://peer.example/.well-known/jwks.json#test-key"',
    );
    expect(req.headers.get("content-digest")).toStartWith("sha-256=:");
  });

  it("returns null when no signature is present", async () => {
    const { publicJwk } = createKeys();

    const verified = await verifyRequest(request(), resolverFor(publicJwk));

    expect(verified).toBe(null);
  });

  it("rejects a tampered body", async () => {
    const { privateJwk, publicJwk, keyId } = createKeys();
    const req = request("original");
    const now = new Date("2026-07-07T00:00:00Z");
    await signRequest(req, privateJwk, keyId, { now });
    req.body = "tampered";

    await expectVerificationError(
      verifyRequest(req, resolverFor(publicJwk), { now }),
    );
  });

  it("rejects stale signatures", async () => {
    const { privateJwk, publicJwk, keyId } = createKeys();
    const req = request();
    await signRequest(req, privateJwk, keyId, {
      now: new Date("2026-07-07T00:00:00Z"),
    });

    await expectVerificationError(
      verifyRequest(req, resolverFor(publicJwk), {
        now: new Date("2026-07-07T00:02:00Z"),
      }),
      "freshness window",
    );
  });

  it("refetches a cached JWKS once when it lacks the kid", async () => {
    const { privateJwk, publicJwk, keyId } = createKeys();
    const req = request();
    const now = new Date("2026-07-07T00:00:00Z");
    let clock = now.getTime();
    let calls = 0;
    const resolver = new JwksResolver({
      resolveHostname: publicHost,
      now: (): number => clock,
      fetch: async (): Promise<Response> => {
        calls++;
        return Response.json({ keys: calls === 1 ? [] : [publicJwk] });
      },
    });
    await signRequest(req, privateJwk, keyId, { now });
    await expectVerificationError(verifyRequest(req, resolver, { now }));

    // The signer publishes a new key while its old set is still cached.
    clock += 11_000;
    const verified = await verifyRequest(req, resolver, { now });

    expect(verified?.domain).toBe("peer.example");
    expect(calls).toBe(2);
  });
});

describe("replayed signatures", () => {
  const now = new Date("2026-07-07T00:00:00Z");

  it("accepts a signature once and refuses the same bytes again", async () => {
    const { privateJwk, publicJwk, keyId } = createKeys();
    const req = request();
    await signRequest(req, privateJwk, keyId, { now });
    const resolver = resolverFor(publicJwk);
    const replayGuard = new SignatureReplayGuard();

    const first = await verifyRequest(req, resolver, { now, replayGuard });
    expect(first?.domain).toBe("peer.example");
    await expectVerificationError(
      verifyRequest(req, resolver, {
        now: new Date("2026-07-07T00:00:30Z"),
        replayGuard,
      }),
      "already used",
    );
  });

  it("does not spend a signature that failed to verify", async () => {
    const { privateJwk, publicJwk, keyId } = createKeys();
    const req = request("original");
    await signRequest(req, privateJwk, keyId, { now });
    const replayGuard = new SignatureReplayGuard();

    await expectVerificationError(
      verifyRequest(
        { ...req, url: "https://other.example/a2a" },
        resolverFor(publicJwk),
        {
          now,
          replayGuard,
        },
      ),
    );
    expect(replayGuard.size).toBe(0);
    expect(
      await verifyRequest(req, resolverFor(publicJwk), { now, replayGuard }),
    ).not.toBeNull();
  });

  it("forgets a signature once the freshness window would refuse it", () => {
    const replayGuard = new SignatureReplayGuard();

    expect(replayGuard.claim("sig", 1_000, 0)).toBe(true);
    expect(replayGuard.claim("sig", 1_000, 999)).toBe(false);
    expect(replayGuard.claim("sig", 2_000, 1_000)).toBe(true);
  });

  it("keeps no more signatures than its bound, expired ones first", () => {
    const replayGuard = new SignatureReplayGuard({ maxEntries: 2 });
    replayGuard.claim("expired", 10, 0);
    replayGuard.claim("live", 1_000, 0);

    expect(replayGuard.claim("new", 1_000, 20)).toBe(true);
    expect(replayGuard.size).toBe(2);
    expect(replayGuard.claim("live", 1_000, 20)).toBe(false);

    expect(replayGuard.claim("newer", 1_000, 30)).toBe(true);
    expect(replayGuard.size).toBe(2);
    expect(replayGuard.claim("new", 1_000, 30)).toBe(false);
  });
});

describe("a signed statement", () => {
  const resolverFor = (publicJwk: JsonWebKey): JwksResolver =>
    new JwksResolver({
      resolveHostname: publicHost,
      fetch: async (): Promise<Response> =>
        Response.json({ keys: [publicJwk] }),
    });

  it("verifies against the signer's published key, and names the signer", async () => {
    const { privateJwk, publicJwk, keyId } = createKeys();
    const signature = signStatement("note\npricing\nabc", privateJwk);

    expect(
      await verifyStatement(
        "note\npricing\nabc",
        signature,
        keyId,
        resolverFor(publicJwk),
      ),
    ).toEqual({
      keyId,
      domain: "peer.example",
      keyFingerprint: keyFingerprint(publicJwk),
    });
  });

  it("does not verify once a byte of the statement changed", async () => {
    const { privateJwk, publicJwk, keyId } = createKeys();
    const signature = signStatement("note\npricing\nabc", privateJwk);

    await expect(
      verifyStatement(
        "note\npricing\nabd",
        signature,
        keyId,
        resolverFor(publicJwk),
      ),
    ).rejects.toThrow(HttpSignatureVerificationError);
  });

  it("does not verify against another signer's key", async () => {
    const { privateJwk, keyId } = createKeys();
    const other = createKeys();
    const signature = signStatement("note\npricing\nabc", privateJwk);

    await expect(
      verifyStatement(
        "note\npricing\nabc",
        signature,
        keyId,
        resolverFor(other.publicJwk),
      ),
    ).rejects.toThrow(HttpSignatureVerificationError);
  });
});

describe("JWKS resolution", () => {
  const PUBLIC_ADDRESS = "93.184.216.34";
  const jwksUrl = (host: string): string =>
    `https://${host}/.well-known/jwks.json#test-key`;

  it("refuses a key id on a non-public host without a request", async () => {
    let calls = 0;
    const resolver = new JwksResolver({
      fetch: async (): Promise<Response> => {
        calls++;
        return Response.json({ keys: [] });
      },
      resolveHostname: async (hostname): Promise<string[]> =>
        hostname === "internal.example" ? ["10.0.0.5"] : [PUBLIC_ADDRESS],
    });

    const refused = await Promise.all(
      [
        "127.0.0.1",
        "localhost",
        "10.0.0.5",
        "192.168.1.10",
        "169.254.169.254",
        "[::1]",
        "internal.example",
      ].map((host) =>
        resolver.resolveKey(jwksUrl(host)).then(
          () => false,
          () => true,
        ),
      ),
    );

    expect(refused).toEqual(refused.map(() => true));
    expect(calls).toBe(0);
  });

  it("refuses a public key id that redirects to a non-public address", async () => {
    const requested: { url: string; redirect: unknown }[] = [];
    const resolver = new JwksResolver({
      fetch: async (input, init): Promise<Response> => {
        requested.push({
          url: requestedUrl(input, init).toString(),
          redirect: init?.redirect,
        });
        return new Response(null, {
          status: 302,
          headers: {
            location: "https://169.254.169.254/.well-known/jwks.json",
          },
        });
      },
      resolveHostname: publicHost,
    });

    await expectVerificationError(
      resolver.resolveKey(jwksUrl("peer.example")),
      "non-public address",
    );
    expect(requested).toEqual([
      {
        url: "https://peer.example/.well-known/jwks.json",
        redirect: "manual",
      },
    ]);
  });

  it("refuses a JWKS larger than its size cap", async () => {
    const { publicJwk, keyId } = createKeys();
    const resolver = new JwksResolver({
      fetch: async (): Promise<Response> =>
        Response.json({ keys: [publicJwk], padding: "x".repeat(2_000) }),
      resolveHostname: publicHost,
      maxResponseBytes: 1_000,
    });

    await expectVerificationError(resolver.resolveKey(keyId), "exceeds");
  });

  it("gives up on an endpoint that does not answer in time", async () => {
    const { keyId } = createKeys();
    const resolver = new JwksResolver({
      // Answers only once it is aborted, as a hung server would.
      fetch: (_input, init): Promise<Response> =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        }),
      resolveHostname: publicHost,
      timeoutMs: 20,
    });

    const outcome = await Promise.race([
      resolver.resolveKey(keyId).then(
        () => "resolved",
        () => "refused",
      ),
      new Promise((resolve) => setTimeout(() => resolve("still waiting"), 500)),
    ]);

    expect(outcome).toBe("refused");
  });

  it("keeps no more key sets than its bound, dropping the oldest", async () => {
    const { publicJwk } = createKeys();
    const fetched: string[] = [];
    const resolver = new JwksResolver({
      fetch: async (input, init): Promise<Response> => {
        fetched.push(requestedUrl(input, init).hostname);
        return Response.json({ keys: [publicJwk] });
      },
      resolveHostname: publicHost,
      maxEntries: 2,
    });

    await resolver.resolveKey(jwksUrl("one.example"));
    await resolver.resolveKey(jwksUrl("two.example"));
    await resolver.resolveKey(jwksUrl("three.example"));
    expect(resolver.cachedKeySets).toBe(2);

    // The newest two are still held; the oldest is fetched again.
    await resolver.resolveKey(jwksUrl("three.example"));
    await resolver.resolveKey(jwksUrl("two.example"));
    expect(fetched).toEqual(["one.example", "two.example", "three.example"]);
    await resolver.resolveKey(jwksUrl("one.example"));
    expect(fetched).toEqual([
      "one.example",
      "two.example",
      "three.example",
      "one.example",
    ]);
  });

  /** A key set's host that counts what it is asked, on a clock of its own. */
  function countingResolver(answer: () => Response): {
    resolver: JwksResolver;
    calls: () => number;
    wait: (ms: number) => void;
  } {
    let calls = 0;
    let clock = 1_000_000;
    return {
      calls: () => calls,
      wait: (ms): void => {
        clock += ms;
      },
      resolver: new JwksResolver({
        resolveHostname: publicHost,
        now: () => clock,
        fetch: async (): Promise<Response> => {
          calls++;
          return answer();
        },
      }),
    };
  }

  const refusedKey = (
    resolver: JwksResolver,
    kid = "absent",
  ): Promise<boolean> =>
    resolver
      .resolveKey(jwksUrl("peer.example").replace(/#.*$/, `#${kid}`))
      .then(
        () => false,
        () => true,
      );

  it("asks once for a burst of requests that name a key it does not have", async () => {
    const { publicJwk, keyId } = createKeys();
    const { resolver, calls, wait } = countingResolver(() =>
      Response.json({ keys: [publicJwk] }),
    );

    // Together, one after the other, and under several names.
    await Promise.all([refusedKey(resolver), refusedKey(resolver)]);
    expect(await refusedKey(resolver)).toBe(true);
    expect(await refusedKey(resolver, "another")).toBe(true);
    expect(calls()).toBe(1);
    // A key that is there is still found.
    expect((await resolver.resolveKey(keyId))["kid"]).toBe("test-key");
    expect(calls()).toBe(1);

    wait(11_000);
    expect(await refusedKey(resolver)).toBe(true);
    expect(calls()).toBe(2);
  });

  it("asks once for a burst of requests whose key set cannot be read", async () => {
    const { resolver, calls, wait } = countingResolver(
      () => new Response("Down", { status: 503 }),
    );

    expect(await refusedKey(resolver)).toBe(true);
    expect(await refusedKey(resolver)).toBe(true);
    expect(calls()).toBe(1);

    wait(11_000);
    expect(await refusedKey(resolver)).toBe(true);
    expect(calls()).toBe(2);
  });

  it("asks once for a burst even when the key set says not to keep it", async () => {
    const { publicJwk, keyId } = createKeys();
    const { resolver, calls } = countingResolver(() =>
      Response.json(
        { keys: [publicJwk] },
        { headers: { "cache-control": "max-age=0" } },
      ),
    );

    await resolver.resolveKey(keyId);
    await resolver.resolveKey(keyId);

    expect(calls()).toBe(1);
  });

  it("keeps the keys it has when asking again fails", async () => {
    const { publicJwk, keyId } = createKeys();
    let up = true;
    const { resolver, wait } = countingResolver(() =>
      up
        ? Response.json({ keys: [publicJwk] })
        : new Response("Down", { status: 503 }),
    );
    await resolver.resolveKey(keyId);

    up = false;
    wait(11_000);

    expect(await refusedKey(resolver)).toBe(true);
    expect((await resolver.resolveKey(keyId))["kid"]).toBe("test-key");
  });
});
