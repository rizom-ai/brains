// Rasterizes the set to PNG beside each SVG, for importing into a brain
// (directory sync refuses SVG images): `bun prototypes/paperstage/cutouts/rizom/rasterize.js`.
// Needs a Chromium for playwright-core; set CHROME to use another browser.
// SCALE (default 4) sets the size against the drawing; OUT writes the PNGs
// elsewhere, PREFIX before their names, ONLY limits it to some drawings:
// for a brain, `SCALE=2 OUT=<brain-data>/image PREFIX=paperstage- ONLY=trunk,star`.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const dir = import.meta.dir;
const WIDTH = 1600;
const SCALE = Number(process.env.SCALE ?? 4);
const OUT = process.env.OUT ?? dir;
const PREFIX = process.env.PREFIX ?? "";
const ONLY = process.env.ONLY?.split(",");
const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : {},
);
const page = await browser.newPage();
for (const file of readdirSync(dir).filter(
  (f) =>
    f.endsWith(".svg") && (!ONLY || ONLY.includes(f.replace(/\.svg$/, ""))),
)) {
  const svg = readFileSync(join(dir, file), "utf8");
  const [, , , w, h] = /viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/.exec(
    svg,
  );
  const width = Math.min(WIDTH, Number(w) * SCALE);
  const height = Math.round((width * Number(h)) / Number(w));
  await page.setViewportSize({ width, height });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}img{display:block;width:${width}px;height:${height}px}</style><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}">`,
  );
  await page.waitForFunction(() => document.querySelector("img").complete);
  await page.screenshot({
    path: join(OUT, PREFIX + file.replace(/\.svg$/, ".png")),
    omitBackground: true,
  });
  console.log(file, `${width}×${height}`);
}
await browser.close();
