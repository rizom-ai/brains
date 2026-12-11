import { describe, expect, it } from "bun:test";
import {
  INSTALLABLE_MANIFEST_PATH,
  INSTALLABLE_WORKER_PATH,
  installableSchema,
  installableSite,
} from "../../src/lib/installable-site";

/** A PNG's first bytes: the signature and an IHDR saying 512 by 256. */
const pngHeader = (width: number, height: number): string => {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return Buffer.from(bytes).toString("base64");
};

const site = { title: "Paperstage", description: "Presentations in layers" };

describe("installableSite", () => {
  it("writes a manifest from the site's title and description, with its SVG icon", () => {
    const result = installableSite({
      installable: installableSchema.parse({}),
      site,
      staticAssets: { "/favicon.svg": "<svg/>" },
      publicAssets: {},
    });
    const manifest = JSON.parse(
      result.staticAssets[INSTALLABLE_MANIFEST_PATH] ?? "",
    );
    expect(manifest).toEqual({
      name: "Paperstage",
      short_name: "Paperstage",
      description: "Presentations in layers",
      start_url: "/",
      scope: "/",
      display: "standalone",
      icons: [
        {
          src: "/favicon.svg",
          sizes: "any",
          type: "image/svg+xml",
        },
      ],
    });
  });

  it("states a PNG icon's own size, and the colors and short name it is given", () => {
    const result = installableSite({
      installable: installableSchema.parse({
        shortName: "Stage",
        themeColor: "#1b1b1b",
        backgroundColor: "#f4efe6",
      }),
      site,
      staticAssets: {},
      publicAssets: { "favicon.png": pngHeader(512, 512) },
    });
    const manifest = JSON.parse(
      result.staticAssets[INSTALLABLE_MANIFEST_PATH] ?? "",
    );
    expect(manifest).toMatchObject({
      short_name: "Stage",
      theme_color: "#1b1b1b",
      background_color: "#f4efe6",
      icons: [{ src: "/favicon.png", sizes: "512x512", type: "image/png" }],
    });
    expect(result.headScripts.join("\n")).toContain(
      '<meta name="theme-color" content="#1b1b1b">',
    );
  });

  it("links the manifest and registers the worker on every page", () => {
    const { headScripts, staticAssets } = installableSite({
      installable: installableSchema.parse({}),
      site,
      staticAssets: {},
      publicAssets: {},
    });
    const head = headScripts.join("\n");
    expect(head).toContain(
      `<link rel="manifest" href="${INSTALLABLE_MANIFEST_PATH}">`,
    );
    expect(head).toContain(
      `navigator.serviceWorker.register("${INSTALLABLE_WORKER_PATH}")`,
    );
    expect(staticAssets[INSTALLABLE_WORKER_PATH]).toContain(
      'addEventListener("fetch"',
    );
  });

  it("escapes the title where it lands in HTML and JSON", () => {
    const { staticAssets } = installableSite({
      installable: installableSchema.parse({}),
      site: { title: 'A "quoted" <site>', description: "" },
      staticAssets: {},
      publicAssets: {},
    });
    const manifest = JSON.parse(staticAssets[INSTALLABLE_MANIFEST_PATH] ?? "");
    expect(manifest.name).toBe('A "quoted" <site>');
    expect(manifest.description).toBeUndefined();
  });

  it("leaves a manifest or worker the site brings itself alone", () => {
    const { staticAssets } = installableSite({
      installable: installableSchema.parse({}),
      site,
      staticAssets: { [INSTALLABLE_MANIFEST_PATH]: "{}" },
      publicAssets: {},
    });
    expect(staticAssets[INSTALLABLE_MANIFEST_PATH]).toBeUndefined();
    expect(staticAssets[INSTALLABLE_WORKER_PATH]).toBeDefined();
  });

  it("refuses a color that is not a hex color", () => {
    expect(installableSchema.safeParse({ themeColor: "red; x" }).success).toBe(
      false,
    );
  });
});
