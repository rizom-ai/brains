import { describe, expect, it, mock } from "bun:test";
import type { FetchLike } from "../src/fetch-like";
import {
  createPinnedPublicFetch,
  UnsafePublicResourceError,
} from "../src/safe-public-fetch";

interface Sent {
  readonly url: string;
  readonly host: string | null;
  readonly serverName: string | undefined;
  readonly redirect: RequestRedirect | undefined;
}

/** Records what it was asked to connect to, and answers `answer`. */
function recording(answer: () => Response = () => new Response("ok")): {
  readonly fetchFn: ReturnType<typeof mock<FetchLike>>;
  readonly sent: Sent[];
} {
  const sent: Sent[] = [];
  const fetchFn = mock<FetchLike>(async (input, init) => {
    const tls = init && "tls" in init ? init.tls : undefined;
    sent.push({
      url: String(input),
      host: new Headers(init?.headers).get("host"),
      serverName:
        typeof tls === "object" && tls !== null && "serverName" in tls
          ? String(tls.serverName)
          : undefined,
      redirect: init?.redirect,
    });
    return answer();
  });
  return { fetchFn, sent };
}

describe("createPinnedPublicFetch", () => {
  it("connects to the address it checked, keeping the name for Host and TLS", async () => {
    const { fetchFn, sent } = recording();
    const pinnedFetch = createPinnedPublicFetch({
      fetchFn,
      resolveHostname: async () => ["93.184.216.34"],
    });

    const response = await pinnedFetch("https://peer.example:8443/a2a?x=1", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });

    expect(response.status).toBe(200);
    expect(sent).toEqual([
      {
        url: "https://93.184.216.34:8443/a2a?x=1",
        host: "peer.example:8443",
        serverName: "peer.example",
        redirect: "manual",
      },
    ]);
  });

  it("writes an IPv6 address in brackets", async () => {
    const { fetchFn, sent } = recording();
    const pinnedFetch = createPinnedPublicFetch({
      fetchFn,
      resolveHostname: async () => ["2606:4700::6810:84e5"],
    });

    await pinnedFetch("https://peer.example/a2a");

    expect(sent[0]?.url).toBe("https://[2606:4700::6810:84e5]/a2a");
    expect(sent[0]?.host).toBe("peer.example");
  });

  it("looks the host up for every request, and refuses one that now names a private address", async () => {
    const { fetchFn } = recording();
    const answers = [["93.184.216.34"], ["10.0.0.5"]];
    const resolveHostname = mock(
      async (): Promise<string[]> => answers.shift() ?? [],
    );
    const pinnedFetch = createPinnedPublicFetch({ fetchFn, resolveHostname });

    await pinnedFetch("https://peer.example/a2a");
    await expect(pinnedFetch("https://peer.example/a2a")).rejects.toThrow(
      UnsafePublicResourceError,
    );

    expect(resolveHostname).toHaveBeenCalledTimes(2);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("refuses a host with any private address among its answers", async () => {
    const { fetchFn } = recording();
    const pinnedFetch = createPinnedPublicFetch({
      fetchFn,
      resolveHostname: async () => ["93.184.216.34", "127.0.0.1"],
    });

    await expect(pinnedFetch("https://peer.example/a2a")).rejects.toThrow(
      /non-public/,
    );
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("refuses plain HTTP and a private address written into the URL", async () => {
    const { fetchFn } = recording();
    const pinnedFetch = createPinnedPublicFetch({
      fetchFn,
      resolveHostname: async () => ["93.184.216.34"],
    });

    await expect(pinnedFetch("http://peer.example/a2a")).rejects.toThrow(
      /HTTPS/,
    );
    await expect(pinnedFetch("https://192.168.1.4/a2a")).rejects.toThrow(
      /non-public/,
    );
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("hands a redirect back unfollowed", async () => {
    const { fetchFn } = recording(
      () =>
        new Response(null, {
          status: 307,
          headers: { location: "https://127.0.0.1/internal" },
        }),
    );
    const pinnedFetch = createPinnedPublicFetch({
      fetchFn,
      resolveHostname: async () => ["93.184.216.34"],
    });

    const response = await pinnedFetch("https://peer.example/a2a", {
      redirect: "follow",
    });

    expect(response.status).toBe(307);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("hands the body back unread, as it arrives", async () => {
    let pulled = 0;
    const { fetchFn } = recording(
      () =>
        new Response(
          new ReadableStream<Uint8Array>({
            pull(controller): void {
              pulled += 1;
              controller.enqueue(new TextEncoder().encode("data: x\n\n"));
            },
          }),
        ),
    );
    const pinnedFetch = createPinnedPublicFetch({
      fetchFn,
      resolveHostname: async () => ["93.184.216.34"],
    });

    const response = await pinnedFetch("https://peer.example/a2a");
    const reader = response.body?.getReader();
    const first = await reader?.read();
    await reader?.cancel();

    expect(new TextDecoder().decode(first?.value)).toBe("data: x\n\n");
    // An endless stream: a buffering fetch would never have returned.
    expect(pulled).toBeLessThan(5);
  });
});
