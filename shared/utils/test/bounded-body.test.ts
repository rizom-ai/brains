import { describe, expect, it } from "bun:test";
import { readBoundedJson } from "../src/safe-public-fetch";

describe("readBoundedJson", () => {
  it("reads an answer within the limit", async () => {
    expect(await readBoundedJson(Response.json({ a: 1 }), 100)).toEqual({
      a: 1,
    });
  });

  it("has nothing for one that is no JSON, names a longer length or runs over", async () => {
    const long = JSON.stringify("x".repeat(100));
    const inPieces = new Response(
      new ReadableStream<Uint8Array>({
        start(controller): void {
          controller.enqueue(new TextEncoder().encode(long));
          controller.close();
        },
      }),
    );
    expect(await readBoundedJson(new Response("<html>"), 100)).toBeUndefined();
    expect(
      await readBoundedJson(
        new Response(long, { headers: { "content-length": "102" } }),
        100,
      ),
    ).toBeUndefined();
    expect(await readBoundedJson(inPieces, 100)).toBeUndefined();
  });
});
