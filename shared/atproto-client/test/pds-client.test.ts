import { describe, expect, it } from "bun:test";
import type { FetchLike } from "@brains/utils/fetch-like";
import { caughtError } from "@brains/test-utils";
import { AtprotoPdsClient, AtprotoRequestError } from "../src";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("AtprotoPdsClient", () => {
  it("aborts requests that exceed the request timeout", async () => {
    // Mirrors real fetch: hangs until the provided signal aborts.
    const hangingFetch: FetchLike = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(
            init.signal?.reason instanceof Error
              ? init.signal.reason
              : new Error("aborted"),
          );
        });
      });

    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com/",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: hangingFetch,
      requestTimeoutMs: 20,
    });

    let failure: unknown;
    try {
      await client.createSession();
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(Error);
  });

  it("creates a session with app password credentials", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchMock: FetchLike = (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      return Promise.resolve(
        jsonResponse({
          did: "did:plc:repo",
          handle: "brain.example.com",
          accessJwt: "access-token",
          refreshJwt: "refresh-token",
        }),
      );
    };

    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com/",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: fetchMock,
    });

    const session = await client.createSession();

    expect(session.did).toBe("did:plc:repo");
    expect(calls[0]?.url).toBe(
      "https://pds.example.com/xrpc/com.atproto.server.createSession",
    );
    expect(calls[0]?.init?.method).toBe("POST");
    expect(calls[0]?.init?.body).toBe(
      JSON.stringify({ identifier: "brain.example.com", password: "secret" }),
    );
  });

  it("creates records with an authenticated session", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchMock: FetchLike = (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith("com.atproto.server.createSession")) {
        return Promise.resolve(
          jsonResponse({
            did: "did:plc:repo",
            handle: "brain.example.com",
            accessJwt: "access-token",
            refreshJwt: "refresh-token",
          }),
        );
      }
      return Promise.resolve(
        jsonResponse({ uri: "at://repo/record", cid: "cid" }),
      );
    };

    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: fetchMock,
    });

    const result = await client.createRecord({
      repo: "did:plc:repo",
      collection: "ai.rizom.brain.card",
      rkey: "self",
      record: { name: "Brain", createdAt: "2026-05-28T00:00:00.000Z" },
    });

    expect(result.uri).toBe("at://repo/record");
    expect(calls[1]?.url).toBe(
      "https://pds.example.com/xrpc/com.atproto.repo.createRecord",
    );
    expect(calls[1]?.init?.headers).toEqual({
      Authorization: "Bearer access-token",
      "Content-Type": "application/json",
    });
    expect(calls[1]?.init?.body).toBe(
      JSON.stringify({
        repo: "did:plc:repo",
        collection: "ai.rizom.brain.card",
        record: { name: "Brain", createdAt: "2026-05-28T00:00:00.000Z" },
        rkey: "self",
      }),
    );
  });

  it("puts records with an authenticated session", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchMock: FetchLike = (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith("com.atproto.server.createSession")) {
        return Promise.resolve(
          jsonResponse({
            did: "did:plc:repo",
            handle: "brain.example.com",
            accessJwt: "access-token",
            refreshJwt: "refresh-token",
          }),
        );
      }
      return Promise.resolve(
        jsonResponse({ uri: "at://repo/card/self", cid: "cid" }),
      );
    };

    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: fetchMock,
    });

    const result = await client.putRecord({
      repo: "did:plc:repo",
      collection: "ai.rizom.brain.card",
      rkey: "self",
      validate: false,
      record: { name: "Brain", createdAt: "2026-05-28T00:00:00.000Z" },
    });

    expect(result.uri).toBe("at://repo/card/self");
    expect(calls[1]?.url).toBe(
      "https://pds.example.com/xrpc/com.atproto.repo.putRecord",
    );
    expect(calls[1]?.init?.headers).toEqual({
      Authorization: "Bearer access-token",
      "Content-Type": "application/json",
    });
    expect(calls[1]?.init?.body).toBe(
      JSON.stringify({
        repo: "did:plc:repo",
        collection: "ai.rizom.brain.card",
        record: { name: "Brain", createdAt: "2026-05-28T00:00:00.000Z" },
        rkey: "self",
        validate: false,
      }),
    );
  });

  it("gets records without creating an authenticated session", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchMock: FetchLike = (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      return Promise.resolve(
        jsonResponse({
          uri: "at://did:plc:repo/ai.rizom.brain.card/self",
          cid: "cid",
          value: { name: "Brain", createdAt: "2026-05-28T00:00:00.000Z" },
        }),
      );
    };

    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com",
      identifier: "",
      appPassword: "",
      fetch: fetchMock,
    });

    const result = await client.getRecord({
      repo: "did:plc:repo",
      collection: "ai.rizom.brain.card",
      rkey: "self",
    });

    expect(result.uri).toBe("at://did:plc:repo/ai.rizom.brain.card/self");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      "https://pds.example.com/xrpc/com.atproto.repo.getRecord?repo=did%3Aplc%3Arepo&collection=ai.rizom.brain.card&rkey=self",
    );
    expect(calls[0]?.init?.method).toBe("GET");
  });

  it("fails a refused request with the PDS's status and error code", async () => {
    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: (): Promise<Response> =>
        Promise.resolve(
          jsonResponse(
            { error: "RecordNotFound", message: "Could not locate record" },
            400,
          ),
        ),
    });

    const failure = await client
      .getRecord({ repo: "did:plc:repo", collection: "x.y.z", rkey: "gone" })
      .then(
        () => undefined,
        (error: unknown) => error,
      );

    expect(failure).toBeInstanceOf(AtprotoRequestError);
    expect(failure).toMatchObject({
      message: "Could not locate record",
      status: 400,
      code: "RecordNotFound",
    });
  });

  it("lists one page of a collection without a session", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchMock: FetchLike = (input, init) => {
      calls.push({ url: String(input), init });
      return Promise.resolve(
        jsonResponse({
          cursor: "next-page",
          records: [
            {
              uri: "at://did:plc:repo/ai.rizom.brain.post/first",
              cid: "cid-first",
              value: { title: "First" },
            },
          ],
        }),
      );
    };
    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: fetchMock,
    });

    const page = await client.listRecords({
      repo: "did:plc:repo",
      collection: "ai.rizom.brain.post",
      limit: 25,
      cursor: "previous-page",
    });

    expect(page).toEqual({
      cursor: "next-page",
      records: [
        {
          uri: "at://did:plc:repo/ai.rizom.brain.post/first",
          cid: "cid-first",
          value: { title: "First" },
        },
      ],
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      "https://pds.example.com/xrpc/com.atproto.repo.listRecords?repo=did%3Aplc%3Arepo&collection=ai.rizom.brain.post&limit=25&cursor=previous-page",
    );
    expect(calls[0]?.init?.method).toBe("GET");
  });

  it("lists a collection's last page without a cursor", async () => {
    const urls: string[] = [];
    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: (input): Promise<Response> => {
        urls.push(String(input));
        return Promise.resolve(jsonResponse({ records: [] }));
      },
    });

    const page = await client.listRecords({
      repo: "did:plc:repo",
      collection: "ai.rizom.brain.post",
    });

    expect(page).toEqual({ records: [] });
    expect(urls).toEqual([
      "https://pds.example.com/xrpc/com.atproto.repo.listRecords?repo=did%3Aplc%3Arepo&collection=ai.rizom.brain.post",
    ]);
  });

  it("deletes records with an authenticated session", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchMock: FetchLike = (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith("com.atproto.server.createSession")) {
        return Promise.resolve(
          jsonResponse({
            did: "did:plc:repo",
            handle: "brain.example.com",
            accessJwt: "access-token",
            refreshJwt: "refresh-token",
          }),
        );
      }
      return Promise.resolve(new Response(null, { status: 200 }));
    };

    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: fetchMock,
    });

    await client.deleteRecord({
      repo: "did:plc:repo",
      collection: "ai.rizom.brain.post",
      rkey: "post-123",
    });

    expect(calls[1]?.url).toBe(
      "https://pds.example.com/xrpc/com.atproto.repo.deleteRecord",
    );
    expect(calls[1]?.init?.headers).toEqual({
      Authorization: "Bearer access-token",
      "Content-Type": "application/json",
    });
    expect(calls[1]?.init?.body).toBe(
      JSON.stringify({
        repo: "did:plc:repo",
        collection: "ai.rizom.brain.post",
        rkey: "post-123",
      }),
    );
  });

  it("uploads blobs with an authenticated session", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchMock: FetchLike = (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith("com.atproto.server.createSession")) {
        return Promise.resolve(
          jsonResponse({
            did: "did:plc:repo",
            handle: "brain.example.com",
            accessJwt: "access-token",
            refreshJwt: "refresh-token",
          }),
        );
      }
      return Promise.resolve(
        jsonResponse({
          blob: {
            ref: { $link: "blob-cid" },
            mimeType: "text/plain",
            size: 5,
          },
        }),
      );
    };

    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: fetchMock,
    });

    const result = await client.uploadBlob({
      data: Buffer.from("hello"),
      mimeType: "text/plain",
    });

    expect(result.blob).toEqual({
      ref: { $link: "blob-cid" },
      mimeType: "text/plain",
      size: 5,
    });
    expect(calls[1]?.url).toBe(
      "https://pds.example.com/xrpc/com.atproto.repo.uploadBlob",
    );
    expect(calls[1]?.init?.headers).toEqual({
      Authorization: "Bearer access-token",
      "Content-Type": "text/plain",
    });
    expect(calls[1]?.init?.body).toBeInstanceOf(Blob);
  });

  it("surfaces AT Protocol error messages", async () => {
    const fetchMock: FetchLike = () =>
      Promise.resolve(jsonResponse({ message: "Invalid identifier" }, 400));

    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: fetchMock,
    });

    try {
      await client.createSession();
      throw new Error("Expected createSession to fail");
    } catch (error) {
      expect(caughtError(error).message).toBe("Invalid identifier");
    }
  });

  it("surfaces the HTTP status when an error body is not JSON", async () => {
    const fetchMock: FetchLike = () =>
      Promise.resolve(
        new Response("<html>Bad Gateway</html>", {
          status: 502,
          headers: { "Content-Type": "text/html" },
        }),
      );

    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: fetchMock,
    });

    await expect(client.createSession()).rejects.toThrow(
      "AT Protocol request failed with 502",
    );
  });

  it("surfaces the HTTP status when an error body is empty", async () => {
    const fetchMock: FetchLike = () =>
      Promise.resolve(new Response(null, { status: 503 }));

    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: fetchMock,
    });

    await expect(client.createSession()).rejects.toThrow(
      "AT Protocol request failed with 503",
    );
  });
  it("knows the account's own PDS from the DID document its session returns", async () => {
    const answer =
      (didDoc?: unknown): FetchLike =>
      () =>
        Promise.resolve(
          jsonResponse({
            did: "did:plc:repo",
            handle: "brain.example.com",
            accessJwt: "access-token",
            refreshJwt: "refresh-token",
            ...(didDoc !== undefined && { didDoc }),
          }),
        );
    const config = {
      pdsEndpoint: "https://entryway.example.com",
      identifier: "brain.example.com",
      appPassword: "secret",
    };

    const hosted = await new AtprotoPdsClient({
      ...config,
      fetch: answer({
        id: "did:plc:repo",
        service: [
          {
            id: "#atproto_pds",
            type: "AtprotoPersonalDataServer",
            serviceEndpoint: "https://morel.us-east.host.example.net",
          },
        ],
      }),
    }).createSession();
    expect(hosted.accountPdsEndpoint).toBe(
      "https://morel.us-east.host.example.net",
    );

    const own = await new AtprotoPdsClient({
      ...config,
      fetch: answer(),
    }).createSession();
    expect(own.accountPdsEndpoint).toBe("https://entryway.example.com");
  });

  it("asks for a service token for another service, as the session's account", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchMock: FetchLike = (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      return Promise.resolve(
        url.endsWith("createSession")
          ? jsonResponse({
              did: "did:plc:repo",
              handle: "brain.example.com",
              accessJwt: "access-token",
              refreshJwt: "refresh-token",
            })
          : jsonResponse({ token: "service-token" }),
      );
    };
    const client = new AtprotoPdsClient({
      pdsEndpoint: "https://pds.example.com",
      identifier: "brain.example.com",
      appPassword: "secret",
      fetch: fetchMock,
    });

    const token = await client.getServiceAuth({
      aud: "did:web:pds.example.com",
      lxm: "com.atproto.repo.uploadBlob",
      exp: 1_800_000_000,
    });

    expect(token).toBe("service-token");
    expect(calls[1]?.url).toBe(
      "https://pds.example.com/xrpc/com.atproto.server.getServiceAuth?aud=did%3Aweb%3Apds.example.com&lxm=com.atproto.repo.uploadBlob&exp=1800000000",
    );
    expect(calls[1]?.init?.headers).toEqual({
      Authorization: "Bearer access-token",
    });
  });
});
