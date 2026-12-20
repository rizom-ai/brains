import { describe, expect, it } from "bun:test";
import {
  CLOUDFLARE_API,
  cloudflareRequest,
} from "../src/deploy-scripts/cloudflare-api";
import type { FetchJson } from "../src/deploy-scripts/hetzner-api";

interface Seen {
  url: string;
  init: RequestInit | undefined;
}

function replying(response: () => Response): {
  seen: Seen[];
  fetch: FetchJson;
} {
  const seen: Seen[] = [];
  return {
    seen,
    fetch: async (url, init): Promise<Response> => {
      seen.push({ url, init });
      return response();
    },
  };
}

const failure = (promise: Promise<unknown>): Promise<string> =>
  promise.then(
    () => "resolved",
    (error: unknown) => String(error),
  );

describe("cloudflareRequest", () => {
  it("returns the result of a successful envelope, bounded and without redirects", async () => {
    const { seen, fetch } = replying(() =>
      Response.json({ success: true, result: [{ id: "r1" }] }),
    );
    expect(
      await cloudflareRequest(
        { token: "t", fetch },
        "zones/z/dns_records?type=A&name=x",
        { failure: "Cloudflare DNS lookup failed" },
      ),
    ).toEqual([{ id: "r1" }]);
    await cloudflareRequest({ token: "t", fetch }, "/zones/z/dns_records", {
      method: "POST",
      body: { type: "A" },
      failure: "Cloudflare DNS upsert failed",
    });
    await cloudflareRequest({ fetch }, "ips", {
      failure: "Could not read Cloudflare's address ranges",
    });
    const [lookup, upsert, ranges] = seen;
    expect(lookup?.url).toBe(
      `${CLOUDFLARE_API}/zones/z/dns_records?type=A&name=x`,
    );
    expect(lookup?.init?.method).toBe("GET");
    expect(lookup?.init?.headers).toEqual({ Authorization: "Bearer t" });
    expect(upsert?.url).toBe(`${CLOUDFLARE_API}/zones/z/dns_records`);
    expect(upsert?.init?.headers).toEqual({
      Authorization: "Bearer t",
      "Content-Type": "application/json",
    });
    expect(upsert?.init?.body).toBe('{"type":"A"}');
    expect(Object.keys(ranges?.init ?? {}).sort()).toEqual([
      "method",
      "redirect",
      "signal",
    ]);
    for (const { init } of seen) {
      expect(init?.redirect).toBe("error");
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it("gives up on a hung request at its timeout", async () => {
    const hung: FetchJson = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason),
        );
      });
    expect(
      await failure(
        cloudflareRequest({ token: "t", fetch: hung }, "zones", {
          failure: "Cloudflare zone lookup failed",
          timeoutMs: 20,
        }),
      ),
    ).toContain("Cloudflare zone lookup failed: no response");
  });

  it("reports Cloudflare's messages for a refused request, never the body", async () => {
    for (const response of [
      Response.json(
        {
          success: false,
          errors: [{ code: 9109, message: "Invalid access token" }],
          messages: [{ message: "" }],
          secret: "secret-body",
        },
        { status: 403 },
      ),
      Response.json(
        {
          success: false,
          errors: [{ message: "Invalid access token" }],
          secret: "secret-body",
        },
        { status: 200 },
      ),
    ]) {
      const { fetch } = replying(() => response);
      const error = await failure(
        cloudflareRequest({ token: "t", fetch }, "zones/z/settings/ssl", {
          method: "PATCH",
          failure: "Cloudflare zone SSL update failed",
        }),
      );
      expect(error).toContain(
        `Cloudflare zone SSL update failed (${response.status}): Invalid access token`,
      );
      expect(error).not.toContain("secret-body");
    }
    const quiet = replying(() => Response.json({}, { status: 500 }));
    expect(
      await failure(
        cloudflareRequest({ token: "t", fetch: quiet.fetch }, "zones", {
          failure: "Cloudflare zone lookup failed",
        }),
      ),
    ).toEndWith("Cloudflare zone lookup failed (500)");
  });

  it("refuses empty or malformed payloads without echoing them", async () => {
    for (const body of ["", "<html>secret-body", "[1,2]"]) {
      const { fetch } = replying(() => new Response(body, { status: 200 }));
      const error = await failure(
        cloudflareRequest({ token: "t", fetch }, "zones", {
          failure: "Cloudflare zone lookup failed",
        }),
      );
      expect(error).toMatch(
        /Cloudflare zone lookup failed \(200\): (empty|invalid JSON) response/,
      );
      expect(error).not.toContain("secret-body");
    }
  });

  it("only sends the token to the Cloudflare API", async () => {
    const { seen, fetch } = replying(() => Response.json({ success: true }));
    for (const path of ["https://evil.example/client/v4", "//evil.example"])
      expect(
        await failure(
          cloudflareRequest({ token: "t", fetch }, path, {
            failure: "x failed",
          }),
        ),
      ).toContain("API path, not a URL");
    expect(seen).toHaveLength(0);
  });
});
