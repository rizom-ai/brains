import { describe, expect, it } from "bun:test";
import { PNG } from "pngjs";
import { paperstagePieceMetadataSchema } from "@brains/paperstage-format";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { isDeclaredEntityType } from "@brains/plugins/test";
import { paperstagePiecePackage } from "../src";

/** A drawn piece as its file holds it: WebP bytes, as a data URL. */
async function drawnWebp(width: number, height: number): Promise<string> {
  const png = new PNG({ width, height });
  png.data = Buffer.alloc(width * height * 4, 200);
  const webp = await new Bun.Image(PNG.sync.write(png)).webp().bytes();
  return `data:image/webp;base64,${Buffer.from(webp).toString("base64")}`;
}

function pieceAdapter(): {
  fromMarkdown(markdown: string): { metadata?: unknown };
} {
  const plugin = instantiatePluginPackageDefinition(
    paperstagePiecePackage,
    {},
    { name: "@brains/paperstage", version: "0.0.0-test" },
    { pluginId: "paperstage-piece" },
  ).find(isDeclaredEntityType);
  if (!plugin) throw new Error("No piece entity");
  return plugin.adapter;
}

describe("a drawn piece read back from its file", () => {
  it("takes its format and size from the bytes, so a brain without the row still imports it", async () => {
    const read = pieceAdapter().fromMarkdown(await drawnWebp(12, 7));

    const metadata = paperstagePieceMetadataSchema.parse(read.metadata);
    expect(metadata).toEqual({
      mediaType: "image/webp",
      format: "webp",
      width: 12,
      height: 7,
    });
  });

  it("reads a traced flat drawing back as an SVG, its size from its viewBox", () => {
    const svg =
      '<svg viewBox="0 0 610 899" xmlns="http://www.w3.org/2000/svg"><path fill="var(--ps-flat-ink, #18132A)" d="M0 0h1v1H0Z"/></svg>';
    const read = pieceAdapter().fromMarkdown(
      `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    );

    expect(paperstagePieceMetadataSchema.parse(read.metadata)).toEqual({
      mediaType: "image/svg+xml",
      format: "svg",
      width: 610,
      height: 899,
    });
  });
});
