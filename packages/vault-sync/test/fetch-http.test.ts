import { afterAll, describe, expect, it } from "bun:test";
import { DriveOfflineError, DriveClient } from "../src";
import { abortableFetch, fetchHttp } from "../src/folder";

/** A server that answers with what it was sent. */
const server = Bun.serve({
  port: 0,
  fetch: async (request) =>
    new Response(await request.arrayBuffer(), {
      status: 207,
      headers: {
        "X-Method": request.method,
        "X-Sync": request.headers.get("x-brain-sync") ?? "",
      },
    }),
});
afterAll(() => server.stop(true));

describe("a request with the runtime's fetch", () => {
  it("sends the method, headers and body, and reads the answer back", async () => {
    const response = await fetchHttp({
      url: `http://localhost:${server.port}/dav/tea.md`,
      method: "PUT",
      headers: { "X-Brain-Sync": "1" },
      body: new TextEncoder().encode("# Tea\n"),
    });

    expect(response.status).toBe(207);
    expect(response.headers["x-method"]).toBe("PUT");
    expect(response.headers["x-sync"]).toBe("1");
    expect(new TextDecoder().decode(response.body)).toBe("# Tea\n");
  });

  it("throws when the brain cannot be reached, so the drive says it is offline", async () => {
    const drive = new DriveClient(
      { address: "http://localhost:9", username: "u", password: "p" },
      fetchHttp,
    );

    const failure = await drive.list("").then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(DriveOfflineError);
  });
});

describe("a request stopped from outside", () => {
  it("ends at once, so a held ask does not keep the process waiting", async () => {
    const holding = Bun.serve({
      port: 0,
      fetch: () => new Promise<Response>(() => undefined),
    });
    const stop = new AbortController();
    const started = Date.now();
    const asked = abortableFetch(stop.signal)({
      url: `http://localhost:${holding.port}/dav/.brain/changes?wait=25`,
      method: "GET",
      headers: {},
    }).then(
      () => "answered",
      () => "stopped",
    );

    stop.abort();

    expect(await asked).toBe("stopped");
    expect(Date.now() - started).toBeLessThan(1_000);
    await holding.stop(true);
  });
});
