import { drawIconPng } from "@brains/installable";

/** Where a browser looks for a page's icon when the page links none. */
export const FAVICON_ICO_PATH = "/favicon.ico";

const SIZE = 32;

const rooted = (path: string): string =>
  path.startsWith("/") ? path : `/${path}`;

/** One PNG in an ICO file, as every current browser reads it. */
function icoOf(png: Buffer, size: number): Buffer {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // an icon
  header.writeUInt16LE(1, 4); // one image
  header.writeUInt8(size, 6);
  header.writeUInt8(size, 7);
  header.writeUInt8(0, 8); // no palette
  header.writeUInt8(0, 9);
  header.writeUInt16LE(1, 10); // planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(header.length, 18);
  return Buffer.concat([header, png]);
}

/**
 * `/favicon.ico` drawn from the site's SVG icon, base64 by path: a page that
 * links no icon (a plugin's own page) and a browser that asks unasked get
 * the site's icon instead of a 404. A site's own file is left alone.
 */
export async function faviconIco(
  staticAssets: Record<string, string>,
  publicAssetPaths: Iterable<string>,
): Promise<Record<string, string>> {
  const taken = new Set(
    [...Object.keys(staticAssets), ...publicAssetPaths].map(rooted),
  );
  const svg = staticAssets["/favicon.svg"] ?? staticAssets["favicon.svg"];
  if (taken.has(FAVICON_ICO_PATH) || svg === undefined) return {};
  // An icon resvg cannot draw leaves the build without one, as before.
  const drawn = await drawIconPng(svg, SIZE).catch(() => undefined);
  if (drawn === undefined) return {};
  const png = Buffer.from(drawn, "base64");
  return { [FAVICON_ICO_PATH]: icoOf(png, SIZE).toString("base64") };
}
