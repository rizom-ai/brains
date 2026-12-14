import { describe, expect, it } from "bun:test";
import { FAVICON_ICO_PATH, faviconIco } from "../../src/lib/favicon-ico";

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#14132b"/></svg>';

/** The ICO's one image: its directory entry and the PNG it holds. */
function readIco(base64: string): {
  count: number;
  width: number;
  height: number;
  png: Uint8Array;
} {
  const bytes = Buffer.from(base64, "base64");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  expect(view.getUint16(0, true)).toBe(0);
  expect(view.getUint16(2, true)).toBe(1);
  const size = view.getUint32(14, true);
  const offset = view.getUint32(18, true);
  return {
    count: view.getUint16(4, true),
    width: bytes[6] ?? -1,
    height: bytes[7] ?? -1,
    png: bytes.subarray(offset, offset + size),
  };
}

describe("faviconIco", () => {
  it("draws /favicon.ico from the site's SVG icon, for what asks for it unasked", async () => {
    const drawn = await faviconIco({ "/favicon.svg": SVG }, []);
    const ico = readIco(drawn[FAVICON_ICO_PATH] ?? "");
    expect(ico.count).toBe(1);
    expect([ico.width, ico.height]).toEqual([32, 32]);
    const { width, format } = await new Bun.Image(ico.png).metadata();
    expect(format).toBe("png");
    expect(width).toBe(32);
  });

  it("leaves a site's own favicon.ico alone, and draws none without an SVG it can draw", async () => {
    expect(
      await faviconIco({ "/favicon.svg": SVG, "/favicon.ico": "x" }, []),
    ).toEqual({});
    expect(await faviconIco({ "/favicon.svg": SVG }, ["favicon.ico"])).toEqual(
      {},
    );
    expect(await faviconIco({}, ["favicon.png"])).toEqual({});
    expect(await faviconIco({ "/favicon.svg": "<svg>own</svg>" }, [])).toEqual(
      {},
    );
  });
});
