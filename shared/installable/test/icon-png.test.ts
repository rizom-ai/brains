import { expect, it } from "bun:test";
import { PNG } from "pngjs";
import { drawIconPng } from "../src";

it("draws a transparent SVG on an optional opaque touch-icon background", async () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><circle cx="4" cy="4" r="2" fill="black"/></svg>';
  const pixels = async (background?: string): Promise<number[]> => {
    const png = Buffer.from(await drawIconPng(svg, 180, background), "base64");
    const rgba = PNG.sync.read(png).data;
    return [...rgba.subarray(0, 4)];
  };
  expect(await Promise.all([pixels(), pixels("#f5f3eb")])).toEqual([
    [0, 0, 0, 0],
    [245, 243, 235, 255],
  ]);
});
