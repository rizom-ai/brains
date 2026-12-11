import { initWasm, Resvg } from "@resvg/resvg-wasm";

/**
 * PNG icons drawn from a site's SVG icon, for what reads no SVG: an iPhone's
 * home screen (`apple-touch-icon`) and the sizes an installed app's manifest
 * names. Drawn with resvg (WebAssembly), started once per process.
 */

let started: Promise<void> | undefined;

function start(): Promise<void> {
  started ??= (async (): Promise<void> => {
    const wasm = await Bun.file(
      Bun.resolveSync("@resvg/resvg-wasm/index_bg.wasm", import.meta.dir),
    ).arrayBuffer();
    await initWasm(wasm);
  })();
  return started;
}

/** `svg` drawn `size` pixels square, on `background` when given; base64 PNG. */
export async function drawIconPng(
  svg: string,
  size: number,
  background?: string,
): Promise<string> {
  await start();
  const drawn = new Resvg(svg, {
    fitTo: { mode: "width", value: size },
    ...(background && { background }),
  }).render();
  return Buffer.from(drawn.asPng()).toString("base64");
}
