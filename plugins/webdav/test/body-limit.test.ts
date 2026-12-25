import { describe, expect, it } from "bun:test";
import { readBody } from "../src/dav-request";
import { createDavRoutes } from "../src/dav-routes";
import { fakeBrain } from "./fake-brain";

const CHUNK = 1024;

/** A save sent in pieces, as macOS sends one, that names no length. */
function pieces(count: number): { request: Request; pulled: () => number } {
  let sent = 0;
  return {
    pulled: () => sent,
    request: new Request("http://brain/dav/note/a.md", {
      method: "PUT",
      body: new ReadableStream<Uint8Array>({
        pull(controller): void {
          if (sent === count) return controller.close();
          sent += 1;
          controller.enqueue(new Uint8Array(CHUNK).fill(97));
        },
      }),
    }),
  };
}

describe("the size of a save", () => {
  it("is read in pieces, and no further than the limit", async () => {
    const kept = await readBody(pieces(3).request, 4 * CHUNK);
    expect(kept).toEqual(new Uint8Array(3 * CHUNK).fill(97));

    const endless = pieces(1_000);
    expect(await readBody(endless.request, 4 * CHUNK)).toBeUndefined();
    expect(endless.pulled()).toBeLessThan(10);
  });

  it("is let through by the host well past what the drive accepts", () => {
    // The drive remembers a save it refused, so that the client's removal
    // after it does not take the file: it has to see that save.
    const brain = fakeBrain([]);
    const routes = createDavRoutes({
      basePath: "/dav",
      realm: "Test Brain",
      ...brain.options,
      resolveAppPassword: async () => undefined,
    });
    const allowances = routes.flatMap(({ method, maxBodyBytes }) =>
      maxBodyBytes ? [[method, maxBodyBytes]] : [],
    );
    expect(allowances).toEqual([["PUT", 128 * 1024 * 1024]]);
  });
});
