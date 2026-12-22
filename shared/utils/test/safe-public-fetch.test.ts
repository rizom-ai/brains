import { describe, expect, it, mock } from "bun:test";
import type { FetchLike } from "../src/fetch-like";
import {
  createPinnedPublicFetch,
  createSafePublicFetch,
  type GuardedFetch,
  UnsafePublicResourceError,
} from "../src/safe-public-fetch";

interface Sent {
  readonly url: string;
  readonly host: string | null;
  readonly serverName: string | undefined;
}

function serverNameOf(init: RequestInit | undefined): string | undefined {
  const tls = init && "tls" in init ? init.tls : undefined;
  return typeof tls === "object" && tls !== null && "serverName" in tls
    ? String(tls.serverName)
    : undefined;
}

/** Records where each request was sent; answers by the name it was sent for. */
function recording(answers: Record<string, () => Response>): {
  readonly fetchFn: ReturnType<typeof mock<FetchLike>>;
  readonly sent: Sent[];
} {
  const sent: Sent[] = [];
  const fetchFn = mock<FetchLike>(async (input, init) => {
    const host = new Headers(init?.headers).get("host");
    sent.push({ url: String(input), host, serverName: serverNameOf(init) });
    const named = new URL(String(input));
    if (host) named.host = host;
    return answers[named.toString()]?.() ?? new Response("ok");
  });
  return { fetchFn, sent };
}

function safeFetch(
  fetchFn: FetchLike,
  resolveHostname: (hostname: string) => Promise<string[]>,
): GuardedFetch {
  return createSafePublicFetch({
    fetchFn,
    resolveHostname,
    timeoutMs: 1000,
    maxResponseBytes: 1024,
    maxRedirects: 2,
  });
}

describe("createSafePublicFetch connects to the address it checked", () => {
  it("sends the request to the checked address, never to a second lookup", async () => {
    // DNS rebinding: public when checked, private for anyone who asks again.
    let lookups = 0;
    const resolveHostname = mock(async (): Promise<string[]> => {
      lookups += 1;
      return lookups === 1 ? ["93.184.216.34"] : ["10.0.0.5"];
    });
    const { fetchFn, sent } = recording({});

    const response = await safeFetch(
      fetchFn,
      resolveHostname,
    )("https://peer.example/.well-known/agent-card.json");

    expect(response.status).toBe(200);
    expect(resolveHostname).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([
      {
        url: "https://93.184.216.34/.well-known/agent-card.json",
        host: "peer.example",
        serverName: "peer.example",
      },
    ]);
  });

  it("checks each redirect hop and sends it to that hop's checked address", async () => {
    const addresses: Record<string, string[][]> = {
      "peer.example": [["93.184.216.34"]],
      // Public when the hop is checked, private on any later lookup.
      "cdn.example": [["198.51.99.7"], ["10.0.0.5"]],
    };
    const resolveHostname = mock(
      async (hostname: string): Promise<string[]> =>
        addresses[hostname]?.shift() ?? ["10.0.0.5"],
    );
    const { fetchFn, sent } = recording({
      "https://peer.example/card": () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://cdn.example:8443/card?v=2" },
        }),
    });

    await safeFetch(fetchFn, resolveHostname)("https://peer.example/card");

    expect(sent).toEqual([
      {
        url: "https://93.184.216.34/card",
        host: "peer.example",
        serverName: "peer.example",
      },
      {
        url: "https://198.51.99.7:8443/card?v=2",
        host: "cdn.example:8443",
        serverName: "cdn.example",
      },
    ]);
    expect(resolveHostname).toHaveBeenCalledTimes(2);
  });

  it("resolves a relative redirect against the name, not the address", async () => {
    const { fetchFn, sent } = recording({
      "https://peer.example/card": () =>
        new Response(null, { status: 301, headers: { location: "/moved" } }),
    });

    await safeFetch(fetchFn, async () => ["93.184.216.34"])(
      "https://peer.example/card",
    );

    expect(sent[1]).toEqual({
      url: "https://93.184.216.34/moved",
      host: "peer.example",
      serverName: "peer.example",
    });
  });

  it("refuses a redirect hop whose host now names a private address", async () => {
    const { fetchFn } = recording({
      "https://peer.example/card": () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://inside.example/card" },
        }),
    });

    await expect(
      safeFetch(fetchFn, async (hostname) =>
        hostname === "peer.example" ? ["93.184.216.34"] : ["192.168.1.4"],
      )("https://peer.example/card"),
    ).rejects.toThrow(UnsafePublicResourceError);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("connects to an IPv6 address in brackets", async () => {
    const { fetchFn, sent } = recording({});

    await safeFetch(fetchFn, async () => ["2606:4700::6810:84e5"])(
      "https://peer.example/card",
    );

    expect(sent[0]).toEqual({
      url: "https://[2606:4700::6810:84e5]/card",
      host: "peer.example",
      serverName: "peer.example",
    });
  });

  it("sends a URL that names a public IPv6 address as it is, with no server name", async () => {
    const resolveHostname = mock(async (): Promise<string[]> => []);
    const { fetchFn, sent } = recording({});

    await safeFetch(
      fetchFn,
      resolveHostname,
    )("https://[2606:4700::6810:84e5]/card");

    expect(resolveHostname).not.toHaveBeenCalled();
    expect(sent[0]?.url).toBe("https://[2606:4700::6810:84e5]/card");
    expect(sent[0]?.serverName).toBeUndefined();
  });

  it("connects to the first of several public addresses, and refuses a host with any private one", async () => {
    const { fetchFn, sent } = recording({});

    await safeFetch(fetchFn, async () => [
      "2606:4700::6810:84e5",
      "93.184.216.34",
    ])("https://peer.example/card");
    expect(sent[0]?.url).toBe("https://[2606:4700::6810:84e5]/card");

    for (const answer of [
      ["93.184.216.34", "10.0.0.5"],
      ["::1", "93.184.216.34"],
      ["93.184.216.34", "::ffff:127.0.0.1"],
    ]) {
      await expect(
        safeFetch(fetchFn, async () => answer)("https://peer.example/card"),
      ).rejects.toThrow(/non-public/);
    }
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe("a guarded fetch takes a URL, never a Request", () => {
  // A Request's method, headers, body and signal are not what is sent: only
  // the URL and init are. So a Request is refused, by type and at run time.
  const guards = (fetchFn: FetchLike): Record<string, GuardedFetch> => ({
    safe: safeFetch(fetchFn, async () => ["93.184.216.34"]),
    pinned: createPinnedPublicFetch({
      fetchFn,
      resolveHostname: async () => ["93.184.216.34"],
    }),
  });

  it("does not type-check a Request", () => {
    const { fetchFn } = recording({});
    const { safe, pinned } = guards(fetchFn);
    const request = new Request("https://peer.example/card", {
      method: "POST",
    });

    // Never called: this test is the compile-time check.
    const typeOnly = (): void => {
      // @ts-expect-error a guarded fetch takes a URL string or URL
      void safe?.(request);
      // @ts-expect-error a guarded fetch takes a URL string or URL
      void pinned?.(request);
    };

    expect(typeof typeOnly).toBe("function");
  });

  it("refuses a Request at run time, sending nothing", async () => {
    const { fetchFn } = recording({});
    const request = new Request("https://peer.example/card", {
      method: "POST",
      body: "payload",
    });

    for (const guarded of Object.values(guards(fetchFn))) {
      // As a caller with no types would: past the compile-time refusal.
      const called: unknown = Reflect.apply(guarded, undefined, [request]);
      await expect(Promise.resolve(called)).rejects.toThrow(
        /takes a URL string or URL, not a Request/,
      );
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("takes a URL object as well as a string", async () => {
    const { fetchFn, sent } = recording({});

    for (const guarded of Object.values(guards(fetchFn))) {
      await guarded(new URL("https://peer.example/card"));
    }

    expect(sent.map(({ url, host }) => [url, host])).toEqual([
      ["https://93.184.216.34/card", "peer.example"],
      ["https://93.184.216.34/card", "peer.example"],
    ]);
  });
});
