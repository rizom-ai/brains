import { describe, expect, it } from "bun:test";
import type { A2AClientDeps, FetchFn } from "../src/client";
import { postToPeer } from "../src/peer-request";
import { requestedUrl } from "@brains/utils/safe-public-fetch";

/** A test's peers are in no DNS; each resolves to a public address. */
const resolvePublicHost = async (): Promise<string[]> => ["93.184.216.34"];

const CARD_URL = "https://peer.example/.well-known/agent-card.json";
const ENDPOINT = "https://peer.example/a2a";

interface Sent {
  url: string;
  init: RequestInit | undefined;
}

function network(endpoint: () => Promise<Response>): {
  fetch: FetchFn;
  sent: Sent[];
} {
  const sent: Sent[] = [];
  const fetch: FetchFn = async (input, init) => {
    const url = String(input);
    // The card is asked by name, sent to the address the name was checked at.
    if (requestedUrl(input, init).toString() === CARD_URL) {
      return Response.json({ name: "Peer", url: ENDPOINT });
    }
    sent.push({ url, init });
    return endpoint();
  };
  return { fetch, sent };
}

describe("postToPeer", () => {
  it("signs and sends one JSON-RPC request to the card's endpoint", async () => {
    const { fetch, sent } = network(async () => Response.json({ result: 1 }));
    const signed: Record<string, string>[] = [];
    const deps: A2AClientDeps = {
      fetch,
      resolveHostname: resolvePublicHost,
      requestSigner: async ({ headers }) => {
        signed.push({ ...headers });
        headers["Signature"] = "sig";
      },
    };

    const posted = await postToPeer(
      {
        agentId: "peer.example",
        method: "message/send",
        params: { a: 1 },
        headers: { "X-A2A-Extensions": "ext" },
      },
      deps,
    );

    expect(posted).toMatchObject({ status: "responded" });
    expect(sent).toHaveLength(1);
    // Sent to the address the host was checked at, the name in the Host header.
    expect(sent[0]?.url).toBe("https://93.184.216.34/a2a");
    expect(
      Object.fromEntries(new Headers(sent[0]?.init?.headers).entries()),
    ).toEqual({
      "content-type": "application/json",
      "x-a2a-extensions": "ext",
      signature: "sig",
      host: "peer.example",
    });
    expect(signed).toEqual([
      { "Content-Type": "application/json", "X-A2A-Extensions": "ext" },
    ]);
    expect(JSON.parse(String(sent[0]?.init?.body))).toMatchObject({
      jsonrpc: "2.0",
      method: "message/send",
      params: { a: 1 },
    });
    expect(sent[0]?.init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("omits params when the method takes none", async () => {
    const { fetch, sent } = network(async () => Response.json({}));
    await postToPeer(
      { agentId: "peer.example", method: "m" },
      { fetch, resolveHostname: resolvePublicHost },
    );
    expect(JSON.parse(String(sent[0]?.init?.body))).not.toHaveProperty(
      "params",
    );
  });

  it("answers from the card without contacting the endpoint", async () => {
    const { fetch, sent } = network(async () => Response.json({}));
    const posted = await postToPeer(
      {
        agentId: "peer.example",
        method: "m",
        beforeSend: (card) => (card.brainName === "Peer" ? "early" : undefined),
      },
      { fetch, resolveHostname: resolvePublicHost },
    );
    expect(posted).toBe("early");
    expect(sent).toHaveLength(0);
  });

  it("follows no redirect from the endpoint, so a public peer cannot bounce the request inside", async () => {
    const { fetch, sent } = network(async () => Response.json({}));

    await postToPeer(
      { agentId: "peer.example", method: "m" },
      { fetch, resolveHostname: resolvePublicHost },
    );

    expect(sent[0]?.init?.redirect).toBe("error");
  });

  it("refuses a peer whose host is on a private address before any request", async () => {
    const asked: string[] = [];
    const fetch: FetchFn = async (input) => {
      asked.push(String(input));
      return Response.json({
        name: "Inside",
        url: "https://inside.example/a2a",
      });
    };

    const posted = await postToPeer(
      { agentId: "inside.example", method: "m" },
      { fetch, resolveHostname: async () => ["169.254.169.254"] },
    );

    expect(posted).toMatchObject({
      status: "refused",
      code: "agent_card_unavailable",
    });
    expect(asked).toEqual([]);
  });

  it("sends nothing once the peer's host names a private address after its card was checked", async () => {
    // DNS rebinding: the host answers public while its card is checked,
    // then private when the request is sent.
    let cardServed = false;
    const { fetch: serve, sent } = network(async () => Response.json({}));
    const fetch: FetchFn = async (input, init) => {
      if (requestedUrl(input, init).toString() === CARD_URL) cardServed = true;
      return serve(input, init);
    };

    const posted = await postToPeer(
      { agentId: "peer.example", method: "m" },
      {
        fetch,
        resolveHostname: async () =>
          cardServed ? ["10.0.0.5"] : ["93.184.216.34"],
      },
    );

    expect(cardServed).toBe(true);
    expect(sent).toEqual([]);
    expect(posted).toMatchObject({
      status: "refused",
      code: "peer_failed",
      error: expect.stringContaining("non-public address: 10.0.0.5"),
    });
  });

  it("refuses an unreadable card and a failed transport", async () => {
    const unreachable: FetchFn = async () => {
      throw new Error("offline");
    };
    expect(
      await postToPeer(
        { agentId: "peer.example", method: "m" },
        {
          resolveHostname: resolvePublicHost,
          fetch: unreachable,
        },
      ),
    ).toMatchObject({ status: "refused", code: "agent_card_unavailable" });

    const { fetch } = network(async () => {
      throw new Error("reset");
    });
    expect(
      await postToPeer(
        { agentId: "peer.example", method: "m" },
        { fetch, resolveHostname: resolvePublicHost },
      ),
    ).toMatchObject({ status: "refused", code: "peer_failed" });
  });
});
