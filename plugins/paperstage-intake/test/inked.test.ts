import { describe, expect, it } from "bun:test";
import { PNG } from "pngjs";
import { InkedPictures, type InkedRuntime } from "../src/inked";

const ORIGIN = "https://paperstage.test";

/** A 4×2 picture: red on the left, clear on the right. */
async function picture(): Promise<Uint8Array> {
  const png = new PNG({ width: 4, height: 2 });
  Array.from({ length: 8 }, (_, pixel) => pixel).forEach((pixel) => {
    const left = pixel % 4 < 2;
    png.data.set(left ? [220, 30, 30, 255] : [0, 0, 0, 0], pixel * 4);
  });
  return new Uint8Array(PNG.sync.write(png));
}

function setup(): { inked: InkedPictures; reads: string[] } {
  const reads: string[] = [];
  const runtime: InkedRuntime = {
    pictureBytes: async (id): Promise<Uint8Array | null> => {
      reads.push(id);
      return id === "drawn-a1b2c3d4e5f6" || id === "org-tree"
        ? picture()
        : null;
    },
  };
  return { inked: new InkedPictures(runtime), reads };
}

const get = (inked: InkedPictures, path: string): Promise<Response> =>
  inked.serve(new Request(`${ORIGIN}/paperstage/inked/${path}`));

describe("pictures in one ink", () => {
  it("serves a picture recolored in a one-ink stage's ink, as a WebP", async () => {
    const { inked } = setup();
    const response = await get(inked, "noir/drawn-a1b2c3d4e5f6.webp");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("Cache-Control")).toContain("public");
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(new TextDecoder().decode(bytes.subarray(8, 12))).toBe("WEBP");
    const png = PNG.sync.read(
      Buffer.from(await new Bun.Image(bytes).png().bytes()),
    );
    const [r, g, b, a] = png.data.subarray(0, 4);
    expect(r).toBe(g ?? -1);
    expect(g).toBe(b ?? -1);
    expect(a).toBe(255);
  });

  it("makes each picture once per stage, then serves it again from memory", async () => {
    const { inked, reads } = setup();
    await get(inked, "cyanotype/org-tree.webp");
    await get(inked, "cyanotype/org-tree.webp");
    expect(reads).toEqual(["org-tree"]);
    await get(inked, "noir/org-tree.webp");
    expect(reads).toEqual(["org-tree", "org-tree"]);
  });

  it("serves nothing for a stage of many inks, a missing picture or a strange path", async () => {
    const { inked } = setup();
    for (const path of [
      "paper/org-tree.webp",
      "noir/nowhere.webp",
      "noir/org-tree.png",
      "noir/../org-tree.webp",
      "noir/Org_Tree.webp",
    ])
      expect((await get(inked, path)).status).toBe(404);
  });
});
