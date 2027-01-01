import { describe, expect, it } from "bun:test";
import { bufferView, byteStream, toDataUrl } from "../src/bytes";

describe("bufferView", () => {
  it("views the same memory rather than copying it", () => {
    const bytes = new Uint8Array([104, 105]);
    const view = bufferView(bytes);
    bytes[0] = 72;
    expect(Buffer.isBuffer(view)).toBe(true);
    expect(view.toString("utf8")).toBe("Hi");
  });

  it("keeps a subarray's offset and length", () => {
    const whole = new TextEncoder().encode("xx-hello-xx");
    expect(bufferView(whole.subarray(3, 8)).toString("utf8")).toBe("hello");
  });

  it("returns a Buffer as it is", () => {
    const buffer = Buffer.from("same");
    expect(bufferView(buffer)).toBe(buffer);
  });
});

describe("toDataUrl", () => {
  it("encodes only the viewed bytes as a base64 data URL", () => {
    const whole = new TextEncoder().encode("xx-hello-xx");
    expect(toDataUrl("text/plain", whole.subarray(3, 8))).toBe(
      "data:text/plain;base64,aGVsbG8=",
    );
  });
});

describe("byteStream", () => {
  it("passes each chunk through in order and closes at the end", async () => {
    const first = new Uint8Array([1, 2]);
    const second = new Uint8Array([3]);
    async function* chunks(): AsyncIterable<Uint8Array> {
      yield first;
      yield second;
    }

    const reader = byteStream(chunks()).getReader();
    expect((await reader.read()).value).toBe(first);
    expect((await reader.read()).value).toBe(second);
    expect((await reader.read()).done).toBe(true);
  });

  it("closes the iterator when the reader cancels early", async () => {
    let closed = false;
    async function* chunks(): AsyncIterable<Uint8Array> {
      try {
        yield new Uint8Array([1]);
        yield new Uint8Array([2]);
      } finally {
        closed = true;
      }
    }

    const reader = byteStream(chunks()).getReader();
    await reader.read();
    expect(closed).toBe(false);
    await reader.cancel();
    expect(closed).toBe(true);
  });
});
