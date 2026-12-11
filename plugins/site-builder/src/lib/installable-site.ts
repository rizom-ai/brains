import { z } from "@brains/utils/zod";
import { drawIconPng } from "./site-icon-png";

/**
 * An installable site: a web app manifest, so a browser offers to install
 * it, and a service worker that keeps the pages and files a reader opens, so
 * they read again without a connection. A site opts in through the
 * site-builder's `installable` setting.
 *
 * The worker keeps only what the brain marks as cacheable (a Cache-Control
 * without `no-store` or `private`), so signed-in surfaces are never kept. It
 * asks the network first, so a reader online always gets the current page;
 * a versioned file (`?v=`) and another site's font or stylesheet come from
 * the copy first. Its scope is the whole site; the paths differ from the
 * operator console's (docs/plans/operator-console-pwa.md).
 */

export const INSTALLABLE_MANIFEST_PATH = "/site.webmanifest";
export const INSTALLABLE_WORKER_PATH = "/site-sw.js";

const hexColor = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "a hex color such as #1b1b1b");

export const installableSchema: z.ZodObject<{
  shortName: z.ZodOptional<z.ZodString>;
  themeColor: z.ZodOptional<z.ZodString>;
  backgroundColor: z.ZodOptional<z.ZodString>;
}> = z.strictObject({
  shortName: z
    .string()
    .min(1)
    .max(30)
    .optional()
    .describe("The name under the icon once installed; the title if not set"),
  themeColor: hexColor
    .optional()
    .describe("The color of the installed window's title bar"),
  backgroundColor: hexColor
    .optional()
    .describe("The color shown while the installed site opens"),
});

export type Installable = z.output<typeof installableSchema>;

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
}

const rooted = (path: string): string =>
  path.startsWith("/") ? path : `/${path}`;

/** A PNG's width and height, read from its IHDR; undefined for anything else. */
function pngSize(base64: string): string | undefined {
  const bytes = Buffer.from(base64.slice(0, 44), "base64");
  if (bytes.length < 24 || bytes.toString("latin1", 12, 16) !== "IHDR")
    return undefined;
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

export const TOUCH_ICON_PATH = "/apple-touch-icon.png";

/** The PNGs drawn from a site's SVG icon: the iPhone's, then the manifest's. */
const DRAWN_ICONS = [
  { path: TOUCH_ICON_PATH, size: 180, opaque: true, listed: false },
  { path: "/icon-192.png", size: 192, opaque: false, listed: true },
  { path: "/icon-512.png", size: 512, opaque: false, listed: true },
] as const;

/** The site's icons, as a manifest names them. */
function manifestIcons(
  assets: Set<string>,
  publicAssets: Record<string, string>,
  drawn: Record<string, string>,
): ManifestIcon[] {
  const icons: ManifestIcon[] = [];
  if (assets.has("/favicon.svg"))
    icons.push({ src: "/favicon.svg", sizes: "any", type: "image/svg+xml" });
  for (const icon of DRAWN_ICONS)
    if (icon.listed && drawn[icon.path])
      icons.push({
        src: icon.path,
        sizes: `${icon.size}x${icon.size}`,
        type: "image/png",
      });
  if (assets.has("/favicon.png")) {
    const png =
      publicAssets["favicon.png"] ?? publicAssets["/favicon.png"] ?? undefined;
    icons.push({
      src: "/favicon.png",
      sizes: (png && pngSize(png)) ?? "any",
      type: "image/png",
    });
  }
  return icons;
}

const escapeAttribute = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * PNGs drawn from the site's SVG icon, for each drawn path the site does not
 * fill itself; base64 by path. The iPhone's is opaque, since iOS shows a
 * transparent corner black: the background color, else the theme color,
 * else white.
 */
async function drawnIcons(
  installable: Installable,
  svg: string | undefined,
  taken: Set<string>,
): Promise<Record<string, string>> {
  if (svg === undefined) return {};
  const background =
    installable.backgroundColor ?? installable.themeColor ?? "#ffffff";
  const drawn = await Promise.all(
    DRAWN_ICONS.filter((icon) => !taken.has(icon.path)).map(
      async (icon): Promise<[string, string]> => [
        icon.path,
        await drawIconPng(svg, icon.size, icon.opaque ? background : undefined),
      ],
    ),
  );
  return Object.fromEntries(drawn);
}

/**
 * What an installable site adds to a build: the manifest and the worker as
 * static files, PNG icons drawn from its SVG icon as generated files (a
 * site's own file under any of these paths is left alone), and the tags that
 * link the manifest and the iPhone's icon and register the worker on every
 * page.
 */
export async function installableSite(options: {
  installable: Installable;
  site: { title: string; description?: string | undefined };
  staticAssets: Record<string, string>;
  publicAssets: Record<string, string>;
  /** The site's primary navigation: the app's shortcuts, and its pages' ways out. */
  navigation?: readonly { label: string; href: string }[];
}): Promise<{
  staticAssets: Record<string, string>;
  generatedAssets: Record<string, string>;
  headScripts: string[];
}> {
  const { installable, site, staticAssets, publicAssets } = options;
  const taken = new Set(
    [...Object.keys(staticAssets), ...Object.keys(publicAssets)].map(rooted),
  );
  const svg = staticAssets["/favicon.svg"] ?? staticAssets["favicon.svg"];
  const generatedAssets = await drawnIcons(installable, svg, taken);
  const manifest = {
    name: site.title,
    short_name: installable.shortName ?? site.title,
    ...(site.description && { description: site.description }),
    start_url: "/",
    scope: "/",
    display: "standalone",
    ...(installable.themeColor && { theme_color: installable.themeColor }),
    ...(installable.backgroundColor && {
      background_color: installable.backgroundColor,
    }),
    icons: manifestIcons(taken, publicAssets, generatedAssets),
    ...(options.navigation?.length && {
      shortcuts: options.navigation.map(({ label, href }) => ({
        name: label,
        url: href,
      })),
    }),
  };
  const files: Record<string, string> = {};
  if (!taken.has(INSTALLABLE_MANIFEST_PATH))
    files[INSTALLABLE_MANIFEST_PATH] = `${JSON.stringify(manifest, null, 2)}\n`;
  if (!taken.has(INSTALLABLE_WORKER_PATH))
    files[INSTALLABLE_WORKER_PATH] = siteWorkerSource();
  const touchIcon =
    taken.has(TOUCH_ICON_PATH) ||
    generatedAssets[TOUCH_ICON_PATH] !== undefined;
  return {
    staticAssets: files,
    generatedAssets,
    headScripts: [
      `<link rel="manifest" href="${INSTALLABLE_MANIFEST_PATH}">`,
      ...(touchIcon
        ? [`<link rel="apple-touch-icon" href="${TOUCH_ICON_PATH}">`]
        : []),
      ...(installable.themeColor
        ? [
            `<meta name="theme-color" content="${escapeAttribute(installable.themeColor)}">`,
          ]
        : []),
      `<script>if("serviceWorker" in navigator)addEventListener("load",function(){navigator.serviceWorker.register("${INSTALLABLE_WORKER_PATH}").catch(function(){})});</script>`,
    ],
  };
}

/**
 * The worker, as the file the browser runs. Its caches are named after
 * WORKER_VERSION; a worker with another version drops the older ones when it
 * takes over, and only those (`site-` caches).
 */
export function siteWorkerSource(): string {
  return `${WORKER_SOURCE}\n`;
}

const WORKER_SOURCE = String.raw`/* The site's worker: pages and files a reader opened, kept to read offline. */
"use strict";
var VERSION = "v1";
var PAGES = "site-pages-" + VERSION;
var FILES = "site-files-" + VERSION;
var KEEP_PAGES = 100;
var KEEP_FILES = 600;
var OFFLINE_PAGE =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
  "<title>Offline</title><style>body{font:1.1rem/1.5 system-ui,sans-serif;" +
  "margin:0;min-height:100vh;display:grid;place-items:center;padding:1.5rem;" +
  "box-sizing:border-box;text-align:center}</style></head><body><main>" +
  "<h1>You are offline</h1><p>This page was not opened here before, so " +
  "there is no copy to show. Pages you have read are still here.</p>" +
  "</main></body></html>";

self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (names) {
        return Promise.all(
          names
            .filter(function (name) {
              return /^site-/.test(name) && name !== PAGES && name !== FILES;
            })
            .map(function (name) {
              return caches.delete(name);
            }),
        );
      })
      .then(function () {
        return self.clients.claim();
      }),
  );
});

/** Whether the brain lets a copy of this answer be kept. */
function keepable(response) {
  if (!response || response.status !== 200) return false;
  if (response.type === "opaque") return true;
  var control = (response.headers.get("Cache-Control") || "").toLowerCase();
  if (!control) return false;
  return !/no-store|private/.test(control);
}

function keep(name, limit, request, response) {
  return caches.open(name).then(function (cache) {
    return cache.put(request, response).then(function () {
      return cache.keys().then(function (keys) {
        var extra = keys.length - limit;
        return Promise.all(
          keys.slice(0, Math.max(0, extra)).map(function (key) {
            return cache.delete(key);
          }),
        );
      });
    });
  });
}

/** The network's answer, a copy kept when allowed; the copy when there is no network. */
function networkFirst(event, name, limit, fallback) {
  var request = event.request;
  return fetch(request)
    .then(function (response) {
      if (keepable(response))
        event.waitUntil(keep(name, limit, request, response.clone()));
      return response;
    })
    .catch(function () {
      return caches.open(name).then(function (cache) {
        return cache.match(request).then(function (copy) {
          return copy || fallback();
        });
      });
    });
}

/** The copy when there is one; else the network's answer, kept when allowed. */
function copyFirst(event) {
  var request = event.request;
  return caches.open(FILES).then(function (cache) {
    return cache.match(request).then(function (copy) {
      if (copy) return copy;
      return fetch(request).then(function (response) {
        if (keepable(response))
          event.waitUntil(keep(FILES, KEEP_FILES, request, response.clone()));
        return response;
      });
    });
  });
}

function offline() {
  return new Response(OFFLINE_PAGE, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function failed() {
  return Response.error();
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;
  var url = new URL(request.url);
  var own = url.origin === self.location.origin;
  if (!own) {
    // Another site's font or stylesheet, such as a stage's web font.
    if (request.destination === "font" || request.destination === "style")
      event.respondWith(copyFirst(event));
    return;
  }
  if (url.pathname === self.location.pathname) return;
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(event, PAGES, KEEP_PAGES, offline));
    return;
  }
  if (url.searchParams.has("v")) {
    event.respondWith(copyFirst(event));
    return;
  }
  event.respondWith(networkFirst(event, FILES, KEEP_FILES, failed));
});`;
