import { describe, expect, it } from "bun:test";
import { readRequestText } from "../src/request-body";

/** A body that never ends, counting what was pulled from it. */
function endlessBody(chunkBytes: number): {
  stream: ReadableStream<Uint8Array>;
  pulled: () => number;
  canceled: () => boolean;
} {
  let pulled = 0;
  let canceled = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller): void {
      pulled += chunkBytes;
      controller.enqueue(new Uint8Array(chunkBytes));
    },
    cancel(): void {
      canceled = true;
    },
  });
  return { stream, pulled: () => pulled, canceled: () => canceled };
}

describe("reading an A2A request body", () => {
  it("reads a body within the limit as text", async () => {
    const request = new Request("http://brain/a2a", {
      method: "POST",
      body: JSON.stringify({ hello: "wörld" }),
    });

    expect(await readRequestText(request, 1_000)).toEqual({
      status: "read",
      text: '{"hello":"wörld"}',
    });
  });

  it("refuses a body that declares more than the limit, unread", async () => {
    const body = endlessBody(100);
    const request = new Request("http://brain/a2a", {
      method: "POST",
      headers: { "content-length": "5000" },
      body: body.stream,
    });

    expect(await readRequestText(request, 1_000)).toEqual({
      status: "too-large",
    });
    expect(body.pulled()).toBeLessThanOrEqual(100);
  });

  it("stops reading an undeclared body at the limit instead of holding it whole", async () => {
    const body = endlessBody(100);
    const request = new Request("http://brain/a2a", {
      method: "POST",
      body: body.stream,
    });

    expect(await readRequestText(request, 1_000)).toEqual({
      status: "too-large",
    });
    // One chunk past the limit at most, plus what the stream queued ahead.
    expect(body.pulled()).toBeLessThanOrEqual(1_300);
    expect(body.canceled()).toBe(true);
  });
});
