import { describe, expect, it } from "bun:test";
import { rejects } from "node:assert/strict";
import {
  HETZNER_API,
  hetznerRequest,
  waitForHetzner,
  type FetchJson,
} from "../src/deploy-scripts/hetzner-api";

interface Seen {
  url: string;
  init: RequestInit | undefined;
}

function replying(response: () => Response | Promise<Response>): {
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

describe("hetznerRequest", () => {
  it("authenticates, refuses redirects and bounds every request", async () => {
    const { seen, fetch } = replying(() => Response.json({ servers: [] }));
    expect(
      await hetznerRequest({ token: "t", fetch }, "servers?name=x", {
        failure: "Hetzner server lookup failed",
      }),
    ).toEqual({ servers: [] });
    await hetznerRequest({ token: "t", fetch }, "/firewalls", {
      method: "POST",
      body: { name: "x" },
      failure: "Hetzner firewall create failed",
    });
    const [lookup, create] = seen;
    expect(lookup?.url).toBe(`${HETZNER_API}/servers?name=x`);
    expect(lookup?.init?.method).toBe("GET");
    expect(lookup?.init?.headers).toEqual({ Authorization: "Bearer t" });
    expect(create?.url).toBe(`${HETZNER_API}/firewalls`);
    expect(create?.init?.headers).toEqual({
      Authorization: "Bearer t",
      "Content-Type": "application/json",
    });
    expect(create?.init?.body).toBe('{"name":"x"}');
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
    const error = await hetznerRequest({ token: "t", fetch: hung }, "servers", {
      failure: "Hetzner server lookup failed",
      timeoutMs: 20,
    }).catch((thrown: unknown) => thrown);
    expect(String(error)).toContain(
      "Hetzner server lookup failed: no response",
    );
  });

  it("names the failed status and the caller's advice, never the body", async () => {
    for (const status of [301, 403, 404, 429, 500]) {
      const { fetch } = replying(() => new Response("secret-body", { status }));
      const error = await hetznerRequest({ token: "t", fetch }, "servers", {
        method: "POST",
        failure: "Hetzner server create failed",
        hint: "Check inventory before retrying.",
      }).catch((thrown: unknown) => thrown);
      expect(String(error)).toContain(
        `Hetzner server create failed (${status}). Check inventory before retrying.`,
      );
      expect(String(error)).not.toContain("secret-body");
    }
  });

  it("refuses malformed or empty payloads unless an empty one is expected", async () => {
    const broken = replying(() => new Response("<html>secret-body"));
    const error = await hetznerRequest(
      { token: "t", fetch: broken.fetch },
      "servers",
      { failure: "Hetzner server lookup failed" },
    ).catch((thrown: unknown) => thrown);
    expect(String(error)).toContain("invalid JSON response");
    expect(String(error)).not.toContain("secret-body");

    const empty = replying(() => new Response(null, { status: 204 }));
    await rejects(
      hetznerRequest({ token: "t", fetch: empty.fetch }, "servers/1", {
        method: "DELETE",
        failure: "Hetzner server delete failed",
      }),
      /empty response/,
    );
    expect(
      await hetznerRequest({ token: "t", fetch: empty.fetch }, "servers/1", {
        method: "DELETE",
        failure: "Hetzner server delete failed",
        allowEmpty: true,
      }),
    ).toBeUndefined();
  });

  it("reads only Hetzner's not_found answer as absent, and only when asked", async () => {
    const gone = replying(() =>
      Response.json({ error: { code: "not_found" } }, { status: 404 }),
    );
    expect(
      await hetznerRequest({ token: "t", fetch: gone.fetch }, "servers/7", {
        failure: "Hetzner server lookup failed",
        allowNotFound: true,
      }),
    ).toBeUndefined();
    await rejects(
      hetznerRequest({ token: "t", fetch: gone.fetch }, "servers/7", {
        failure: "Hetzner server lookup failed",
      }),
      /\(404\)/,
    );
    for (const body of [
      Response.json({ error: { code: "forbidden" } }, { status: 404 }),
      new Response("", { status: 404 }),
    ]) {
      const other = replying(() => body);
      await rejects(
        hetznerRequest({ token: "t", fetch: other.fetch }, "servers/7", {
          failure: "Hetzner server lookup failed",
          allowNotFound: true,
        }),
        /\(404\)/,
      );
    }
  });

  it("only sends the token to the Hetzner API", async () => {
    const { seen, fetch } = replying(() => Response.json({}));
    for (const path of ["https://evil.example/v1", "//evil.example/v1"])
      await rejects(
        hetznerRequest({ token: "t", fetch }, path, { failure: "x failed" }),
        /API path, not a URL/,
      );
    expect(seen).toHaveLength(0);
  });
});

describe("waitForHetzner", () => {
  const failure = (promise: Promise<unknown>): Promise<string> =>
    promise.then(
      () => "resolved",
      (error: unknown) => String(error),
    );

  it("refreshes the state at its interval until it is ready", async () => {
    const states = ["starting", "running"];
    const waited: string[] = [];
    const started = Date.now();
    expect(
      await waitForHetzner("initializing", {
        next: async () => states.shift() ?? "exhausted",
        ready: (state) => state === "running",
        until: Date.now() + 5_000,
        expired: () => "expired",
        intervalMs: 20,
        onWait: (state) => waited.push(state),
      }),
    ).toBe("running");
    expect(waited).toEqual(["initializing", "starting"]);
    expect(Date.now() - started).toBeGreaterThanOrEqual(35);
  });

  it("returns a ready state without refreshing it", async () => {
    const refreshed: string[] = [];
    expect(
      await waitForHetzner("running", {
        next: async () => {
          refreshed.push("next");
          return "running";
        },
        ready: () => true,
        until: Date.now() + 5_000,
        expired: () => "expired",
        intervalMs: 20,
      }),
    ).toBe("running");
    expect(refreshed).toEqual([]);
  });

  it("stops at its deadline, naming the last state, even if that state is ready", async () => {
    expect(
      await failure(
        waitForHetzner("starting", {
          next: async () => "starting",
          ready: () => false,
          until: Date.now() + 50,
          expired: (state) => `not ready (status: ${state})`,
          intervalMs: 20,
        }),
      ),
    ).toBe("Error: not ready (status: starting)");
    expect(
      await failure(
        waitForHetzner("running", {
          next: async () => "running",
          ready: () => true,
          until: Date.now() - 1,
          expired: () => "window expired",
          intervalMs: 20,
        }),
      ),
    ).toBe("Error: window expired");
  });

  it("gives up at once when the state can never become ready", async () => {
    const refreshed: string[] = [];
    expect(
      await failure(
        waitForHetzner("error", {
          next: async () => {
            refreshed.push("next");
            return "error";
          },
          ready: (state) => {
            if (state === "error") throw new Error("entered error state");
            return false;
          },
          until: Date.now() + 5_000,
          expired: () => "expired",
          intervalMs: 20,
        }),
      ),
    ).toBe("Error: entered error state");
    expect(refreshed).toEqual([]);
  });
});
