import { describe, expect, it, mock } from "bun:test";
import { generateKeyPairSync, type JsonWebKey } from "node:crypto";
import {
  ENTITY_SHARING_EXTENSION_URI,
  sharedEntityStatement,
  type SharedEntity,
} from "@brains/contracts";
import { signStatement } from "@brains/http-signatures";
import { computeContentHash } from "@brains/utils/hash";
import type { A2AClientDeps, FetchFn } from "../src/client";
import { resolvePublicHost } from "./a2a-plugin";
import {
  fetchSharedEntity,
  fetchEntrySearch,
  fetchResolvedEntry,
  fetchSharedEntityListing,
} from "../src/shared-entity-client";
import { requestedUrl } from "@brains/utils/safe-public-fetch";

const PEER = "peer.example";
const PRICING = "---\ntitle: Pricing\n---\nWhat we charge.";

/** A brain's signing key, as its JWKS publishes it. */
function brainKey(domain: string): {
  privateJwk: JsonWebKey;
  publicJwk: JsonWebKey;
  keyId: string;
} {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const publicJwk = publicKey.export({ format: "jwk" });
  publicJwk["kid"] = "k1";
  return {
    privateJwk: privateKey.export({ format: "jwk" }),
    publicJwk,
    keyId: `https://${domain}/.well-known/jwks.json#k1`,
  };
}

const peerKey = brainKey(PEER);
const strangerKey = brainKey("stranger.example");

/** An entity as a brain serves it: its document, that document's hash, signed. */
function served(
  input: {
    id?: string;
    markdown?: string;
    key?: ReturnType<typeof brainKey>;
  } = {},
): SharedEntity {
  const key = input.key ?? peerKey;
  const unsigned = {
    entityType: "note",
    id: input.id ?? "pricing",
    markdown: input.markdown ?? PRICING,
    contentHash: computeContentHash(input.markdown ?? PRICING),
  };
  const signedAt = "2026-11-26T08:00:00.000Z";
  return {
    ...unsigned,
    attestation: {
      signedAt,
      keyId: key.keyId,
      signature: signStatement(
        sharedEntityStatement({ ...unsigned, attestation: { signedAt } }),
        key.privateJwk,
      ),
    },
  };
}

function answering(data: unknown): () => Response {
  return () =>
    Response.json({
      jsonrpc: "2.0",
      id: 1,
      result: {
        kind: "message",
        messageId: "m",
        role: "agent",
        parts: [{ kind: "data", data }],
      },
    });
}

interface Saved {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
}

function directory(status: string | undefined): A2AClientDeps["entityService"] {
  const saved: Saved | null = status
    ? {
        id: PEER,
        content: "",
        metadata: { status, url: `https://${PEER}/a2a` },
      }
    : null;
  return { getEntity: async () => saved };
}

/** The peer as the network shows it: its Agent Card and its A2A endpoint. */
function peer(
  input: {
    shares?: boolean;
    answer?: () => Response;
  } = {},
): { fetch: FetchFn; requests: Request[] } {
  const requests: Request[] = [];
  const fetch = mock(
    async (url: string | URL | Request, init?: RequestInit) => {
      const request = new Request(url, init);
      requests.push(request);
      // By name: the guard sends each request to the address it checked.
      const named = requestedUrl(request);
      if (request.url.endsWith("/.well-known/agent-card.json")) {
        return Response.json({
          name: "Peer",
          url: `https://${PEER}/a2a`,
          capabilities: {
            extensions:
              input.shares === false
                ? []
                : [{ uri: ENTITY_SHARING_EXTENSION_URI }],
          },
        });
      }
      if (request.url.endsWith("/.well-known/jwks.json")) {
        return Response.json({
          keys: [
            named.host === PEER ? peerKey.publicJwk : strangerKey.publicJwk,
          ],
        });
      }
      return (input.answer ?? answering(served()))();
    },
  );
  return { fetch, requests };
}

/** An answer that never ends and names no length, and how much was read. */
function endless(): { response: () => Response; pulled: () => number } {
  let sent = 0;
  return {
    pulled: () => sent,
    response: () =>
      new Response(
        new ReadableStream<Uint8Array>({
          pull(controller): void {
            // Far past any limit: a reader without one stops here.
            if (sent > 32 * 1024 * 1024) return controller.close();
            sent += 256 * 1024;
            controller.enqueue(new Uint8Array(256 * 1024).fill(32));
          },
        }),
      ),
  };
}

const signer: NonNullable<A2AClientDeps["requestSigner"]> = async (request) => {
  request.headers["signature"] = "signed";
};

function deps(
  network: { fetch: FetchFn },
  options: {
    status?: string | undefined;
    approved?: boolean;
    signed?: boolean;
  } = {},
): A2AClientDeps {
  return {
    fetch: network.fetch,
    resolveHostname: resolvePublicHost,
    entityService: directory("status" in options ? options.status : "approved"),
    isContactApproved: async () => options.approved ?? true,
    ...(options.signed !== false && { requestSigner: signer }),
  };
}

const wanted = { agent: PEER, entityType: "note", id: "pricing" };

describe("asking a peer for one shared entity", () => {
  it("returns the entity an approved peer serves", async () => {
    const network = peer();

    const result = await fetchSharedEntity(wanted, deps(network));

    expect(result).toEqual({ status: "found", entity: served() });
    const sent = network.requests.find((request) => request.method === "POST");
    // Sent to the address the host was checked at, the name in the Host header.
    expect(sent?.url).toBe("https://93.184.216.34/a2a");
    expect(sent?.headers.get("host")).toBe(PEER);
    expect(sent?.headers.get("x-a2a-extensions")).toBe(
      ENTITY_SHARING_EXTENSION_URI,
    );
    expect(sent?.headers.get("signature")).toBe("signed");
    expect(await sent?.json()).toMatchObject({
      method: "message/send",
      params: {
        message: {
          parts: [
            {
              kind: "data",
              data: { op: "get", entityType: "note", id: "pricing" },
            },
          ],
        },
      },
    });
  });

  for (const [why, options, code] of [
    ["is not approved", { approved: false }, "agent_not_approved"],
    ["is archived", { status: "archived" }, "agent_archived"],
    ["is not saved", { status: undefined }, "agent_not_saved"],
  ] as const) {
    it(`refuses a peer that ${why}, before any network contact`, async () => {
      const network = peer();

      const result = await fetchSharedEntity(wanted, deps(network, options));

      expect(result).toMatchObject({ status: "refused", code });
      expect(network.requests).toEqual([]);
    });
  }

  it("says not found when the peer answers 404", async () => {
    const network = peer({
      answer: () => Response.json({ error: "Not found" }, { status: 404 }),
    });

    expect(await fetchSharedEntity(wanted, deps(network))).toEqual({
      status: "not-found",
    });
  });

  it("refuses a peer whose card does not offer shared entities, without asking", async () => {
    const network = peer({ shares: false });

    const result = await fetchSharedEntity(wanted, deps(network));

    expect(result).toMatchObject({ status: "refused", code: "not_offered" });
    expect(network.requests).toHaveLength(1);
  });

  it("refuses to ask unsigned: a peer serves only callers it can verify", async () => {
    const network = peer();

    const result = await fetchSharedEntity(
      wanted,
      deps(network, { signed: false }),
    );

    expect(result).toMatchObject({ status: "refused", code: "unsigned" });
    expect(network.requests).toEqual([]);
  });

  it("refuses a document that is not the one the peer signed", async () => {
    const network = peer({
      answer: answering({ ...served(), markdown: `${PRICING} And more.` }),
    });

    expect(await fetchSharedEntity(wanted, deps(network))).toMatchObject({
      status: "refused",
      code: "unverified",
    });
  });

  it("refuses a hash the peer's signature does not cover", async () => {
    const forged = `${PRICING} And more.`;
    const network = peer({
      answer: answering({
        ...served(),
        markdown: forged,
        contentHash: computeContentHash(forged),
      }),
    });

    expect(await fetchSharedEntity(wanted, deps(network))).toMatchObject({
      status: "refused",
      code: "unverified",
    });
  });

  it("refuses an entity signed by a brain other than the peer asked", async () => {
    const network = peer({ answer: answering(served({ key: strangerKey })) });

    expect(await fetchSharedEntity(wanted, deps(network))).toMatchObject({
      status: "refused",
      code: "unverified",
    });
  });

  it("refuses an entity that comes unsigned", async () => {
    const { attestation: _unsigned, ...bare } = served();
    const network = peer({ answer: answering(bare) });

    expect(await fetchSharedEntity(wanted, deps(network))).toMatchObject({
      status: "refused",
      code: "unreadable_answer",
    });
  });

  it("refuses an answer that is not the entity asked for", async () => {
    const network = peer({
      answer: answering(served({ id: "something-else" })),
    });

    expect(await fetchSharedEntity(wanted, deps(network))).toMatchObject({
      status: "refused",
      code: "unreadable_answer",
    });
  });

  it("lists what an approved peer offers", async () => {
    const entities = [{ entityType: "note", id: "pricing", title: "Pricing" }];
    const network = peer({ answer: answering({ entities }) });

    expect(
      await fetchSharedEntityListing({ agent: PEER }, deps(network)),
    ).toEqual({ status: "found", entities });
    const sent = network.requests.find((request) => request.method === "POST");
    expect(sent?.headers.get("signature")).toBe("signed");
    expect(await sent?.json()).toMatchObject({
      params: { message: { parts: [{ kind: "data", data: { op: "list" } }] } },
    });
  });

  it("says not found when the peer lists nothing for this brain", async () => {
    const network = peer({
      answer: () => Response.json({ error: "Not found" }, { status: 404 }),
    });

    expect(
      await fetchSharedEntityListing({ agent: PEER }, deps(network)),
    ).toEqual({ status: "not-found" });
  });

  it("refuses to list a peer that is not approved, before any network contact", async () => {
    const network = peer();

    expect(
      await fetchSharedEntityListing(
        { agent: PEER },
        deps(network, { approved: false }),
      ),
    ).toMatchObject({ status: "refused", code: "agent_not_approved" });
    expect(network.requests).toEqual([]);
  });

  it("refuses when the peer fails", async () => {
    const network = peer({
      answer: () => new Response("boom", { status: 502 }),
    });

    expect(await fetchSharedEntity(wanted, deps(network))).toMatchObject({
      status: "refused",
      code: "peer_failed",
    });
  });
});

describe("asking any brain where its entry is", () => {
  const entry = {
    entityType: "post",
    id: "scale",
    title: "Scale Without a Center",
    url: "https://peer.example/essays/scale",
  };
  const asked = { brain: "Peer.Example", entityType: "post", id: "scale" };

  it("returns the title and page of a brain never saved or approved, signed when it can", async () => {
    const network = peer({ answer: answering(entry) });

    const result = await fetchResolvedEntry(
      asked,
      deps(network, { status: undefined, approved: false }),
    );

    expect(result).toEqual({ status: "found", entry });
    const sent = network.requests.at(-1);
    expect(sent?.headers.get("signature")).toBe("signed");
    expect(await sent?.json()).toMatchObject({
      params: {
        message: {
          parts: [{ data: { op: "resolve", entityType: "post", id: "scale" } }],
        },
      },
    });
  });

  it("asks unsigned when this brain cannot sign", async () => {
    const network = peer({ answer: answering(entry) });

    const result = await fetchResolvedEntry(
      asked,
      deps(network, { signed: false }),
    );

    expect(result).toEqual({ status: "found", entry });
    expect(network.requests.at(-1)?.headers.get("signature")).toBeNull();
  });

  it("says not found on the brain's 404, and refuses an answer about another entry", async () => {
    const missing = peer({
      answer: () => Response.json({ error: "Not found" }, { status: 404 }),
    });
    expect(await fetchResolvedEntry(asked, deps(missing))).toEqual({
      status: "not-found",
    });

    const other = peer({ answer: answering({ ...entry, id: "other" }) });
    expect(await fetchResolvedEntry(asked, deps(other))).toMatchObject({
      status: "refused",
      code: "unreadable_answer",
    });
  });

  it("refuses a page that is not a web page, as an answer it cannot read", async () => {
    for (const url of [
      "javascript:alert(document.cookie)",
      " JavaScript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
    ]) {
      const hostile = peer({ answer: answering({ ...entry, url }) });
      expect(await fetchResolvedEntry(asked, deps(hostile))).toMatchObject({
        status: "refused",
        code: "unreadable_answer",
      });
    }
  });

  it("asks for a shared entry's text when told to, and takes only what the brain asked signed", async () => {
    const network = peer({ answer: answering(served()) });
    const wanted = { brain: "Peer.Example", entityType: "note", id: "pricing" };

    const result = await fetchResolvedEntry(
      { ...wanted, shared: true },
      deps(network),
    );

    expect(result).toEqual({ status: "shared", entity: served() });
    const sent = network.requests.find(({ method }) => method === "POST");
    expect(await sent?.json()).toMatchObject({
      params: {
        message: {
          parts: [
            {
              data: {
                op: "resolve",
                entityType: "note",
                id: "pricing",
                shared: true,
              },
            },
          ],
        },
      },
    });

    const forged = peer({ answer: answering(served({ key: strangerKey })) });
    expect(
      await fetchResolvedEntry({ ...wanted, shared: true }, deps(forged)),
    ).toMatchObject({ status: "refused", code: "unverified" });
  });
});

describe("searching any brain's entries", () => {
  const found = {
    entityType: "post",
    id: "tea",
    title: "Tea Ceremonies",
    excerpt: "Steep it",
    url: "https://peer.example/essays/tea",
    score: 0.9,
  };
  const asked = { brain: "Peer.Example", query: "tea ceremonies", limit: 5 };

  it("sends only the words typed to a brain never saved or approved, signed when it can", async () => {
    const network = peer({ answer: answering({ results: [found] }) });

    const result = await fetchEntrySearch(
      { ...asked, publicOnly: true },
      deps(network, { status: undefined, approved: false }),
    );

    expect(result).toEqual({ status: "found", results: [found] });
    const sent = network.requests.at(-1);
    expect(sent?.headers.get("signature")).toBe("signed");
    expect(await sent?.json()).toMatchObject({
      params: {
        message: {
          parts: [
            {
              data: {
                op: "search",
                query: "tea ceremonies",
                limit: 5,
                publicOnly: true,
              },
            },
          ],
        },
      },
    });
  });

  it("sends a vector beside the words when it has one, and none otherwise", async () => {
    const vector = {
      model: "openai:text-embedding-3-small",
      dimensions: 2,
      promptRevision: 0,
      values: [0.6, 0.8],
    };
    const network = peer({ answer: answering({ results: [found] }) });

    await fetchEntrySearch({ ...asked, vector }, deps(network));
    await fetchEntrySearch(asked, deps(network));

    const [withVector, without] = await Promise.all(
      network.requests
        .filter((request) => request.method === "POST")
        .map((request) => request.json()),
    );
    expect(withVector).toMatchObject({
      params: {
        message: {
          parts: [{ data: { op: "search", query: "tea ceremonies", vector } }],
        },
      },
    });
    expect(JSON.stringify(without)).not.toContain("vector");
  });

  it("stops reading an answer that does not end", async () => {
    for (const status of [200, 429]) {
      const answer = endless();
      const network = peer({
        answer: () => new Response(answer.response().body, { status }),
      });
      expect(await fetchEntrySearch(asked, deps(network))).toMatchObject({
        status: "refused",
      });
      expect(answer.pulled()).toBeLessThan(12 * 1024 * 1024);
    }
  });

  it("hears a brain past its limits as busy, with when to ask again", async () => {
    const network = peer({
      answer: () =>
        Response.json(
          { error: "busy", retryAfterSeconds: 600 },
          { status: 429 },
        ),
    });

    expect(await fetchEntrySearch(asked, deps(network))).toEqual({
      status: "refused",
      code: "busy",
      error: "peer.example is busy; search it again later.",
      retryAfterSeconds: 600,
    });
  });

  it("says not found from a brain from before it could be searched, and refuses an unreadable answer", async () => {
    const old = peer({
      answer: () => Response.json({ error: "Not found" }, { status: 404 }),
    });
    expect(await fetchEntrySearch(asked, deps(old))).toEqual({
      status: "not-found",
    });

    const garbled = peer({ answer: answering({ found: "everything" }) });
    expect(await fetchEntrySearch(asked, deps(garbled))).toMatchObject({
      status: "refused",
      code: "unreadable_answer",
    });
  });
});
