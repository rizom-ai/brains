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

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#14132b"/><circle cx="32" cy="32" r="12" fill="#fff3cf"/></svg>';

const site = { title: "Paperstage", description: "Presentations in layers" };

describe("installableSite", () => {
  it("writes a manifest from the site's title and description, with its SVG icon and PNGs drawn from it", async () => {
    const result = await installableSite({
      installable: installableSchema.parse({}),
      site,
      staticAssets: { "/favicon.svg": SVG },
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
        { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
    });
  });

  it("lists the site's primary navigation as the app's shortcuts", async () => {
    const result = await installableSite({
      installable: installableSchema.parse({}),
      site,
      staticAssets: {},
      publicAssets: {},
      navigation: [
        { label: "Paperstages", href: "/paperstages" },
        { label: "Ask", href: "/ask" },
      ],
    });
    expect(
      JSON.parse(result.staticAssets[INSTALLABLE_MANIFEST_PATH] ?? "")
        .shortcuts,
    ).toEqual([
      { name: "Paperstages", url: "/paperstages" },
      { name: "Ask", url: "/ask" },
    ]);
  });

  it("draws an iPhone's home-screen icon from the SVG, and links it", async () => {
    const { generatedAssets, headScripts } = await installableSite({
      installable: installableSchema.parse({ backgroundColor: "#f4efe6" }),
      site,
      staticAssets: { "/favicon.svg": SVG },
      publicAssets: {},
    });
    const sizes = Object.fromEntries(
      await Promise.all(
        Object.entries(generatedAssets).map(async ([path, base64]) => {
          const { width, height, format } = await new Bun.Image(
            Buffer.from(base64, "base64"),
          ).metadata();
          return [path, `${format} ${width}x${height}`];
        }),
      ),
    );
    expect(sizes).toEqual({
      "/apple-touch-icon.png": "png 180x180",
      "/icon-192.png": "png 192x192",
      "/icon-512.png": "png 512x512",
    });
    expect(headScripts.join("\n")).toContain(
      '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    );
  });

  it("draws nothing for a site with no SVG icon, and leaves its own touch icon alone", async () => {
    const bare = await installableSite({
      installable: installableSchema.parse({}),
      site,
      staticAssets: {},
      publicAssets: {},
    });
    expect(bare.generatedAssets).toEqual({});
    expect(bare.headScripts.join("\n")).not.toContain("apple-touch-icon");

    const own = await installableSite({
      installable: installableSchema.parse({}),
      site,
      staticAssets: { "/favicon.svg": SVG },
      publicAssets: { "apple-touch-icon.png": "b3du" },
    });
    expect(Object.keys(own.generatedAssets)).toEqual([
      "/icon-192.png",
      "/icon-512.png",
    ]);
    expect(own.headScripts.join("\n")).toContain(
      '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    );
  });

  it("states a PNG icon's own size, and the colors and short name it is given", async () => {
    const result = await installableSite({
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

  it("links the manifest and registers the worker on every page", async () => {
    const { headScripts, staticAssets } = await installableSite({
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

  it("escapes the title where it lands in HTML and JSON", async () => {
    const { staticAssets } = await installableSite({
      installable: installableSchema.parse({}),
      site: { title: 'A "quoted" <site>', description: "" },
      staticAssets: {},
      publicAssets: {},
    });
    const manifest = JSON.parse(staticAssets[INSTALLABLE_MANIFEST_PATH] ?? "");
    expect(manifest.name).toBe('A "quoted" <site>');
    expect(manifest.description).toBeUndefined();
  });

  it("leaves a manifest or worker the site brings itself alone", async () => {
    const { staticAssets } = await installableSite({
      installable: installableSchema.parse({}),
      site,
      staticAssets: { [INSTALLABLE_MANIFEST_PATH]: "{}" },
      publicAssets: {},
    });
    expect(staticAssets[INSTALLABLE_MANIFEST_PATH]).toBeUndefined();
    expect(staticAssets[INSTALLABLE_WORKER_PATH]).toBeDefined();
  });

  it("refuses a color that is not a hex color", async () => {
    expect(installableSchema.safeParse({ themeColor: "red; x" }).success).toBe(
      false,
    );
  });
});
